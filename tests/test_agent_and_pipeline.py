"""
Comprehensive Test Suite for Uzhavan Agent:
Covers:
1. Missing mandi clarification -> NOT ENOUGH DATA
2. Unknown crop validation -> NOT ENOUGH DATA
3. Tool / API failure -> NOT ENOUGH DATA (no hallucinated numbers)
4. Stale data detection (> 7 days old) -> NOT ENOUGH DATA
5. Demo data labelling in UI payload & agent text ("Demo data")
6. End-to-end Tamil question with tool activity log & deterministic code decision
7. Nearby mandi distance + transport cost excluded unless entered
8. Alert confirmation rule (save only after confirmed=True)
9. Single salted PBKDF2 auth + FastAPI endpoints + React UI serving
"""

from datetime import datetime, timedelta
from pathlib import Path
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from etl.clean import ensure_db_schema, save_to_db, get_connection
from etl.fetch_live_real_prices import populate_real_market_data
from models.decompose import run_decomposition_pipeline
from models.anomaly import detect_anomalies
from models.cross_market import evaluate_cross_market_anomalies
from models.alert_text import attach_alert_messages
from run_pipeline import save_anomalies_to_db
from agent.tools import create_alert, compare_nearby_mandis
from agent.orchestrator import run_agent_query
from api.auth import RegisterRequest, LoginRequest, init_auth_tables, register_user, login_user


@pytest.fixture(scope="module")
def seeded_demo_db(tmp_path_factory) -> Path:
    """Creates an isolated SQLite DB seeded with 30 days of offline demo_simulated data."""
    db_path = tmp_path_factory.mktemp("db") / "test_uzhavan.db"
    ensure_db_schema(db_path)
    init_auth_tables(db_path)
    populate_real_market_data(num_days=30, db_path=db_path, use_network=False)

    conn = get_connection(db_path)
    df_prices = pd.read_sql_query("SELECT * FROM mandi_prices ORDER BY date ASC", conn)
    conn.close()

    df_decomp = run_decomposition_pipeline(df_prices)
    df_anom = detect_anomalies(df_decomp)
    df_cross = evaluate_cross_market_anomalies(df_anom)
    df_final = attach_alert_messages(df_cross)
    save_anomalies_to_db(df_final, db_path=db_path)
    return db_path


def test_missing_mandi_returns_clarification(seeded_demo_db: Path):
    res = run_agent_query(
        message="Should I sell Tomato today?",
        language="en",
        db_path=seeded_demo_db,
    )
    assert res["needs_clarification"] is True
    assert res["missing_field"] == "mandi"
    assert res["decision_card"]["decision"] == "NOT ENOUGH DATA"
    assert "mandi" in res["reply"].lower()


def test_unknown_crop_returns_not_enough_data(seeded_demo_db: Path):
    res = run_agent_query(
        message="Should I sell Dragonfruit in Madurai today?",
        language="en",
        db_path=seeded_demo_db,
    )
    assert res["decision_card"]["decision"] == "NOT ENOUGH DATA"
    assert len(res["activity_log"]) >= 1
    assert res["activity_log"][0]["tool"] == "get_price_history"
    assert res["activity_log"][0]["ok"] is False


def test_api_failure_returns_not_enough_data(seeded_demo_db: Path):
    def failing_price_tool(**kwargs):
        return {"ok": False, "error_code": "API_TIMEOUT", "error": "Agmarknet upstream API timed out"}

    res = run_agent_query(
        message="Should I sell Tomato in Madurai today?",
        language="en",
        db_path=seeded_demo_db,
        tool_overrides={"get_price_history": failing_price_tool},
    )
    assert res["decision_card"]["decision"] == "NOT ENOUGH DATA"
    assert "timed out" in res["decision_card"]["explanation_en"].lower()
    assert res["activity_log"][0]["ok"] is False


def test_stale_data_returns_not_enough_data(tmp_path: Path):
    db_path = tmp_path / "stale.db"
    ensure_db_schema(db_path)
    old_date = (datetime.now() - timedelta(days=20)).strftime("%Y-%m-%d")
    df = pd.DataFrame([
        {
            "date": old_date, "state": "Tamil Nadu", "district": "Madurai", "market": "Madurai",
            "commodity": "Tomato", "variety": "Local", "min_price": 2400.0, "max_price": 2800.0,
            "modal_price": 2600.0, "arrivals_tonnes": 25.0, "market_lat": 9.9252, "market_lng": 78.1198,
            "source": "agmarknet_live",
        }
    ])
    save_to_db(df, db_path=db_path)

    res = run_agent_query(
        message="Should I sell Tomato in Madurai today?",
        language="en",
        db_path=db_path,
    )
    assert res["decision_card"]["decision"] == "NOT ENOUGH DATA"
    assert res["decision_card"]["is_stale"] is True
    assert res["decision_card"]["data_date"] == old_date


def test_demo_data_labelling_in_card_and_reply(seeded_demo_db: Path):
    res = run_agent_query(
        message="Should I sell Onion in Koyambedu today?",
        language="en",
        db_path=seeded_demo_db,
    )
    card = res["decision_card"]
    assert card["decision"] in ("SELL", "WAIT")
    assert card["is_demo"] is True
    assert "demo data" in card["source_label"].lower()
    assert "demo data" in res["reply"].lower()
    assert card["data_date"] is not None


def test_tamil_question_end_to_end(seeded_demo_db: Path):
    res = run_agent_query(
        message="மதுரை சந்தையில் தக்காளி இன்று விற்கலாமா அல்லது காத்திருக்கலாமா?",
        db_path=seeded_demo_db,
    )
    assert res["language"] == "ta"
    card = res["decision_card"]
    assert card["decision"] in ("SELL", "WAIT")
    assert card["crop"] == "Tomato"
    assert card["mandi"] == "Madurai"
    called_tools = [step["tool"] for step in res["activity_log"]]
    assert "get_price_history" in called_tools
    assert "get_forecast" in called_tools
    assert "check_anomaly" in called_tools
    assert "compare_nearby_mandis" in called_tools
    assert "மாதிரி தரவு" in res["reply"]
    assert "மதுரை" in res["reply"]


def test_nearby_mandi_transport_cost_rule(seeded_demo_db: Path):
    without_cost = compare_nearby_mandis("Tomato", "Madurai", transport_cost_per_quintal=None, db_path=seeded_demo_db)
    assert without_cost["ok"] is True
    assert without_cost["transport_cost_included"] is False
    assert "not included" in without_cost["transport_note"].lower()
    if without_cost["nearby_mandis"]:
        first = without_cost["nearby_mandis"][0]
        assert first["distance_km"] >= 0
        assert first["transport_cost"] is None
        assert first["net_gain"] is None

    with_cost = compare_nearby_mandis("Tomato", "Madurai", transport_cost_per_quintal=150.0, db_path=seeded_demo_db)
    assert with_cost["transport_cost_included"] is True
    if with_cost["nearby_mandis"]:
        first = with_cost["nearby_mandis"][0]
        assert first["transport_cost"] == 150.0
        assert first["net_gain"] == first["price_diff"] - 150.0


def test_alert_requires_confirmation_before_saving(seeded_demo_db: Path):
    pending = create_alert("Tomato", "Madurai", "price >= 3500", confirmed=False, db_path=seeded_demo_db)
    assert pending["status"] == "confirmation_required"
    assert pending["saved"] is False

    conn = get_connection(seeded_demo_db)
    cnt_before = conn.execute("SELECT COUNT(*) FROM farmer_alerts").fetchone()[0]
    conn.close()
    assert cnt_before == 0

    saved = create_alert("Tomato", "Madurai", "price >= 3500", confirmed=True, db_path=seeded_demo_db)
    assert saved["status"] == "saved"
    assert saved["saved"] is True

    conn = get_connection(seeded_demo_db)
    cnt_after = conn.execute("SELECT COUNT(*) FROM farmer_alerts").fetchone()[0]
    conn.close()
    assert cnt_after == 1


def test_pbkdf2_salted_auth(seeded_demo_db: Path):
    reg = register_user(
        RegisterRequest(full_name="Muthu Kumar", phone="9876501234", password="secret123"),
        db_path=seeded_demo_db,
    )
    assert reg["success"] is True
    assert reg["token"]

    logged = login_user(LoginRequest(phone="9876501234", password="secret123"), db_path=seeded_demo_db)
    assert logged["success"] is True
    assert logged["user"]["full_name"] == "Muthu Kumar"


def test_fastapi_endpoints_and_react_bundle(seeded_demo_db: Path, monkeypatch):
    import api.main as api_main
    monkeypatch.setattr(api_main, "DB_PATH", seeded_demo_db)
    client = TestClient(api_main.app)

    r_root = client.get("/")
    assert r_root.status_code == 200
    assert "Uzhavan Agent" in r_root.text

    r_status = client.get("/api/status")
    assert r_status.status_code == 200
    assert r_status.json()["status"] == "online"

    r_agent = client.post("/api/agent/chat", json={"message": "Should I sell Tomato in Madurai today?", "language": "en"})
    assert r_agent.status_code == 200
    payload = r_agent.json()
    assert payload["decision_card"]["decision"] in ("SELL", "WAIT")
    assert len(payload["activity_log"]) >= 4

    r_crop = client.post(
        "/api/crop-recommend",
        json={"nitrogen": 80, "phosphorus": 40, "potassium": 60, "temperature": 24, "humidity": 70, "ph": 6.2, "rainfall": 70},
    )
    assert r_crop.status_code == 200
    assert "best_crop" in r_crop.json()

    r_sub = client.get("/api/subsidies?query=irrigation")
    assert r_sub.status_code == 200
    assert len(r_sub.json()) >= 1
