"""
Uzhavan Agent Orchestrator: agent/orchestrator.py
Implements real LLM tool calling (Groq llama-3.3-70b-versatile / Ollama)
with deterministic Python decision computation, strict number grounding,
full tool activity logging, and offline deterministic tool-calling fallback.
"""

import json
import logging
import re
import time
from datetime import datetime
from typing import Any, Dict, List, Optional, Callable

from config.config import DB_PATH, GROQ_API_KEY, LLM_MODEL, OLLAMA_BASE_URL
from etl.clean import load_mandi_coords
from models.decision import compute_farmer_decision
from agent.tools import (
    CROP_ALIASES,
    MANDI_ALIASES,
    resolve_crop,
    resolve_mandi,
    get_price_history,
    get_forecast,
    check_anomaly,
    compare_nearby_mandis,
    get_weather,
    get_subsidies,
    create_alert,
)

logger = logging.getLogger(__name__)

TOOL_SCHEMAS = [
    {
        "type": "function",
        "function": {
            "name": "get_price_history",
            "description": "Get historical and latest wholesale prices (INR/quintal), 30-day average, data date, and data source (live vs demo) for a Tamil Nadu crop and mandi.",
            "parameters": {
                "type": "object",
                "properties": {
                    "crop": {"type": "string", "description": "Crop name in English or Tamil, e.g. Tomato, Onion, Rice, தக்காளி"},
                    "mandi": {"type": "string", "description": "Tamil Nadu mandi/market name, e.g. Madurai, Koyambedu, Erode, மதுரை"},
                },
                "required": ["crop", "mandi"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_forecast",
            "description": "Get 7-day price forecast, projected price, and trend direction for a crop and mandi.",
            "parameters": {
                "type": "object",
                "properties": {
                    "crop": {"type": "string"},
                    "mandi": {"type": "string"},
                },
                "required": ["crop", "mandi"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "check_anomaly",
            "description": "Check STL + Z-score + IQR + Isolation Forest price anomaly and spatial cross-mandi confirmation.",
            "parameters": {
                "type": "object",
                "properties": {
                    "crop": {"type": "string"},
                    "mandi": {"type": "string"},
                },
                "required": ["crop", "mandi"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "compare_nearby_mandis",
            "description": "Compare prices at nearby Tamil Nadu mandis with distance in km. Transport cost is NOT included unless transport_cost_per_quintal is provided.",
            "parameters": {
                "type": "object",
                "properties": {
                    "crop": {"type": "string"},
                    "mandi": {"type": "string"},
                    "transport_cost_per_quintal": {"type": "number", "description": "Optional user-provided transport cost per quintal in INR"},
                },
                "required": ["crop", "mandi"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_weather",
            "description": "Get current weather and 5-day forecast for a Tamil Nadu city or district.",
            "parameters": {
                "type": "object",
                "properties": {
                    "location": {"type": "string", "description": "City or district name in Tamil Nadu"},
                },
                "required": ["location"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_subsidies",
            "description": "Search Tamil Nadu and Central Government agricultural schemes and subsidies.",
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {"type": "string", "description": "Topic or keyword such as drip irrigation, solar, loan, insurance, fertilizer"},
                },
                "required": ["query"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "create_alert",
            "description": "Prepare a price alert for the farmer. Always call with confirmed=false first so the user can confirm before saving.",
            "parameters": {
                "type": "object",
                "properties": {
                    "crop": {"type": "string"},
                    "mandi": {"type": "string"},
                    "condition": {"type": "string", "description": "Trigger condition, e.g. 'price >= 3500' or 'spike > 15%'"},
                },
                "required": ["crop", "mandi", "condition"],
            },
        },
    },
]


def detect_language(message: str, preferred_lang: Optional[str] = None) -> str:
    if re.search(r"[\u0B80-\u0BFF]", message or ""):
        return "ta"
    if preferred_lang in ("ta", "en"):
        return preferred_lang
    return "en"


def parse_user_entities(
    message: str,
    default_crop: Optional[str] = None,
    default_mandi: Optional[str] = None,
    db_path=DB_PATH,
) -> Dict[str, Any]:
    """Extracts crop, mandi, optional transport cost, and secondary intents from Tamil/English text."""
    text = (message or "").strip()
    lower = text.lower()

    # Check crop aliases longest-first to avoid partial shadows
    found_crop = None
    for alias in sorted(CROP_ALIASES.keys(), key=len, reverse=True):
        if alias in lower:
            found_crop = CROP_ALIASES[alias]
            break

    # Check mandi aliases + 177 mandi coordinates
    found_mandi = None
    for alias in sorted(MANDI_ALIASES.keys(), key=len, reverse=True):
        if alias in lower:
            found_mandi = MANDI_ALIASES[alias]
            break
    if not found_mandi:
        coords = load_mandi_coords()
        for m in sorted(coords.keys(), key=len, reverse=True):
            if m.lower() in lower:
                found_mandi = m
                break

    # Detect explicit unknown crop pattern like "sell <word> in <mandi>" or "<word> price"
    unknown_crop_candidate = None
    if not found_crop:
        m_en = re.search(r"(?:sell|price of|rate for|for)\s+([a-zA-Z]{3,25})(?:\s+in|\s+at|\?|$)", lower)
        if m_en:
            cand = m_en.group(1)
            if cand not in ("my", "crop", "crops", "now", "today", "market", "mandi", "the", "this", "weather", "subsidy", "subsidies"):
                unknown_crop_candidate = cand
        else:
            m_ta = re.search(r"([\u0B80-\u0BFF]{3,20})\s+(?:விலை|விற்க|சந்தை)", text)
            if m_ta:
                cand_ta = m_ta.group(1)
                if cand_ta not in ("இன்று", "இப்போது", "பயிர்", "எந்த", "சந்தை"):
                    unknown_crop_candidate = cand_ta

    # Optional user-provided transport cost
    transport_cost = None
    t_match = re.search(r"(?:transport|freight|லாரி|வாடகை|போக்குவரத்து)\s*(?:cost|is|:|₹|rs\.?)?\s*(\d{2,5})", lower)
    if t_match:
        transport_cost = float(t_match.group(1))

    wants_weather = any(w in lower for w in ["weather", "rain", "climate", "வானிலை", "மழை", "வெப்பம்"])
    wants_subsidy = any(w in lower for w in ["subsidy", "subsidies", "scheme", "loan", "insurance", "மானியம்", "திட்டம்", "கடன்", "காப்பீடு"])
    wants_alert = any(w in lower for w in ["alert", "notify", "remind", "எச்சரிக்கை", "அறிவிப்பு"])
    wants_market_advice = any(
        w in lower
        for w in [
            "sell", "wait", "hold", "price", "rate", "mandi", "market", "forecast", "where",
            "விற்க", "காத்திரு", "விலை", "சந்தை", "எங்கே", "இன்று", "விற்பனை",
        ]
    ) or bool(found_crop) or bool(unknown_crop_candidate)

    return {
        "crop": found_crop or (None if unknown_crop_candidate else default_crop),
        "explicit_crop": found_crop,
        "unknown_crop_candidate": unknown_crop_candidate,
        "mandi": found_mandi or default_mandi,
        "explicit_mandi": found_mandi,
        "transport_cost": transport_cost,
        "wants_weather": wants_weather,
        "wants_subsidy": wants_subsidy,
        "wants_alert": wants_alert,
        "wants_market_advice": wants_market_advice,
    }


def run_agent_query(
    message: str,
    language: Optional[str] = None,
    default_mandi: Optional[str] = None,
    default_crop: Optional[str] = None,
    transport_cost_per_quintal: Optional[float] = None,
    provider: str = "groq",
    model: Optional[str] = None,
    db_path=DB_PATH,
    reference_date: Optional[datetime] = None,
    tool_overrides: Optional[Dict[str, Callable[..., Dict[str, Any]]]] = None,
) -> Dict[str, Any]:
    """
    Executes the Uzhavan Agent end-to-end:
    1. Detects language & extracts entities.
    2. Runs LLM tool-calling loop (when API key available) OR deterministic tool-calling flow.
    3. Computes SELL / WAIT / NOT ENOUGH DATA strictly in code via compute_farmer_decision().
    4. Returns structured response with decision_card, activity_log, chart_data, and pending_alert.
    """
    lang = detect_language(message, language)
    entities = parse_user_entities(message, default_crop=default_crop, default_mandi=default_mandi, db_path=db_path)
    effective_transport = transport_cost_per_quintal if transport_cost_per_quintal is not None else entities["transport_cost"]

    activity_log: List[Dict[str, Any]] = []
    tool_outputs: Dict[str, Any] = {}
    pending_alert: Optional[Dict[str, Any]] = None

    overrides = tool_overrides or {}

    def invoke_tool(name: str, args: Dict[str, Any]) -> Dict[str, Any]:
        nonlocal pending_alert
        t0 = time.perf_counter()
        try:
            if name in overrides:
                res = overrides[name](**args)
            elif name == "get_price_history":
                res = get_price_history(
                    crop=args.get("crop", ""),
                    mandi=args.get("mandi", ""),
                    db_path=db_path,
                    reference_date=reference_date,
                )
            elif name == "get_forecast":
                res = get_forecast(
                    crop=args.get("crop", ""),
                    mandi=args.get("mandi", ""),
                    db_path=db_path,
                    reference_date=reference_date,
                )
            elif name == "check_anomaly":
                res = check_anomaly(
                    crop=args.get("crop", ""),
                    mandi=args.get("mandi", ""),
                    db_path=db_path,
                    reference_date=reference_date,
                )
            elif name == "compare_nearby_mandis":
                t_arg = args.get("transport_cost_per_quintal", effective_transport)
                res = compare_nearby_mandis(
                    crop=args.get("crop", ""),
                    mandi=args.get("mandi", ""),
                    transport_cost_per_quintal=t_arg,
                    db_path=db_path,
                    reference_date=reference_date,
                )
            elif name == "get_weather":
                res = get_weather(location=args.get("location", ""))
            elif name == "get_subsidies":
                res = get_subsidies(query=args.get("query", ""))
            elif name == "create_alert":
                res = create_alert(
                    crop=args.get("crop", ""),
                    mandi=args.get("mandi", ""),
                    condition=args.get("condition", ""),
                    confirmed=False,  # Agent NEVER saves without user confirmation
                    db_path=db_path,
                )
                if res.get("status") == "confirmation_required":
                    pending_alert = res["pending_alert"]
            else:
                res = {"ok": False, "error": f"Unknown tool '{name}'"}
        except Exception as exc:
            res = {"ok": False, "error_code": "TOOL_EXCEPTION", "error": str(exc)}

        elapsed_ms = round((time.perf_counter() - t0) * 1000, 1)
        tool_outputs[name] = res
        activity_log.append({
            "tool": name,
            "args": args,
            "ok": bool(res.get("ok", True)),
            "duration_ms": elapsed_ms,
            "summary": _summarize_tool_result(name, res),
            "result": _compact_result_for_log(res),
        })
        return res

    # Handle missing mandi or unknown crop immediately when asking a market question
    if entities["wants_market_advice"] and not entities["wants_weather"] and not entities["wants_subsidy"]:
        if entities["unknown_crop_candidate"]:
            hist_err = invoke_tool(
                "get_price_history",
                {"crop": entities["unknown_crop_candidate"], "mandi": entities["mandi"] or "Madurai"},
            )
            card = compute_farmer_decision(None, [], tool_error=hist_err.get("error"))
            reply = (
                f"மன்னிக்கவும், '{entities['unknown_crop_candidate']}' பயிர் எங்கள் சந்தை தரவுத்தளத்தில் இல்லை. "
                f"ஆதரிக்கப்படும் பயிர்கள்: தக்காளி, வெங்காயம், நெல், உருளைக்கிழங்கு, வாழை, மஞ்சள், பருத்தி போன்றவை.\n"
                f"முடிவு: போதுமான தரவு இல்லை (NOT ENOUGH DATA)."
                if lang == "ta"
                else f"Sorry, '{entities['unknown_crop_candidate']}' is not a recognized crop in our market database. "
                f"Decision: NOT ENOUGH DATA — {hist_err.get('error', '')}"
            )
            return {
                "reply": reply,
                "language": lang,
                "mode": "validation",
                "needs_clarification": False,
                "missing_field": None,
                "decision_card": card,
                "activity_log": activity_log,
                "chart_data": None,
                "pending_alert": None,
            }

        if not entities["crop"] and not entities["mandi"]:
            msg_ta = "நீங்கள் எந்த பயிர் மற்றும் எந்த தமிழ்நாடு சந்தை (மண்டி) பற்றி கேட்கிறீர்கள்? எ.கா: 'மதுரையில் தக்காளி இன்று விற்கலாமா?'"
            msg_en = "Which crop and which Tamil Nadu mandi would you like me to check? For example: 'Should I sell Tomato in Madurai today?'"
            card = compute_farmer_decision(None, [], tool_error="Both crop and mandi are missing.")
            return {
                "reply": msg_ta if lang == "ta" else msg_en,
                "language": lang,
                "mode": "clarification",
                "needs_clarification": True,
                "missing_field": "crop_and_mandi",
                "decision_card": card,
                "activity_log": activity_log,
                "chart_data": None,
                "pending_alert": None,
            }

        if not entities["crop"]:
            msg_ta = f"{entities['mandi']} சந்தையில் எந்த பயிருக்கு விலை பார்க்க வேண்டும்? (எ.கா: தக்காளி, வெங்காயம், நெல்)"
            msg_en = f"Which crop should I check at {entities['mandi']} mandi? (e.g., Tomato, Onion, Rice, Banana)"
            card = compute_farmer_decision(None, [], tool_error="Crop name is missing.")
            return {
                "reply": msg_ta if lang == "ta" else msg_en,
                "language": lang,
                "mode": "clarification",
                "needs_clarification": True,
                "missing_field": "crop",
                "decision_card": card,
                "activity_log": activity_log,
                "chart_data": None,
                "pending_alert": None,
            }

        if not entities["mandi"]:
            msg_ta = f"{entities['crop']} பயிருக்கு எந்த தமிழ்நாடு சந்தையை (மண்டி) சரிபார்க்க வேண்டும்? (எ.கா: மதுரை, கோயம்பேடு, ஈரோடு, சேலம்)"
            msg_en = f"Which Tamil Nadu mandi should I check for {entities['crop']}? (e.g., Madurai, Koyambedu, Coimbatore, Erode, Salem)"
            card = compute_farmer_decision(None, [], tool_error="Mandi / market name is missing.")
            return {
                "reply": msg_ta if lang == "ta" else msg_en,
                "language": lang,
                "mode": "clarification",
                "needs_clarification": True,
                "missing_field": "mandi",
                "decision_card": card,
                "activity_log": activity_log,
                "chart_data": None,
                "pending_alert": None,
            }

    # Try real LLM tool calling (Groq or Ollama) if configured and not overridden offline
    llm_mode = "deterministic_tool_agent"
    llm_narrative: Optional[str] = None
    used_llm = False

    if provider == "groq" and GROQ_API_KEY and not tool_overrides:
        used_llm, llm_narrative = _run_groq_tool_loop(
            message=message,
            lang=lang,
            entities=entities,
            effective_transport=effective_transport,
            model=model or LLM_MODEL,
            invoke_tool=invoke_tool,
        )
        if used_llm:
            llm_mode = f"groq_tool_calling ({model or LLM_MODEL})"

    # Ensure core tools ran if LLM skipped any or if running offline/deterministic mode
    if entities["crop"] and entities["mandi"] and entities["wants_market_advice"]:
        c, m = entities["crop"], entities["mandi"]
        if "get_price_history" not in tool_outputs:
            invoke_tool("get_price_history", {"crop": c, "mandi": m})
        if tool_outputs.get("get_price_history", {}).get("ok"):
            if "get_forecast" not in tool_outputs:
                invoke_tool("get_forecast", {"crop": c, "mandi": m})
            if "check_anomaly" not in tool_outputs:
                invoke_tool("check_anomaly", {"crop": c, "mandi": m})
            if "compare_nearby_mandis" not in tool_outputs:
                invoke_tool(
                    "compare_nearby_mandis",
                    {"crop": c, "mandi": m, "transport_cost_per_quintal": effective_transport},
                )

    if entities["wants_weather"] and "get_weather" not in tool_outputs:
        loc = entities["mandi"] or "Chennai"
        invoke_tool("get_weather", {"location": loc})

    if entities["wants_subsidy"] and "get_subsidies" not in tool_outputs:
        invoke_tool("get_subsidies", {"query": message})

    if entities["wants_alert"] and entities["crop"] and entities["mandi"] and "create_alert" not in tool_outputs:
        hist_p = tool_outputs.get("get_price_history", {}).get("latest_price")
        cond = f"price >= {int(round(hist_p * 1.1))}" if hist_p else "price spike > 10%"
        invoke_tool("create_alert", {"crop": entities["crop"], "mandi": entities["mandi"], "condition": cond})

    # Compute deterministic decision strictly in CODE from tool outputs
    decision_card: Optional[Dict[str, Any]] = None
    chart_data: Optional[Dict[str, Any]] = None

    hist_res = tool_outputs.get("get_price_history")
    fc_res = tool_outputs.get("get_forecast")
    anom_res = tool_outputs.get("check_anomaly")
    near_res = tool_outputs.get("compare_nearby_mandis")

    if hist_res is not None:
        if not hist_res.get("ok"):
            decision_card = compute_farmer_decision(
                None, [], tool_error=hist_res.get("error", "Price history tool failed."),
                transport_cost_per_quintal=effective_transport,
                reference_date=reference_date,
            )
        elif hist_res.get("is_stale"):
            latest_rec = dict(hist_res["latest_record"])
            decision_card = compute_farmer_decision(
                latest_record=latest_rec,
                forecast_7days=[],
                nearby_records=near_res.get("nearby_records_raw", []) if near_res and near_res.get("ok") else [],
                avg_30d_price=hist_res.get("avg_30d_price"),
                history_count=hist_res.get("history_count", 0),
                all_sources=hist_res.get("all_sources"),
                transport_cost_per_quintal=effective_transport,
                reference_date=reference_date,
            )
            decision_card["crop"] = hist_res["crop"]
            decision_card["mandi"] = hist_res["mandi"]
        elif fc_res is not None and not fc_res.get("ok"):
            decision_card = compute_farmer_decision(
                None, [], tool_error=fc_res.get("error", "Forecast tool failed."),
                transport_cost_per_quintal=effective_transport,
                reference_date=reference_date,
            )
        else:
            latest_rec = dict(hist_res["latest_record"])
            if anom_res and anom_res.get("ok"):
                latest_rec["is_anomaly"] = anom_res.get("is_anomaly", False)
                latest_rec["is_confirmed"] = anom_res.get("is_confirmed", False)
                latest_rec["pct_change_dod"] = anom_res.get("pct_change_dod", latest_rec.get("pct_change_dod", 0.0))

            forecast_list = fc_res.get("forecast_7days", []) if fc_res and fc_res.get("ok") else []
            nearby_raw = near_res.get("nearby_records_raw", []) if near_res and near_res.get("ok") else []

            decision_card = compute_farmer_decision(
                latest_record=latest_rec,
                forecast_7days=forecast_list,
                nearby_records=nearby_raw,
                avg_30d_price=hist_res.get("avg_30d_price"),
                history_count=hist_res.get("history_count", 0),
                all_sources=hist_res.get("all_sources"),
                transport_cost_per_quintal=effective_transport,
                reference_date=reference_date,
            )
            decision_card["crop"] = hist_res["crop"]
            decision_card["mandi"] = hist_res["mandi"]
            decision_card["forecast_7days"] = forecast_list

            chart_data = {
                "crop": hist_res["crop"],
                "mandi": hist_res["mandi"],
                "source": decision_card["source"],
                "source_label": decision_card["source_label"],
                "is_demo": decision_card["is_demo"],
                "history": hist_res.get("history", []),
                "forecast": forecast_list,
            }

    # Build final grounded text response
    reply = _format_grounded_reply(
        lang=lang,
        decision_card=decision_card,
        tool_outputs=tool_outputs,
        pending_alert=pending_alert,
        llm_narrative=llm_narrative,
    )

    return {
        "reply": reply,
        "language": lang,
        "mode": llm_mode,
        "needs_clarification": False,
        "missing_field": None,
        "decision_card": decision_card,
        "activity_log": activity_log,
        "chart_data": chart_data,
        "pending_alert": pending_alert,
    }


def _run_groq_tool_loop(
    message: str,
    lang: str,
    entities: Dict[str, Any],
    effective_transport: Optional[float],
    model: str,
    invoke_tool: Callable[[str, Dict[str, Any]], Dict[str, Any]],
) -> tuple[bool, Optional[str]]:
    """Runs Groq OpenAI-compatible tool-calling loop with strict anti-hallucination rules."""
    try:
        from groq import Groq
        client = Groq(api_key=GROQ_API_KEY)
        lang_rule = "Reply ONLY in Tamil (தமிழ்)." if lang == "ta" else "Reply ONLY in English."
        sys_prompt = (
            f"You are Uzhavan Agent, an agricultural market assistant for Tamil Nadu farmers. {lang_rule} "
            f"ALWAYS call tools to fetch prices, forecasts, anomalies, nearby mandis, weather, or subsidies. "
            f"NEVER invent or guess any price, date, distance, or percentage. "
            f"If data is Demo data (`is_demo: true`), explicitly state 'Demo data'. "
            f"For nearby mandis, state distance in km and clearly note that transport cost is NOT included unless entered. "
            f"Detected context: crop={entities.get('crop')}, mandi={entities.get('mandi')}, transport_cost={effective_transport}."
        )
        messages: List[Dict[str, Any]] = [
            {"role": "system", "content": sys_prompt},
            {"role": "user", "content": message},
        ]

        for _ in range(3):
            resp = client.chat.completions.create(
                model=model,
                messages=messages,
                tools=TOOL_SCHEMAS,
                tool_choice="auto",
                temperature=0.1,
                max_tokens=700,
            )
            msg = resp.choices[0].message
            if not getattr(msg, "tool_calls", None):
                return True, (msg.content or "").strip()

            messages.append({
                "role": "assistant",
                "content": msg.content or "",
                "tool_calls": [
                    {
                        "id": tc.id,
                        "type": "function",
                        "function": {"name": tc.function.name, "arguments": tc.function.arguments},
                    }
                    for tc in msg.tool_calls
                ],
            })
            for tc in msg.tool_calls:
                try:
                    args = json.loads(tc.function.arguments or "{}")
                except Exception:
                    args = {}
                result = invoke_tool(tc.function.name, args)
                # Keep payload compact for context window
                compact = _compact_result_for_log(result)
                messages.append({
                    "role": "tool",
                    "tool_call_id": tc.id,
                    "content": json.dumps(compact, ensure_ascii=False),
                })

        return True, None
    except Exception as e:
        logger.warning(f"Groq tool calling unavailable/failed ({e}); falling back to deterministic tool agent.")
        return False, None


CROP_TA_NAMES = {
    "Tomato": "தக்காளி", "Onion": "வெங்காயம்", "Rice": "நெல் / அரிசி", "Potato": "உருளைக்கிழங்கு",
    "Banana": "வாழைப்பழம்", "Green Chilli": "பச்சை மிளகாய்", "Brinjal": "கத்திரிக்காய்",
    "Carrot": "கேரட்", "Coconut": "தேங்காய்", "Ladies Finger": "வெண்டைக்காய்",
    "Garlic": "பூண்டு", "Ginger": "இஞ்சி", "Cabbage": "முட்டைக்கோஸ்", "Cauliflower": "காலிஃபிளவர்",
    "Drumstick": "முருங்கைக்காய்", "Beetroot": "பீட்ரூட்", "Coriander": "கொத்தமல்லி",
    "Mango": "மாம்பழம்", "Turmeric": "மஞ்சள்", "Cotton": "பருத்தி",
}

MANDI_TA_NAMES = {
    "Madurai": "மதுரை", "Koyambedu": "கோயம்பேடு", "Chennai": "சென்னை",
    "Coimbatore": "கோயம்புத்தூர்", "Tiruchirappalli": "திருச்சிராப்பள்ளி",
    "Salem": "சேலம்", "Erode": "ஈரோடு", "Dindigul": "திண்டுக்கல்",
    "Tirunelveli": "திருநெல்வேலி", "Vellore": "வேலூர்", "Thanjavur": "தஞ்சாவூர்",
    "Pollachi": "பொள்ளாச்சி", "Oddanchatram": "ஒட்டன்சத்திரம்", "Hosur": "ஓசூர்",
    "Namakkal": "நாமக்கல்", "Karur": "கரூர்", "Tiruppur": "திருப்பூர்",
    "Cuddalore": "கடலூர்", "Villupuram": "விழுப்புரம்", "Theni": "தேனி",
    "Virudhunagar": "விருதுநகர்", "Thoothukudi": "தூத்துக்குடி",
    "Nagercoil": "நாகர்கோவில்", "Krishnagiri": "கிருஷ்ணகிரி",
    "Dharmapuri": "தர்மபுரி", "Tiruvannamalai": "திருவண்ணாமலை",
    "Nagapattinam": "நாகப்பட்டினம்", "Melur": "மேலூர்",
    "Kulithalai": "குளித்தலை", "Pattukkottai": "பட்டுக்கோட்டை", "Vedaranyam": "வேதாரண்யம்",
    "Aranthangi": "அறந்தாங்கி", "Alandur": "ஆலந்தூர்", "Pudukkottai": "புதுக்கோட்டை",
    "Tenkasi": "தென்காசி", "Tirupathur": "திருப்பத்தூர்", "Ranipet": "ராணிப்பேட்டை",
    "Ariyalur": "அரியலூர்", "Mayiladuthurai": "மயிலாடுதுறை", "Perambalur": "பெரம்பலூர்",
    "Kallakurichi": "கள்ளக்குறிச்சி", "Tiruvarur": "திருவாரூர்",
}


def _format_grounded_reply(
    lang: str,
    decision_card: Optional[Dict[str, Any]],
    tool_outputs: Dict[str, Any],
    pending_alert: Optional[Dict[str, Any]],
    llm_narrative: Optional[str],
) -> str:
    parts: List[str] = []

    if decision_card:
        d = decision_card["decision"]
        crop = decision_card.get("crop", "")
        mandi = decision_card.get("mandi", "")
        crop_ta = CROP_TA_NAMES.get(crop, crop)
        mandi_ta = MANDI_TA_NAMES.get(mandi, mandi)
        price = decision_card.get("modal_price")
        data_date = decision_card.get("data_date") or ("கிடைக்கவில்லை" if lang == "ta" else "N/A")
        is_demo = decision_card.get("is_demo", False)

        if lang == "ta":
            verdict_ta = {"SELL": "இன்றே விற்கவும்", "WAIT": "காத்திருக்கவும்", "NOT ENOUGH DATA": "போதுமான தரவு இல்லை"}.get(d, d)
            header = f"முடிவு: {verdict_ta}"
            if crop and mandi and price is not None:
                header += f"\nசந்தை: {mandi_ta} | பயிர்: {crop_ta} | விலை: ₹{int(price)}/குவிண்டால்"
            reasons_ta_clean = []
            for r in decision_card.get("reasons_ta", []):
                r_txt = r
                if crop and crop in r_txt:
                    r_txt = r_txt.replace(crop, crop_ta)
                if mandi and mandi in r_txt:
                    r_txt = r_txt.replace(mandi, mandi_ta)
                reasons_ta_clean.append(f"• {r_txt}")
            reasons = "\n".join(reasons_ta_clean)
            demo_tag_ta = " (மாதிரி தரவு)" if is_demo else ""
            source_line = f"தரவு தேதி: {data_date} | ஆதாரம்: {decision_card.get('source_label_ta')}{demo_tag_ta}"
            conf_line = f"நம்பகத்தன்மை: {decision_card.get('confidence_note_ta')}"
            parts.extend([header, reasons, source_line, conf_line])
            best = decision_card.get("best_higher_price_mandi")
            if best:
                b_mkt_ta = MANDI_TA_NAMES.get(best["market"], best["market"])
                parts.append(
                    f"அருகிலுள்ள அதிக விலை சந்தை: {b_mkt_ta} ({best['distance_km']} கி.மீ தூரம்) — ₹{int(best['modal_price'])}/குவிண்டால். ({decision_card['transport_note_ta']})"
                )
        else:
            header = f"Decision: {d}"
            if crop and mandi and price is not None:
                header += f"\nMandi: {mandi} | Crop: {crop} | Modal Price: ₹{int(price)}/quintal"
            reasons = "\n".join(f"• {r}" for r in decision_card.get("reasons_en", []))
            source_line = f"Data Date: {data_date} | Source: {decision_card.get('source_label')}{' [Demo data]' if is_demo else ''}"
            conf_line = f"Confidence: {decision_card.get('confidence_note_en')}"
            parts.extend([header, reasons, source_line, conf_line])
            best = decision_card.get("best_higher_price_mandi")
            if best:
                parts.append(
                    f"Nearby higher-price mandi: {best['market']} ({best['distance_km']} km away) — ₹{int(best['modal_price'])}/quintal. ({decision_card['transport_note_en']})"
                )

    wx = tool_outputs.get("get_weather")
    if wx:
        if wx.get("ok"):
            t = wx["today"]
            if lang == "ta":
                c_ta = MANDI_TA_NAMES.get(wx["city"], wx["city"])
                parts.append(f"{c_ta} வானிலை: {t['temp']}°C ({t.get('desc_ta', t['desc'])}), ஈரப்பதம் {t['humidity']}%, காற்று {t['wind']} கி.மீ/மணி.")
            else:
                parts.append(f"Weather in {wx['city']}: {t['temp']}°C ({t['desc']}), Humidity {t['humidity']}%, Wind {t['wind']} km/h.")
        else:
            parts.append(f"வானிலை பிழை: {wx.get('error')}" if lang == "ta" else f"Weather error: {wx.get('error')}")

    sub = tool_outputs.get("get_subsidies")
    if sub and sub.get("ok"):
        top_subs = sub.get("subsidies", [])[:3]
        if top_subs:
            if lang == "ta":
                lines = [f"• {s['tamil_name']} ({s['amount']}): {s['desc']}" for s in top_subs]
                parts.append("தொடர்புடைய அரசு திட்டங்கள்:\n" + "\n".join(lines))
            else:
                lines = [f"• {s['name']} ({s.get('amount_en', s['amount'])}): {s.get('desc_en', s['desc'])}" for s in top_subs]
                parts.append("Relevant Government Schemes:\n" + "\n".join(lines))

    if pending_alert:
        if lang == "ta":
            c_ta = CROP_TA_NAMES.get(pending_alert["crop"], pending_alert["crop"])
            m_ta = MANDI_TA_NAMES.get(pending_alert["mandi"], pending_alert["mandi"])
            parts.append(
                f"எச்சரிக்கை உறுதிப்படுத்தல் தேவை: {m_ta} சந்தையில் {c_ta} ({pending_alert['condition']}). சேமிக்க உறுதிசெய் பொத்தானை அழுத்தவும்."
            )
        else:
            parts.append(
                f"Alert Confirmation Required: {pending_alert['crop']} at {pending_alert['mandi']} ({pending_alert['condition']}). Click Confirm to save."
            )

    if llm_narrative and decision_card is None:
        parts.insert(0, llm_narrative)

    if not parts:
        return (
            "வணக்கம்! எந்த பயிர் மற்றும் எந்த தமிழ்நாடு சந்தை பற்றி தெரிந்து கொள்ள விரும்புகிறீர்கள்?"
            if lang == "ta"
            else "Hello! Ask me about any crop and Tamil Nadu mandi (e.g., 'Should I sell Tomato in Madurai today?')."
        )

    return "\n\n".join(p for p in parts if p)


def _summarize_tool_result(name: str, res: Dict[str, Any]) -> str:
    if not res.get("ok", True):
        return f"Error: {res.get('error', 'Failed')}"
    if name == "get_price_history":
        tag = "Demo data" if res.get("is_demo") else "Live"
        return f"₹{int(res['latest_price'])}/qtl on {res['latest_date']} ({tag}, {res['history_count']} pts)"
    if name == "get_forecast":
        return f"7d -> ₹{int(res['day7_projected_price'])}/qtl ({res['slope_7d_pct']:+.1f}%)"
    if name == "check_anomaly":
        return f"Anomaly={res['is_anomaly']} (score={res['anomaly_score']}, DoD={res['pct_change_dod']:+.1f}%)"
    if name == "compare_nearby_mandis":
        count = len(res.get("nearby_mandis", []))
        return f"Compared {count} nearby mandis (transport included={res['transport_cost_included']})"
    if name == "get_weather":
        return f"{res['city']}: {res['today']['temp']}°C, {res['today']['desc']}"
    if name == "get_subsidies":
        return f"Found {len(res.get('subsidies', []))} schemes"
    if name == "create_alert":
        return res.get("status", "pending")
    return "OK"


def _compact_result_for_log(res: Dict[str, Any]) -> Dict[str, Any]:
    out = dict(res)
    if "history" in out and isinstance(out["history"], list):
        out["history"] = out["history"][-5:]
    if "nearby_records_raw" in out:
        del out["nearby_records_raw"]
    return out
