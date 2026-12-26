"""
Agent Tools Module: agent/tools.py
Wraps existing ETL, SQLite, forecasting, anomaly detection, spatial comparison,
weather, subsidies, and alert persistence into clean JSON-serializable tools.
"""

import asyncio
import difflib
import logging
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple

import pandas as pd

from config.config import DB_PATH, STALE_DATA_DAYS, SOURCE_DEMO
from etl.clean import get_connection, load_mandi_coords, ensure_db_schema
from models.forecast import generate_7day_forecast
from models.decision import check_data_staleness, summarize_provenance
from models.cross_market import haversine_distance
from advisory.services import fetch_weather, search_subsidies

logger = logging.getLogger(__name__)

# Bilingual crop lookup (Tamil & common aliases -> canonical DB commodity name)
CROP_ALIASES: Dict[str, str] = {
    "tomato": "Tomato", "tomatoes": "Tomato", "thakkali": "Tomato", "தக்காளி": "Tomato",
    "onion": "Onion", "onions": "Onion", "vengayam": "Onion", "வெங்காயம்": "Onion", "chinna vengayam": "Onion",
    "potato": "Potato", "potatoes": "Potato", "urulaikilangu": "Potato", "உருளைக்கிழங்கு": "Potato",
    "rice": "Rice", "paddy": "Rice", "nell": "Rice", "arisi": "Rice", "நெல்": "Rice", "அரிசி": "Rice",
    "banana": "Banana", "vaazhai": "Banana", "vazhaipazham": "Banana", "வாழை": "Banana", "வாழைப்பழம்": "Banana",
    "green chilli": "Green Chilli", "chilli": "Green Chilli", "milagai": "Green Chilli", "பச்சை மிளகாய்": "Green Chilli", "மிளகாய்": "Green Chilli",
    "brinjal": "Brinjal", "eggplant": "Brinjal", "kathirikai": "Brinjal", "கத்திரிக்காய்": "Brinjal", "கத்தரிக்காய்": "Brinjal",
    "carrot": "Carrot", "கேரட்": "Carrot", "காரட்": "Carrot",
    "coconut": "Coconut", "thengai": "Coconut", "தேங்காய்": "Coconut", "தென்னை": "Coconut",
    "ladies finger": "Ladies Finger", "okra": "Ladies Finger", "vendakkai": "Ladies Finger", "வெண்டைக்காய்": "Ladies Finger", "வெண்டை": "Ladies Finger",
    "garlic": "Garlic", "poondu": "Garlic", "பூண்டு": "Garlic",
    "ginger": "Ginger", "inji": "Ginger", "இஞ்சி": "Ginger",
    "cabbage": "Cabbage", "muttaikose": "Cabbage", "முட்டைக்கோஸ்": "Cabbage",
    "cauliflower": "Cauliflower", "காலிஃபிளவர்": "Cauliflower",
    "drumstick": "Drumstick", "murungakkai": "Drumstick", "முருங்கை": "Drumstick", "முருங்கைக்காய்": "Drumstick",
    "beetroot": "Beetroot", "பீட்ரூட்": "Beetroot",
    "coriander": "Coriander", "kothamalli": "Coriander", "கொத்தமல்லி": "Coriander",
    "mango": "Mango", "maambazham": "Mango", "மாம்பழம்": "Mango",
    "turmeric": "Turmeric", "manjal": "Turmeric", "மஞ்சள்": "Turmeric",
    "cotton": "Cotton", "paruthi": "Cotton", "பருத்தி": "Cotton",
}

MANDI_ALIASES: Dict[str, str] = {
    "madurai": "Madurai", "மதுரை": "Madurai",
    "koyambedu": "Koyambedu", "கோயம்பேடு": "Koyambedu",
    "chennai": "Chennai", "சென்னை": "Chennai",
    "coimbatore": "Coimbatore", "kovai": "Coimbatore", "கோவை": "Coimbatore", "கோயம்புத்தூர்": "Coimbatore",
    "trichy": "Tiruchirappalli", "tiruchirappalli": "Tiruchirappalli", "திருச்சி": "Tiruchirappalli", "திருச்சிராப்பள்ளி": "Tiruchirappalli",
    "salem": "Salem", "சேலம்": "Salem",
    "erode": "Erode", "ஈரோடு": "Erode",
    "dindigul": "Dindigul", "திண்டுக்கல்": "Dindigul",
    "tirunelveli": "Tirunelveli", "nellai": "Tirunelveli", "திருநெல்வேலி": "Tirunelveli", "நெல்லை": "Tirunelveli",
    "vellore": "Vellore", "வேலூர்": "Vellore",
    "thanjavur": "Thanjavur", "tanjore": "Thanjavur", "தஞ்சாவூர்": "Thanjavur", "தஞ்சை": "Thanjavur",
    "pollachi": "Pollachi", "பொள்ளாச்சி": "Pollachi",
    "oddanchatram": "Oddanchatram", "ஒட்டன்சத்திரம்": "Oddanchatram",
    "hosur": "Hosur", "ஓசூர்": "Hosur",
    "namakkal": "Namakkal", "நாமக்கல்": "Namakkal",
    "karur": "Karur", "கரூர்": "Karur",
    "tiruppur": "Tiruppur", "திருப்பூர்": "Tiruppur",
    "cuddalore": "Cuddalore", "கடலூர்": "Cuddalore",
    "villupuram": "Villupuram", "விழுப்புரம்": "Villupuram",
    "theni": "Theni", "தேனி": "Theni",
    "virudhunagar": "Virudhunagar", "விருதுநகர்": "Virudhunagar",
    "thoothukudi": "Thoothukudi", "tuticorin": "Thoothukudi", "தூத்துக்குடி": "Thoothukudi",
    "nagercoil": "Nagercoil", "நாகர்கோவில்": "Nagercoil",
    "krishnagiri": "Krishnagiri", "கிருஷ்ணகிரி": "Krishnagiri",
    "dharmapuri": "Dharmapuri", "தர்மபுரி": "Dharmapuri",
    "tiruvannamalai": "Tiruvannamalai", "திருவண்ணாமலை": "Tiruvannamalai",
    "nagapattinam": "Nagapattinam", "நாகப்பட்டினம்": "Nagapattinam",
    "melur": "Melur", "மேலூர்": "Melur",
}


def resolve_crop(raw_crop: Optional[str]) -> Optional[str]:
    if not raw_crop or not str(raw_crop).strip():
        return None
    text = str(raw_crop).strip().lower()
    if text in CROP_ALIASES:
        return CROP_ALIASES[text]
    for k, v in CROP_ALIASES.items():
        if k in text:
            return v
    return None


def resolve_mandi(raw_mandi: Optional[str], db_path=DB_PATH) -> Optional[str]:
    if not raw_mandi or not str(raw_mandi).strip():
        return None
    text = str(raw_mandi).strip().lower()
    if text in MANDI_ALIASES:
        return MANDI_ALIASES[text]
    for k, v in MANDI_ALIASES.items():
        if k in text:
            return v

    coords = load_mandi_coords()
    all_markets = list(coords.keys())
    for m in all_markets:
        if m.lower() == text or text in m.lower():
            return m

    matches = difflib.get_close_matches(raw_mandi.strip(), all_markets, n=1, cutoff=0.72)
    if matches:
        return matches[0]

    # Also check DB markets directly in case custom test DB is used
    if db_path and db_path.exists():
        try:
            conn = get_connection(db_path)
            rows = conn.execute("SELECT DISTINCT market FROM mandi_prices").fetchall()
            conn.close()
            db_markets = [r["market"] for r in rows]
            for m in db_markets:
                if m.lower() == text:
                    return m
            m2 = difflib.get_close_matches(raw_mandi.strip(), db_markets, n=1, cutoff=0.72)
            if m2:
                return m2[0]
        except Exception:
            pass
    return None


def get_price_history(
    crop: str,
    mandi: str,
    days: int = 30,
    db_path=DB_PATH,
    reference_date: Optional[datetime] = None,
) -> Dict[str, Any]:
    """Tool 1: Fetch price history, latest price, 30d mean, staleness, and source provenance."""
    canonical_crop = resolve_crop(crop)
    if not canonical_crop:
        return {
            "ok": False,
            "error_code": "UNKNOWN_CROP",
            "error": f"Unknown crop '{crop}'. Supported crops include Tomato, Onion, Potato, Rice, Banana, Brinjal, Green Chilli, Turmeric, Cotton, etc.",
            "crop": crop,
            "mandi": mandi,
        }

    canonical_mandi = resolve_mandi(mandi, db_path=db_path)
    if not canonical_mandi:
        return {
            "ok": False,
            "error_code": "UNKNOWN_MANDI",
            "error": f"Mandi '{mandi}' not recognized in Tamil Nadu mandis list.",
            "crop": canonical_crop,
            "mandi": mandi,
        }

    if not db_path.exists():
        return {"ok": False, "error_code": "DB_MISSING", "error": "Market database not initialized."}

    try:
        conn = get_connection(db_path)
        rows = conn.execute(
            """
            SELECT p.date, p.district, p.market, p.commodity, p.variety,
                   p.min_price, p.max_price, p.modal_price, p.arrivals_tonnes,
                   p.market_lat, p.market_lng, p.source,
                   COALESCE(a.trend, p.modal_price) AS trend,
                   COALESCE(a.pct_change_dod, 0) AS pct_change_dod,
                   COALESCE(a.anomaly_score, 0) AS anomaly_score,
                   COALESCE(a.is_anomaly, 0) AS is_anomaly,
                   COALESCE(a.is_confirmed, 0) AS is_confirmed
            FROM mandi_prices p
            LEFT JOIN anomalies a
              ON p.date = a.date AND LOWER(p.market) = LOWER(a.market) AND LOWER(p.commodity) = LOWER(a.commodity)
            WHERE LOWER(p.commodity) = LOWER(?) AND LOWER(p.market) = LOWER(?)
            ORDER BY p.date ASC
            """,
            (canonical_crop, canonical_mandi),
        ).fetchall()
        conn.close()
    except Exception as e:
        return {"ok": False, "error_code": "DB_ERROR", "error": str(e)}

    if not rows:
        return {
            "ok": False,
            "error_code": "NO_DATA",
            "error": f"No price records found for {canonical_crop} at {canonical_mandi}.",
            "crop": canonical_crop,
            "mandi": canonical_mandi,
        }

    records = [dict(r) for r in rows]
    latest = records[-1]
    all_sources = [r.get("source", SOURCE_DEMO) for r in records]
    prov = summarize_provenance(latest.get("source", SOURCE_DEMO), all_sources)
    is_stale, age_days = check_data_staleness(latest["date"], reference_date=reference_date, max_age_days=STALE_DATA_DAYS)

    recent = records[-min(days, len(records)):]
    prices = [float(r["modal_price"]) for r in recent]
    avg_30d = round(sum(prices) / len(prices), 2)

    return {
        "ok": True,
        "crop": canonical_crop,
        "mandi": canonical_mandi,
        "district": latest.get("district", ""),
        "latest_date": latest["date"],
        "latest_price": round(float(latest["modal_price"]), 2),
        "min_price": round(float(latest["min_price"]), 2),
        "max_price": round(float(latest["max_price"]), 2),
        "pct_change_dod": round(float(latest.get("pct_change_dod", 0.0) or 0.0), 2),
        "avg_30d_price": avg_30d,
        "min_30d_price": round(min(prices), 2),
        "max_30d_price": round(max(prices), 2),
        "history_count": len(records),
        "is_stale": is_stale,
        "age_days": age_days,
        **prov,
        "latest_record": latest,
        "all_sources": list(set(all_sources)),
        "history": [
            {
                "date": r["date"],
                "modal_price": r["modal_price"],
                "trend": r["trend"],
                "is_anomaly": bool(r["is_anomaly"]),
                "source": r.get("source", SOURCE_DEMO),
            }
            for r in recent
        ],
    }


def get_forecast(
    crop: str,
    mandi: str,
    db_path=DB_PATH,
    reference_date: Optional[datetime] = None,
) -> Dict[str, Any]:
    """Tool 2: Generate 7-day price forecast from historical series with provenance."""
    hist = get_price_history(crop, mandi, days=90, db_path=db_path, reference_date=reference_date)
    if not hist.get("ok"):
        return hist

    conn = get_connection(db_path)
    rows = conn.execute(
        """
        SELECT date, modal_price, source FROM mandi_prices
        WHERE LOWER(commodity) = LOWER(?) AND LOWER(market) = LOWER(?)
        ORDER BY date ASC
        """,
        (hist["crop"], hist["mandi"]),
    ).fetchall()
    conn.close()

    df_hist = pd.DataFrame([dict(r) for r in rows])
    forecast_7days = generate_7day_forecast(df_hist, days_ahead=7)
    if not forecast_7days:
        return {
            "ok": False,
            "error_code": "INSUFFICIENT_HISTORY",
            "error": f"Insufficient price history (<3 days) to forecast {hist['crop']} at {hist['mandi']}.",
        }

    end_price = forecast_7days[-1]["projected_price"]
    slope_pct = round(((end_price - hist["latest_price"]) / hist["latest_price"]) * 100.0, 2)

    return {
        "ok": True,
        "crop": hist["crop"],
        "mandi": hist["mandi"],
        "data_date": hist["latest_date"],
        "latest_price": hist["latest_price"],
        "day7_projected_price": end_price,
        "slope_7d_pct": slope_pct,
        "direction": forecast_7days[-1]["direction"],
        "is_stale": hist["is_stale"],
        "source": hist["source"],
        "source_label": hist["source_label"],
        "is_demo": hist["is_demo"],
        "forecast_7days": forecast_7days,
    }


def check_anomaly(
    crop: str,
    mandi: str,
    db_path=DB_PATH,
    reference_date: Optional[datetime] = None,
) -> Dict[str, Any]:
    """Tool 3: Check STL + Z-Score + IQR + Isolation Forest anomaly status."""
    hist = get_price_history(crop, mandi, days=30, db_path=db_path, reference_date=reference_date)
    if not hist.get("ok"):
        return hist

    conn = get_connection(db_path)
    row = conn.execute(
        """
        SELECT date, market, commodity, modal_price, trend, residual,
               pct_change_dod, z_score, iqr_outlier, iforest_score, anomaly_score,
               is_anomaly, is_confirmed, nearby_markets, divergence_pct, alert_message, source
        FROM anomalies
        WHERE LOWER(commodity) = LOWER(?) AND LOWER(market) = LOWER(?)
        ORDER BY date DESC LIMIT 1
        """,
        (hist["crop"], hist["mandi"]),
    ).fetchone()
    conn.close()

    if not row:
        return {
            "ok": True,
            "crop": hist["crop"],
            "mandi": hist["mandi"],
            "data_date": hist["latest_date"],
            "is_anomaly": False,
            "is_confirmed": False,
            "anomaly_score": 0.0,
            "pct_change_dod": hist["pct_change_dod"],
            "message": "No anomaly record computed yet; price change appears normal.",
            "source": hist["source"],
            "source_label": hist["source_label"],
            "is_demo": hist["is_demo"],
        }

    rec = dict(row)
    return {
        "ok": True,
        "crop": hist["crop"],
        "mandi": hist["mandi"],
        "data_date": rec["date"],
        "modal_price": rec["modal_price"],
        "pct_change_dod": round(float(rec.get("pct_change_dod") or 0.0), 2),
        "z_score": round(float(rec.get("z_score") or 0.0), 2),
        "iqr_outlier": bool(rec.get("iqr_outlier")),
        "iforest_score": round(float(rec.get("iforest_score") or 0.0), 3),
        "anomaly_score": round(float(rec.get("anomaly_score") or 0.0), 3),
        "is_anomaly": bool(rec.get("is_anomaly")),
        "is_confirmed": bool(rec.get("is_confirmed")),
        "nearby_markets": rec.get("nearby_markets", ""),
        "divergence_pct": round(float(rec.get("divergence_pct") or 0.0), 2),
        "alert_message": rec.get("alert_message", ""),
        "source": hist["source"],
        "source_label": hist["source_label"],
        "is_demo": hist["is_demo"],
    }


def compare_nearby_mandis(
    crop: str,
    mandi: str,
    transport_cost_per_quintal: Optional[float] = None,
    db_path=DB_PATH,
    reference_date: Optional[datetime] = None,
) -> Dict[str, Any]:
    """
    Tool 4: Compare nearby Tamil Nadu mandis on the latest available date.
    Explicitly states distance in km and NEVER includes transport cost unless entered by user.
    """
    hist = get_price_history(crop, mandi, days=7, db_path=db_path, reference_date=reference_date)
    if not hist.get("ok"):
        return hist

    latest = hist["latest_record"]
    latest_date = hist["latest_date"]
    t_lat = float(latest.get("market_lat", 0.0) or 0.0)
    t_lng = float(latest.get("market_lng", 0.0) or 0.0)
    base_price = float(latest.get("modal_price", 0.0))

    conn = get_connection(db_path)
    rows = conn.execute(
        """
        SELECT market, district, commodity, modal_price, market_lat, market_lng, source
        FROM mandi_prices
        WHERE date = ? AND LOWER(commodity) = LOWER(?) AND LOWER(market) != LOWER(?)
        """,
        (latest_date, hist["crop"], hist["mandi"]),
    ).fetchall()
    conn.close()

    options = []
    for r in rows:
        n = dict(r)
        dist_km = round(haversine_distance(t_lat, t_lng, n["market_lat"], n["market_lng"]), 1)
        is_same_dist = bool(hist["district"] and n["district"].lower() == hist["district"].lower())
        if dist_km <= 200.0 or is_same_dist:
            price_diff = round(float(n["modal_price"]) - base_price, 0)
            if transport_cost_per_quintal is not None:
                t_cost = round(float(transport_cost_per_quintal), 0)
                net_gain = round(price_diff - t_cost, 0)
            else:
                t_cost = None
                net_gain = None
            options.append({
                "market": n["market"],
                "district": n["district"],
                "distance_km": dist_km,
                "modal_price": round(float(n["modal_price"]), 0),
                "price_diff": price_diff,
                "transport_cost_included": transport_cost_per_quintal is not None,
                "transport_cost": t_cost,
                "net_gain": net_gain,
                "is_same_district": is_same_dist,
            })

    options.sort(key=lambda x: (x["net_gain"] if x["net_gain"] is not None else x["price_diff"]), reverse=True)
    transport_included = transport_cost_per_quintal is not None
    return {
        "ok": True,
        "crop": hist["crop"],
        "mandi": hist["mandi"],
        "data_date": latest_date,
        "base_price": base_price,
        "transport_cost_included": transport_included,
        "transport_note": (
            f"Transport cost ₹{round(transport_cost_per_quintal)}/quintal included."
            if transport_included
            else "Transport cost is NOT included (distances shown in km)."
        ),
        "nearby_mandis": options[:6],
        "nearby_records_raw": [dict(r) for r in rows],
        "source": hist["source"],
        "source_label": hist["source_label"],
        "is_demo": hist["is_demo"],
    }


def get_weather(location: str) -> Dict[str, Any]:
    """Tool 5: Fetch live weather & 5-day forecast for a Tamil Nadu location."""
    if not location or not str(location).strip():
        return {"ok": False, "error": "Location is required for weather lookup."}
    try:
        try:
            loop = asyncio.get_running_loop()
        except RuntimeError:
            loop = None

        if loop and loop.is_running():
            # Run coroutine safely in a worker thread when inside FastAPI async loop
            import concurrent.futures
            with concurrent.futures.ThreadPoolExecutor() as pool:
                return pool.submit(lambda: asyncio.run(fetch_weather(city=location.strip()))).result(timeout=15)
        return asyncio.run(fetch_weather(city=location.strip()))
    except Exception as e:
        return {"ok": False, "error": f"Weather tool error: {e}"}


def get_subsidies(query: str = "") -> Dict[str, Any]:
    """Tool 6: Search Tamil Nadu & Central government agricultural subsidies."""
    matches = search_subsidies(query=query)
    if not matches and query:
        # Return top general schemes so farmer still gets useful context
        return {
            "ok": True,
            "query": query,
            "exact_matches": 0,
            "subsidies": search_subsidies("")[:5],
        }
    return {
        "ok": True,
        "query": query,
        "exact_matches": len(matches),
        "subsidies": matches[:8],
    }


def create_alert(
    crop: str,
    mandi: str,
    condition: str,
    confirmed: bool = False,
    user_id: Optional[int] = None,
    db_path=DB_PATH,
) -> Dict[str, Any]:
    """
    Tool 7: Create a farmer price alert.
    CRITICAL RULE: Save to SQLite ONLY after explicit user confirmation (`confirmed=True`).
    """
    canonical_crop = resolve_crop(crop) or crop.strip().title()
    canonical_mandi = resolve_mandi(mandi, db_path=db_path) or mandi.strip().title()
    clean_condition = (condition or "").strip()

    if not clean_condition:
        return {"ok": False, "error": "Alert condition is required (e.g., 'price >= 3500')."}

    if not confirmed:
        return {
            "ok": True,
            "status": "confirmation_required",
            "saved": False,
            "pending_alert": {
                "crop": canonical_crop,
                "mandi": canonical_mandi,
                "condition": clean_condition,
            },
            "message": f"Confirmation required before saving alert for {canonical_crop} at {canonical_mandi} ({clean_condition}).",
        }

    ensure_db_schema(db_path)
    now = datetime.now().isoformat()
    conn = get_connection(db_path)
    cur = conn.cursor()
    cur.execute(
        """
        INSERT INTO farmer_alerts (user_id, crop, mandi, condition, status, confirmed_at)
        VALUES (?, ?, ?, ?, 'active', ?)
        """,
        (user_id, canonical_crop, canonical_mandi, clean_condition, now),
    )
    alert_id = cur.lastrowid
    conn.commit()
    conn.close()

    return {
        "ok": True,
        "status": "saved",
        "saved": True,
        "alert": {
            "id": alert_id,
            "crop": canonical_crop,
            "mandi": canonical_mandi,
            "condition": clean_condition,
            "status": "active",
            "confirmed_at": now,
        },
    }
