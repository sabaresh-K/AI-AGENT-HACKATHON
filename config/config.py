"""
Central Configuration Module for Uzhavan Agent.
All API keys are loaded strictly from environment variables / .env (no hardcoded secrets).
"""

import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

IS_VERCEL = bool(os.getenv("VERCEL"))
SEED_DB_PATH = BASE_DIR / "data" / "seed_uzhavan.db.gz"

if IS_VERCEL:
    DATA_DIR = Path("/tmp/uzhavan_data")
else:
    DATA_DIR = BASE_DIR / "data"

RAW_DATA_DIR = DATA_DIR / "raw"
PROCESSED_DATA_DIR = DATA_DIR / "processed"
DB_PATH = Path(os.getenv("UZHAVAN_DB_PATH", str(PROCESSED_DATA_DIR / "uzhavan_mandi.db")))
MANDI_COORDS_PATH = BASE_DIR / "config" / "mandi_coords.json"

RAW_DATA_DIR.mkdir(parents=True, exist_ok=True)
PROCESSED_DATA_DIR.mkdir(parents=True, exist_ok=True)
DB_PATH.parent.mkdir(parents=True, exist_ok=True)

# External API Keys (strictly from env)
AGMARKNET_RESOURCE_ID = "9ef84268-d588-465a-a308-a864a43d0070"
AGMARKNET_BASE_URL = f"https://api.data.gov.in/resource/{AGMARKNET_RESOURCE_ID}"
AGMARKNET_API_KEY = os.getenv("AGMARKNET_API_KEY", "").strip()
STATE_FILTER = "Tamil Nadu"

GROQ_API_KEY = os.getenv("GROQ_API_KEY", "").strip()
LLM_PROVIDER = os.getenv("LLM_PROVIDER", "groq").strip().lower()
LLM_MODEL = os.getenv("LLM_MODEL", "llama-3.3-70b-versatile").strip()
LLM_VISION_MODEL = os.getenv("LLM_VISION_MODEL", "meta-llama/llama-4-scout-17b-16e-instruct").strip()
OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434").strip()
OPENWEATHER_API_KEY = os.getenv("OPENWEATHER_API_KEY", "").strip()

# Data Freshness & Provenance
STALE_DATA_DAYS = int(os.getenv("STALE_DATA_DAYS", "7"))
SOURCE_AGMARKNET = "agmarknet_live"
SOURCE_LIVE_SCRAPED = "live_scraped_today"
SOURCE_DEMO = "demo_simulated"

# Decomposition & Anomaly Detection Settings
STL_PERIOD_DAYS = 7
MIN_HISTORY_POINTS = 14
DEFAULT_ANOMALY_THRESHOLD = 0.65

CROP_ANOMALY_THRESHOLDS = {
    "tomato": 0.60,
    "onion": 0.62,
    "potato": 0.65,
    "rice": 0.70,
    "banana": 0.65,
    "brinjal": 0.60,
    "green chilli": 0.60,
}

# Cross-Market Spatial Comparator Settings
CROSS_MARKET_NEIGHBOR_COUNT = 5
MAX_NEIGHBOR_DISTANCE_KM = 250.0
CROSS_MARKET_DIVERGENCE_THRESHOLD = 15.0

# Default TN centroid fallback (Tiruchirappalli)
DEFAULT_TN_LAT = 10.7905
DEFAULT_TN_LNG = 78.7047
