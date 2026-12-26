"""
Pipeline Runner Script: run_pipeline.py
Executes ETL (Agmarknet if configured, else live-scraped today + demo-tagged history) ->
STL Decomposition -> Anomaly Detection -> Spatial Consensus -> Alert Text -> SQLite.
"""

import logging
import pandas as pd

from etl.fetch_agmarknet import AgmarknetFetcher
from etl.clean import clean_records, save_to_db, get_connection, ensure_db_schema
from etl.fetch_live_real_prices import populate_real_market_data
from models.decompose import run_decomposition_pipeline
from models.anomaly import detect_anomalies
from models.cross_market import evaluate_cross_market_anomalies
from models.alert_text import attach_alert_messages
from config.config import DB_PATH, SOURCE_AGMARKNET

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s")
logger = logging.getLogger(__name__)


def save_anomalies_to_db(df_anomalies: pd.DataFrame, db_path=DB_PATH) -> int:
    ensure_db_schema(db_path)
    if df_anomalies.empty:
        return 0

    conn = get_connection(db_path)
    cursor = conn.cursor()

    insert_sql = """
        INSERT INTO anomalies (
            date, market, commodity, variety, modal_price, trend, seasonal, residual,
            pct_change_dod, z_score, iqr_outlier, iforest_score, anomaly_score,
            is_anomaly, is_confirmed, nearby_markets, nearby_median_change,
            nearby_median_price, divergence_pct, alert_message, source
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(date, market, commodity) DO UPDATE SET
            modal_price = excluded.modal_price,
            trend = excluded.trend,
            seasonal = excluded.seasonal,
            residual = excluded.residual,
            pct_change_dod = excluded.pct_change_dod,
            z_score = excluded.z_score,
            iqr_outlier = excluded.iqr_outlier,
            iforest_score = excluded.iforest_score,
            anomaly_score = excluded.anomaly_score,
            is_anomaly = excluded.is_anomaly,
            is_confirmed = excluded.is_confirmed,
            nearby_markets = excluded.nearby_markets,
            nearby_median_change = excluded.nearby_median_change,
            nearby_median_price = excluded.nearby_median_price,
            divergence_pct = excluded.divergence_pct,
            alert_message = excluded.alert_message,
            source = excluded.source;
    """

    tuples = [
        (
            r.get("date"),
            r.get("market"),
            r.get("commodity"),
            r.get("variety", "Common"),
            r.get("modal_price"),
            r.get("trend"),
            r.get("seasonal"),
            r.get("residual"),
            r.get("pct_change_dod"),
            r.get("z_score"),
            bool(r.get("iqr_outlier", False)),
            r.get("iforest_score"),
            r.get("anomaly_score"),
            bool(r.get("is_anomaly", False)),
            bool(r.get("is_confirmed", False)),
            r.get("nearby_markets", ""),
            r.get("nearby_median_change", 0.0),
            r.get("nearby_median_price", 0.0),
            r.get("divergence_pct", 0.0),
            r.get("alert_message", ""),
            r.get("source", "demo_simulated"),
        )
        for r in df_anomalies.to_dict(orient="records")
    ]
    cursor.executemany(insert_sql, tuples)
    conn.commit()
    conn.close()
    return len(tuples)


def run_pipeline(db_path=DB_PATH, use_network: bool = True, num_days: int = 30) -> pd.DataFrame:
    """Executes full ETL and Anomaly pipeline."""
    ensure_db_schema(db_path)
    logger.info("=== Starting Uzhavan Agent Mandi Pipeline ===")

    raw_data = []
    if use_network:
        fetcher = AgmarknetFetcher()
        raw_data = fetcher.fetch_records(limit=500, max_pages=3)

    if raw_data:
        cleaned_df = clean_records(raw_data, source=SOURCE_AGMARKNET)
        save_to_db(cleaned_df, db_path=db_path)
    else:
        populate_real_market_data(num_days=num_days, db_path=db_path, use_network=use_network)

    conn = get_connection(db_path)
    df_prices = pd.read_sql_query("SELECT * FROM mandi_prices ORDER BY date ASC", conn)
    conn.close()

    if df_prices.empty:
        return pd.DataFrame()

    df_decomp = run_decomposition_pipeline(df_prices)
    df_anom = detect_anomalies(df_decomp)
    df_cross = evaluate_cross_market_anomalies(df_anom)
    df_final = attach_alert_messages(df_cross)
    save_anomalies_to_db(df_final, db_path=db_path)

    logger.info(
        f"Pipeline Complete: {len(df_final)} rows processed, "
        f"{int(df_final['is_anomaly'].sum())} anomalies, "
        f"{int(df_final['is_confirmed'].sum())} confirmed."
    )
    return df_final


if __name__ == "__main__":
    run_pipeline()
