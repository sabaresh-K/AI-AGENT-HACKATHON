# Uzhavan Agent (உழவன் முகவர்) 🌾🤖

**Tamil Nadu Farmer Market Decision & Agricultural Advisory AI Agent**  
Answers *"Should I sell my crop now or wait, and where?"* in **Tamil and English** using real tool calling, deterministic code-computed decisions, STL + Isolation Forest anomaly detection, and honest data provenance.

---

## 🏗️ Architecture Diagram

```mermaid
flowchart TB
    User["Farmer (Tamil / English / Voice)"] --> ReactUI["React + Vite 3D Visual UI"]
    ReactUI -->|"REST / JSON"| FastAPI["FastAPI Unified Backend (api/main.py)"]

    FastAPI --> Agent["Tool-Calling Agent (agent/orchestrator.py)"]
    Agent -->|"Groq llama-3.3-70b-versatile / Fallback"| Tools["7 Grounded Tools (agent/tools.py)"]

    Tools --> PriceHist["get_price_history"]
    Tools --> Forecast["get_forecast (AR1 + Weekly Seasonality)"]
    Tools --> Anomaly["check_anomaly (STL + Z-Score + IQR + Isolation Forest)"]
    Tools --> Nearby["compare_nearby_mandis (Haversine Distance)"]
    Tools --> Weather["get_weather (OpenWeatherMap / Open-Meteo)"]
    Tools --> Subsidies["get_subsidies (16 TN & Central Schemes)"]
    Tools --> Alert["create_alert (2-Step User Confirmation)"]

    PriceHist --> Decision["Deterministic Code Decision Engine (models/decision.py)<br/>SELL | WAIT | NOT ENOUGH DATA"]
    Forecast --> Decision
    Anomaly --> Decision
    Nearby --> Decision

    ETL["ETL Pipeline (etl/fetch_agmarknet.py + fetch_live_real_prices.py)"] -->|"source flag: agmarknet_live / live_scraped_today / demo_simulated"| SQLite[("SQLite WAL DB")]
    SQLite --> Tools
    Auth["Single PBKDF2 Salted Auth (api/auth.py)"] --> SQLite
    FastAPI --> Advisory["Advisor Services (advisory/services.py)<br/>Weather • Subsidies • Crop Rec • Fertilizer OCR"]
```

---

## 📦 Core Modules & Capabilities

| Module | Path | Key Features |
| :--- | :--- | :--- |
| **ETL & 177 TN Mandis** | `etl/`, `config/mandi_coords.json` | Agmarknet + live TN wholesale ingestion with explicit `source` provenance (`agmarknet_live`, `live_scraped_today`, `demo_simulated`). |
| **Time-Series & Anomaly Models** | `models/decompose.py`, `anomaly.py`, `cross_market.py`, `forecast.py` | STL seasonal-trend decomposition, Z-score + IQR + Isolation Forest anomaly scoring, spatial consensus, and 7-day forecast. |
| **Deterministic Decision Engine** | `models/decision.py` | Code-computed `SELL`, `WAIT`, or `NOT ENOUGH DATA` verdict with staleness checks (`STALE_DATA_DAYS`), `is_demo` provenance, confidence notes, and distance-based nearby mandi comparison (transport cost excluded unless entered). |
| **Tool-Calling AI Agent** | `agent/tools.py`, `agent/orchestrator.py` | 7 grounded tools with bilingual Tamil/English entity parsing, Groq `llama-3.3-70b-versatile` tool-calling loop, offline deterministic fallback, live activity log, and 2-step alert confirmation. |
| **Advisory Services** | `advisory/services.py` | Live 5-day weather (OpenWeatherMap / Open-Meteo), 16+ TN & Central subsidies, soil/climate crop recommender, and Groq Vision fertilizer label OCR. |
| **Salted Auth & Unified API** | `api/auth.py`, `api/main.py` | PBKDF2 salted authentication, farmer alert persistence, and FastAPI REST endpoints serving the React bundle. |
| **React 3D Visual Frontend** | `frontend/` | React + Vite UI with custom 3D isometric SVG icons, interactive SVG 30-day + 7-day forecast chart, nearby mandi comparison bars, voice input (`ta-IN`/`en-IN`), Advisor page, and live tool activity log. |
| **Automated Test Suite** | `tests/test_agent_and_pipeline.py` | 10 tests covering missing mandi, unknown crop, API failure, stale data, demo data labeling, Tamil end-to-end flow, transport cost rule, alert confirmation, auth, and FastAPI/React serving. |

---

## 🚀 Setup Steps

### 1. Prerequisites
- Python 3.10+
- Node.js 18+ and npm

### 2. Configure Environment Variables
```bash
cd uzhavan-agent
cp .env.example .env
# Edit .env to add GROQ_API_KEY, AGMARKNET_API_KEY, OPENWEATHER_API_KEY (optional for offline/demo mode)
```

### 3. Install Backend Dependencies & Build Frontend
```bash
pip install -r requirements.txt
cd frontend
npm install
npm run build
cd ..
```

### 4. Run the Unified Application
```bash
uvicorn api.main:app --host 127.0.0.1 --port 8000
```
Open `http://127.0.0.1:8000/` in your browser.  
*(On first startup, if SQLite is empty, the ETL pipeline automatically populates Tamil Nadu mandi data with explicit `live_scraped_today` / `demo_simulated` provenance.)*

### 5. Run Tests
```bash
python -m pytest tests/ -v
```

---

## 🎬 2-Minute Demo Script

1. **[0:00 - 0:25] Problem & Bilingual Landing:**  
   Open `http://127.0.0.1:8000/`. Point out the Tamil/English toggle, 3D visual cards, and the explicit **"Demo data" / "Live + Demo"** provenance badge (never pretending simulated history is real).
2. **[0:25 - 0:55] Tamil Voice / Chat Market Decision:**  
   Click the Tamil chip `"மதுரை சந்தையில் தக்காளி இன்று விற்கலாமா அல்லது காத்திருக்கலாமா?"` (or use the microphone button).  
   Show:
   - **Decision Card**: `SELL` or `WAIT` computed in Python code, with **Data Date**, **Source (`Demo data` or `Live`)**, and **Confidence Note**.
   - **Activity Log**: Expand the 4 tool calls (`get_price_history`, `get_forecast`, `check_anomaly`, `compare_nearby_mandis`) showing exact arguments, latency, and JSON outputs.
3. **[0:55 - 1:25] Nearby Mandis & Transport Cost Transparency:**  
   Point to the **Price & 7-Day Forecast Chart** and the **Nearby Mandis Comparison** bar chart. Highlight that **distance in km** is shown and **"Transport cost NOT included"** is explicitly displayed until the farmer enters ₹150 in the optional transport cost box and clicks **Analyze**.
4. **[1:25 - 1:40] Safe Alert Confirmation:**  
   Click **Set +10% Price Alert** -> show the **Confirm Price Alert** prompt -> click **Confirm & Save** to persist to SQLite.
5. **[1:40 - 2:00] Advisor Page:**  
   Switch to the **Advisor** tab to show live 5-day weather with 3D weather orbs, searchable TN/Central subsidies, Soil NPK crop recommendation, and Fertilizer Label OCR.
