"""
ETL Cleaning & SQLite Persistence Module: etl/clean.py
Cleans raw Agmarknet records, standardizes names, attaches mandi coordinates,
tracks explicit data provenance (`source`), and persists to SQLite WAL database.
"""

import json
import logging
import sqlite3
from datetime import datetime
from typing import List, Dict, Any, Optional, Union

from config.config import (
    DB_PATH,
    MANDI_COORDS_PATH,
    DEFAULT_TN_LAT,
    DEFAULT_TN_LNG,
    SOURCE_AGMARKNET,
    SOURCE_DEMO,
)

logger = logging.getLogger(__name__)


def load_mandi_coords() -> Dict[str, Dict[str, Any]]:
    """Loads static mandi coordinate lookup dictionary (177 TN mandis)."""
    if MANDI_COORDS_PATH.exists():
        try:
            with open(MANDI_COORDS_PATH, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception as e:
            logger.error(f"Error loading mandi coords file: {e}")
    return {}


def get_connection(db_path=DB_PATH) -> sqlite3.Connection:
    """Opens a SQLite connection with WAL mode and generous busy timeout."""
    conn = sqlite3.connect(db_path, timeout=30.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA busy_timeout=30000;")
    return conn


def ensure_db_schema(db_path=DB_PATH) -> None:
    """Ensures all core tables (prices, anomalies, alerts, chats) exist with source column."""
    conn = get_connection(db_path)
    cursor = conn.cursor()

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS mandi_prices (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            date TEXT NOT NULL,
            state TEXT NOT NULL,
            district TEXT NOT NULL,
            market TEXT NOT NULL,
            commodity TEXT NOT NULL,
            variety TEXT NOT NULL,
            min_price REAL NOT NULL,
            max_price REAL NOT NULL,
            modal_price REAL NOT NULL,
            arrivals_tonnes REAL DEFAULT 0.0,
            market_lat REAL NOT NULL,
            market_lng REAL NOT NULL,
            source TEXT NOT NULL DEFAULT 'demo_simulated',
            UNIQUE(date, market, commodity, variety)
        )
    """)

    # Migrate existing table if source column is absent
    cols = [r["name"] for r in cursor.execute("PRAGMA table_info(mandi_prices);").fetchall()]
    if "source" not in cols:
        cursor.execute("ALTER TABLE mandi_prices ADD COLUMN source TEXT NOT NULL DEFAULT 'demo_simulated';")

    cursor.execute("CREATE INDEX IF NOT EXISTS idx_mandi_lookup ON mandi_prices (commodity, market, date);")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_mandi_prices_comm_mkt ON mandi_prices (LOWER(commodity), LOWER(market), date);")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_mandi_prices_date_comm ON mandi_prices (date, LOWER(commodity));")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_mandi_prices_mkt_date ON mandi_prices (LOWER(market), date);")

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS anomalies (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            date TEXT NOT NULL,
            market TEXT NOT NULL,
            commodity TEXT NOT NULL,
            variety TEXT,
            modal_price REAL NOT NULL,
            trend REAL,
            seasonal REAL,
            residual REAL,
            pct_change_dod REAL,
            z_score REAL,
            iqr_outlier BOOLEAN,
            iforest_score REAL,
            anomaly_score REAL,
            is_anomaly BOOLEAN,
            is_confirmed BOOLEAN,
            nearby_markets TEXT,
            nearby_median_change REAL,
            nearby_median_price REAL,
            divergence_pct REAL,
            alert_message TEXT,
            source TEXT NOT NULL DEFAULT 'demo_simulated',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(date, market, commodity)
        )
    """)
    anom_cols = [r["name"] for r in cursor.execute("PRAGMA table_info(anomalies);").fetchall()]
    if "source" not in anom_cols:
        cursor.execute("ALTER TABLE anomalies ADD COLUMN source TEXT NOT NULL DEFAULT 'demo_simulated';")

    cursor.execute("CREATE INDEX IF NOT EXISTS idx_anomaly_date ON anomalies(date);")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_anomaly_market ON anomalies(market);")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_anomalies_comm_mkt ON anomalies (LOWER(commodity), LOWER(market), date);")

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS farmer_alerts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER,
            crop TEXT NOT NULL,
            mandi TEXT NOT NULL,
            condition TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'active',
            confirmed_at TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS chat_sessions (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL DEFAULT 'guest',
            title TEXT NOT NULL,
            messages TEXT NOT NULL,
            created_at INTEGER NOT NULL
        )
    """)

    conn.commit()
    conn.close()


def parse_date(date_str: Any) -> Optional[str]:
    """Parses various date formats from Agmarknet API into YYYY-MM-DD."""
    if date_str is None or str(date_str).strip().lower() in ("", "nan", "none"):
        return None
    date_str = str(date_str).strip()
    formats = ["%d/%m/%Y", "%Y-%m-%d", "%d-%m-%Y", "%Y/%m/%d", "%d %b %Y", "%d-%b-%Y"]
    for fmt in formats:
        try:
            return datetime.strptime(date_str, fmt).strftime("%Y-%m-%d")
        except ValueError:
            continue
    return None


def clean_records(raw_records: List[Dict[str, Any]], source: str = SOURCE_AGMARKNET):
    """Cleans raw Agmarknet dicts into a structured Pandas DataFrame with provenance."""
    import pandas as pd
    if not raw_records:
        return pd.DataFrame()

    df = pd.DataFrame(raw_records)
    col_mapping = {
        "arrival_date": "date", "Date": "date",
        "state": "state", "State": "state",
        "district": "district", "District": "district",
        "market": "market", "Market": "market",
        "commodity": "commodity", "Commodity": "commodity",
        "variety": "variety", "Variety": "variety",
        "min_price": "min_price", "Min_Price": "min_price", "Min Price": "min_price",
        "max_price": "max_price", "Max_Price": "max_price", "Max Price": "max_price",
        "modal_price": "modal_price", "Modal_Price": "modal_price", "Modal Price": "modal_price",
        "arrivals_tonnes": "arrivals_tonnes", "Arrivals": "arrivals_tonnes",
    }
    df = df.rename(columns=col_mapping)

    for col in ["date", "market", "commodity", "modal_price"]:
        if col not in df.columns:
            logger.error(f"Missing required column '{col}' in raw data.")
            return pd.DataFrame()

    df["state"] = df.get("state", pd.Series("Tamil Nadu", index=df.index)).fillna("Tamil Nadu").astype(str).str.strip()
    df["district"] = df.get("district", pd.Series("Unknown", index=df.index)).fillna("Unknown").astype(str).str.strip().str.title()
    df["market"] = df["market"].fillna("Unknown").astype(str).str.strip().str.title()
    df["commodity"] = df["commodity"].fillna("Unknown").astype(str).str.strip().str.title()
    df["variety"] = df.get("variety", pd.Series("Common", index=df.index)).fillna("Common").astype(str).str.strip().str.title()

    df["date"] = df["date"].apply(parse_date)
    df = df.dropna(subset=["date"])

    for price_col in ["min_price", "max_price", "modal_price"]:
        if price_col in df.columns:
            df[price_col] = pd.to_numeric(df[price_col], errors="coerce")
        else:
            df[price_col] = None

    if "arrivals_tonnes" in df.columns:
        df["arrivals_tonnes"] = pd.to_numeric(df["arrivals_tonnes"], errors="coerce").fillna(0.0)
    else:
        df["arrivals_tonnes"] = 0.0

    df = df.dropna(subset=["modal_price"])
    df = df[df["modal_price"] > 0]
    df["min_price"] = df["min_price"].fillna(df["modal_price"])
    df["max_price"] = df["max_price"].fillna(df["modal_price"])

    coords_map = load_mandi_coords()

    def get_lat_lng(row):
        m_name = row["market"]
        d_name = row["district"]
        for k, v in coords_map.items():
            if k.lower() in m_name.lower() or m_name.lower() in k.lower():
                return pd.Series([v["lat"], v["lng"]])
        for k, v in coords_map.items():
            if v.get("district", "").lower() == d_name.lower():
                return pd.Series([v["lat"], v["lng"]])
        return pd.Series([DEFAULT_TN_LAT, DEFAULT_TN_LNG])

    df[["market_lat", "market_lng"]] = df.apply(get_lat_lng, axis=1)
    df = df[df["state"].str.lower() == "tamil nadu"]
    df["source"] = source

    final_cols = [
        "date", "state", "district", "market", "commodity", "variety",
        "min_price", "max_price", "modal_price", "arrivals_tonnes",
        "market_lat", "market_lng", "source",
    ]
    df = df[final_cols].drop_duplicates(subset=["date", "market", "commodity", "variety"], keep="last")
    return df


def save_to_db(df: Union[List[Dict[str, Any]], Any], db_path=DB_PATH) -> int:
    """Upserts cleaned DataFrame or list of record dicts into SQLite mandi_prices table."""
    ensure_db_schema(db_path)
    if hasattr(df, "to_dict"):
        if df.empty:
            return 0
        records = df.to_dict(orient="records")
    else:
        records = list(df or [])
        if not records:
            return 0

    conn = get_connection(db_path)
    cursor = conn.cursor()

    insert_sql = """
        INSERT INTO mandi_prices (
            date, state, district, market, commodity, variety,
            min_price, max_price, modal_price, arrivals_tonnes, market_lat, market_lng, source
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(date, market, commodity, variety) DO UPDATE SET
            min_price = excluded.min_price,
            max_price = excluded.max_price,
            modal_price = excluded.modal_price,
            arrivals_tonnes = excluded.arrivals_tonnes,
            market_lat = excluded.market_lat,
            market_lng = excluded.market_lng,
            source = excluded.source;
    """

    tuples = [
        (
            r["date"], r["state"], r["district"], r["market"], r["commodity"], r["variety"],
            r["min_price"], r["max_price"], r["modal_price"], r["arrivals_tonnes"],
            r["market_lat"], r["market_lng"], r.get("source", SOURCE_DEMO),
        )
        for r in records
    ]
    cursor.executemany(insert_sql, tuples)
    conn.commit()
    conn.close()
    logger.info(f"Upserted {len(tuples)} records into {db_path}")
    return len(tuples)
