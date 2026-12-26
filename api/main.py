"""
Unified FastAPI Backend: api/main.py
Provides mandi market intelligence, agricultural advisory services,
tool-calling AI agent, PBKDF2 salted auth, and React SPA serving.
"""

import gzip
import logging
import shutil
from contextlib import asynccontextmanager
from datetime import datetime
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, File, Header, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from config.config import BASE_DIR, DB_PATH, GROQ_API_KEY, IS_VERCEL
from etl.clean import ensure_db_schema, get_connection, load_mandi_coords
from etl.fetch_live_real_prices import fast_pure_python_seed, update_today_live_prices
from agent.tools import (
    get_price_history,
    get_forecast,
    check_anomaly,
    compare_nearby_mandis,
    create_alert,
)
from agent.orchestrator import run_agent_query
from models.decision import compute_farmer_decision
from advisory.services import (
    analyze_fertilizer_label,
    fetch_weather,
    recommend_crops,
    search_subsidies,
)
from api.auth import (
    LoginRequest,
    ProfileUpdateRequest,
    RegisterRequest,
    get_user_by_token,
    init_auth_tables,
    login_user,
    logout_user,
    register_user,
    update_user_profile,
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s")
logger = logging.getLogger(__name__)

scheduler = None
_API_CACHE: Dict[str, Any] = {}


def clear_api_cache() -> None:
    _API_CACHE.clear()


SUPPORTED_CROPS = [
    {"id": "Tomato", "name_en": "Tomato", "name_ta": "தக்காளி", "variety": "Local"},
    {"id": "Onion", "name_en": "Onion", "name_ta": "வெங்காயம்", "variety": "Big"},
    {"id": "Rice", "name_en": "Paddy / Rice", "name_ta": "நெல் / அரிசி", "variety": "Ponni"},
    {"id": "Potato", "name_en": "Potato", "name_ta": "உருளைக்கிழங்கு", "variety": "Jyoti"},
    {"id": "Banana", "name_en": "Banana", "name_ta": "வாழைப்பழம்", "variety": "Poovan"},
    {"id": "Green Chilli", "name_en": "Green Chilli", "name_ta": "பச்சை மிளகாய்", "variety": "G4"},
    {"id": "Brinjal", "name_en": "Brinjal", "name_ta": "கத்திரிக்காய்", "variety": "Round"},
    {"id": "Carrot", "name_en": "Carrot", "name_ta": "கேரட்", "variety": "Ooty"},
    {"id": "Coconut", "name_en": "Coconut", "name_ta": "தேங்காய்", "variety": "Pollachi"},
    {"id": "Ladies Finger", "name_en": "Ladies Finger", "name_ta": "வெண்டைக்காய்", "variety": "Hybrid"},
    {"id": "Garlic", "name_en": "Garlic", "name_ta": "பூண்டு", "variety": "Hill Garlic"},
    {"id": "Ginger", "name_en": "Ginger", "name_ta": "இஞ்சி", "variety": "Green Ginger"},
    {"id": "Cabbage", "name_en": "Cabbage", "name_ta": "முட்டைக்கோஸ்", "variety": "Green"},
    {"id": "Cauliflower", "name_en": "Cauliflower", "name_ta": "காலிஃபிளவர்", "variety": "Snowball"},
    {"id": "Drumstick", "name_en": "Drumstick", "name_ta": "முருங்கைக்காய்", "variety": "PKM-1"},
    {"id": "Beetroot", "name_en": "Beetroot", "name_ta": "பீட்ரூட்", "variety": "Local"},
    {"id": "Coriander", "name_en": "Coriander", "name_ta": "கொத்தமல்லி", "variety": "Leaves"},
    {"id": "Mango", "name_en": "Mango", "name_ta": "மாம்பழம்", "variety": "Salem / Alphonso"},
    {"id": "Turmeric", "name_en": "Turmeric", "name_ta": "மஞ்சள்", "variety": "Erode Finger"},
    {"id": "Cotton", "name_en": "Cotton", "name_ta": "பருத்தி", "variety": "MCU-5"},
]


def _bootstrap_database_if_needed() -> None:
    ensure_db_schema(DB_PATH)
    init_auth_tables(DB_PATH)
    conn = get_connection(DB_PATH)
    row = conn.execute("SELECT COUNT(*) AS cnt, MAX(date) AS max_date FROM mandi_prices").fetchone()
    conn.close()
    if not row or row["cnt"] == 0:
        logger.info("Empty database detected — fast seeding Tamil Nadu mandi baseline dataset...")
        if IS_VERCEL:
            fast_pure_python_seed(db_path=DB_PATH, num_days=14, use_network=True)
        else:
            try:
                from run_pipeline import run_pipeline
                run_pipeline(db_path=DB_PATH, use_network=True, num_days=14)
            except ImportError:
                fast_pure_python_seed(db_path=DB_PATH, num_days=14, use_network=True)


@asynccontextmanager
async def lifespan(app: FastAPI):
    global scheduler
    _bootstrap_database_if_needed()
    if not IS_VERCEL:
        try:
            from apscheduler.schedulers.asyncio import AsyncIOScheduler
            from run_pipeline import run_pipeline
            scheduler = AsyncIOScheduler()
            scheduler.add_job(run_pipeline, "cron", hour=6, minute=0, id="daily_pipeline", replace_existing=True)
            scheduler.start()
        except Exception as e:
            logger.warning(f"Scheduler start skipped: {e}")
    yield
    try:
        if scheduler and scheduler.running:
            scheduler.shutdown(wait=False)
    except Exception:
        pass


app = FastAPI(
    title="Uzhavan Agent (உழவன் முகவர்) — Tamil Nadu Farmer AI Decision System",
    description="AI tool-calling agent helping Tamil Nadu farmers decide SELL vs WAIT vs NOT ENOUGH DATA, with live/demo transparency, weather, subsidies, crop advice, and OCR.",
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------- REQUEST MODELS ----------------
class AgentChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)
    language: Optional[str] = None
    default_mandi: Optional[str] = None
    default_crop: Optional[str] = None
    transport_cost_per_quintal: Optional[float] = None
    provider: str = "groq"
    model: Optional[str] = None


class AlertConfirmRequest(BaseModel):
    crop: str
    mandi: str
    condition: str
    confirmed: bool = True


class CropRecommendRequest(BaseModel):
    nitrogen: float
    phosphorus: float
    potassium: float
    temperature: float
    humidity: float
    ph: float
    rainfall: float


def _extract_token(authorization: Optional[str], token: Optional[str]) -> Optional[str]:
    if token:
        return token
    if authorization:
        parts = authorization.split()
        if len(parts) == 2 and parts[0].lower() == "bearer":
            return parts[1]
        return authorization
    return None


# ---------------- SYSTEM STATUS ----------------
@app.get("/api/status")
def api_status():
    ensure_db_schema(DB_PATH)
    conn = get_connection(DB_PATH)
    row = conn.execute("SELECT MAX(date) AS max_date, COUNT(*) AS cnt FROM mandi_prices").fetchone()
    demo_cnt = conn.execute("SELECT COUNT(*) AS cnt FROM mandi_prices WHERE source = 'demo_simulated'").fetchone()["cnt"]
    live_cnt = conn.execute("SELECT COUNT(*) AS cnt FROM mandi_prices WHERE source != 'demo_simulated'").fetchone()["cnt"]
    conn.close()
    return {
        "system": "Uzhavan Agent (உழவன் முகவர்)",
        "status": "online",
        "latest_date": row["max_date"] if row else None,
        "total_records": row["cnt"] if row else 0,
        "live_records": live_cnt,
        "demo_records": demo_cnt,
        "llm_configured": bool(GROQ_API_KEY),
    }


# ---------------- AGENT ENDPOINT ----------------
@app.post("/api/agent/chat")
def api_agent_chat(req: AgentChatRequest):
    _bootstrap_database_if_needed()
    return run_agent_query(
        message=req.message,
        language=req.language,
        default_mandi=req.default_mandi,
        default_crop=req.default_crop,
        transport_cost_per_quintal=req.transport_cost_per_quintal,
        provider=req.provider,
        model=req.model,
        db_path=DB_PATH,
    )


# ---------------- MARKET, DECISION & CHART ENDPOINTS ----------------
@app.get("/api/crops")
@app.get("/crops")
def api_crops():
    return SUPPORTED_CROPS


@app.get("/api/markets")
@app.get("/markets")
def api_markets():
    coords = load_mandi_coords()
    return [
        {"market": name, "district": info.get("district", name), "lat": info["lat"], "lng": info["lng"]}
        for name, info in sorted(coords.items())
    ]


@app.get("/api/decision/{crop}/{mandi}")
@app.get("/decision/{crop}/{mandi}")
def api_decision(
    crop: str,
    mandi: str,
    transport_cost_per_quintal: Optional[float] = Query(default=None),
):
    _bootstrap_database_if_needed()
    hist = get_price_history(crop, mandi, days=90, db_path=DB_PATH)
    if not hist.get("ok"):
        raise HTTPException(status_code=404, detail=hist.get("error", "Data not found."))
    fc = get_forecast(crop, mandi, db_path=DB_PATH)
    anom = check_anomaly(crop, mandi, db_path=DB_PATH)
    near = compare_nearby_mandis(crop, mandi, transport_cost_per_quintal=transport_cost_per_quintal, db_path=DB_PATH)

    latest_rec = dict(hist["latest_record"])
    if anom.get("ok"):
        latest_rec["is_anomaly"] = anom.get("is_anomaly", False)
        latest_rec["is_confirmed"] = anom.get("is_confirmed", False)
        latest_rec["pct_change_dod"] = anom.get("pct_change_dod", latest_rec.get("pct_change_dod", 0.0))

    decision = compute_farmer_decision(
        latest_record=latest_rec,
        forecast_7days=fc.get("forecast_7days", []) if fc.get("ok") else [],
        nearby_records=near.get("nearby_records_raw", []) if near.get("ok") else [],
        avg_30d_price=hist.get("avg_30d_price"),
        history_count=hist.get("history_count", 0),
        all_sources=hist.get("all_sources"),
        transport_cost_per_quintal=transport_cost_per_quintal,
    )
    decision["crop"] = hist["crop"]
    decision["mandi"] = hist["mandi"]
    decision["history"] = hist["history"][-30:]
    decision["forecast_7days"] = fc.get("forecast_7days", []) if fc.get("ok") else []
    return decision


@app.get("/api/prices/{crop}/{mandi}")
def api_prices(crop: str, mandi: str):
    _bootstrap_database_if_needed()
    hist = get_price_history(crop, mandi, days=90, db_path=DB_PATH)
    if not hist.get("ok"):
        raise HTTPException(status_code=404, detail=hist.get("error", "Not found"))
    return hist


# ---------------- ALERTS WITH USER CONFIRMATION ----------------
@app.post("/api/alerts/confirm")
def api_confirm_alert(
    req: AlertConfirmRequest,
    authorization: Optional[str] = Header(None),
    token: Optional[str] = Query(None),
):
    auth_token = _extract_token(authorization, token)
    user = get_user_by_token(auth_token, db_path=DB_PATH) if auth_token else None
    uid = user["id"] if user else None
    return create_alert(
        crop=req.crop,
        mandi=req.mandi,
        condition=req.condition,
        confirmed=req.confirmed,
        user_id=uid,
        db_path=DB_PATH,
    )


@app.get("/api/alerts/list")
def api_list_alerts():
    ensure_db_schema(DB_PATH)
    conn = get_connection(DB_PATH)
    rows = conn.execute(
        "SELECT id, user_id, crop, mandi, condition, status, confirmed_at FROM farmer_alerts ORDER BY id DESC LIMIT 50"
    ).fetchall()
    conn.close()
    return {"alerts": [dict(r) for r in rows]}


@app.delete("/api/alerts/{alert_id}")
def api_delete_alert(alert_id: int):
    ensure_db_schema(DB_PATH)
    conn = get_connection(DB_PATH)
    conn.execute("DELETE FROM farmer_alerts WHERE id = ?", (alert_id,))
    conn.commit()
    conn.close()
    return {"success": True}


# ---------------- PIPELINE REFRESH ----------------
@app.post("/api/pipeline/refresh-live")
def api_refresh_live():
    res = update_today_live_prices(db_path=DB_PATH)
    clear_api_cache()
    return res


@app.post("/api/pipeline/run")
def api_run_pipeline():
    from run_pipeline import run_pipeline
    df = run_pipeline(db_path=DB_PATH, use_network=True)
    clear_api_cache()
    return {"status": "success", "rows_processed": len(df)}


# ---------------- ADVISOR ENDPOINTS (WEATHER, SUBSIDIES, CROP, OCR) ----------------
@app.get("/api/weather")
async def api_weather(city: Optional[str] = None, lat: Optional[float] = None, lon: Optional[float] = None):
    return await fetch_weather(city=city, lat=lat, lon=lon)


@app.get("/api/subsidies")
def api_subsidies(query: str = "", category: str = "all"):
    return search_subsidies(query=query, category=category)


@app.post("/api/crop-recommend")
def api_crop_recommend(req: CropRecommendRequest):
    return recommend_crops(
        nitrogen=req.nitrogen,
        phosphorus=req.phosphorus,
        potassium=req.potassium,
        temperature=req.temperature,
        humidity=req.humidity,
        ph=req.ph,
        rainfall=req.rainfall,
    )


@app.post("/api/fertilizer-ocr")
async def api_fertilizer_ocr(file: UploadFile = File(...)):
    image_bytes = await file.read()
    return analyze_fertilizer_label(image_bytes=image_bytes, mime=file.content_type or "image/jpeg")


# ---------------- AUTH ENDPOINTS (PBKDF2 SALTED AUTH) ----------------
@app.post("/api/auth/register")
def api_register(req: RegisterRequest):
    init_auth_tables(DB_PATH)
    try:
        return register_user(req, db_path=DB_PATH)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/api/auth/login")
def api_login(req: LoginRequest):
    init_auth_tables(DB_PATH)
    try:
        return login_user(req, db_path=DB_PATH)
    except ValueError as e:
        raise HTTPException(status_code=401, detail=str(e))


@app.get("/api/auth/me")
def api_me(authorization: Optional[str] = Header(None), token: Optional[str] = Query(None)):
    auth_token = _extract_token(authorization, token)
    if not auth_token:
        raise HTTPException(status_code=401, detail="Missing authentication token.")
    user = get_user_by_token(auth_token, db_path=DB_PATH)
    if not user:
        raise HTTPException(status_code=401, detail="Session expired or invalid.")
    return {"user": user}


@app.post("/api/auth/logout")
def api_logout(authorization: Optional[str] = Header(None), token: Optional[str] = Query(None)):
    auth_token = _extract_token(authorization, token)
    if auth_token:
        logout_user(auth_token, db_path=DB_PATH)
    return {"success": True}


@app.put("/api/auth/profile")
def api_update_profile(req: ProfileUpdateRequest, authorization: Optional[str] = Header(None), token: Optional[str] = Query(None)):
    auth_token = _extract_token(authorization, token)
    if not auth_token:
        raise HTTPException(status_code=401, detail="Authentication required.")
    user = get_user_by_token(auth_token, db_path=DB_PATH)
    if not user:
        raise HTTPException(status_code=401, detail="Session expired or invalid.")
    return {"success": True, "user": update_user_profile(user["id"], req, db_path=DB_PATH)}


# ---------------- REACT SPA STATIC SERVING ----------------
FRONTEND_DIST = BASE_DIR / "frontend" / "dist"
if (FRONTEND_DIST / "assets").exists():
    app.mount("/assets", StaticFiles(directory=str(FRONTEND_DIST / "assets")), name="assets")


@app.get("/")
@app.get("/advisor")
def serve_react_spa():
    index_file = FRONTEND_DIST / "index.html"
    if index_file.exists():
        return FileResponse(str(index_file))
    return {"message": "Uzhavan Agent API online. Build frontend (`cd frontend && npm run build`) for UI."}
