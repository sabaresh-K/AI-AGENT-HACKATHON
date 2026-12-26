"""
Decision Engine Module: models/decision.py
Deterministic farmer-centric decision classifier computed strictly in code.
Produces SELL, WAIT, or NOT ENOUGH DATA with provenance, staleness checks,
confidence notes, and distance-aware nearby mandi comparison (transport cost excluded unless entered).
"""

from datetime import datetime
from typing import Dict, Any, List, Optional, Tuple

from config.config import (
    STALE_DATA_DAYS,
    SOURCE_AGMARKNET,
    SOURCE_LIVE_SCRAPED,
    SOURCE_DEMO,
)
from models.cross_market import haversine_distance


def check_data_staleness(
    latest_date_str: Optional[str],
    reference_date: Optional[datetime] = None,
    max_age_days: int = STALE_DATA_DAYS,
) -> Tuple[bool, Optional[int]]:
    """Checks whether the latest data date is older than max_age_days."""
    if not latest_date_str:
        return True, None
    try:
        latest_dt = datetime.strptime(str(latest_date_str)[:10], "%Y-%m-%d").date()
        ref_dt = (reference_date or datetime.now()).date()
        age_days = (ref_dt - latest_dt).days
        return age_days > max_age_days, age_days
    except Exception:
        return True, None


def summarize_provenance(
    latest_source: str,
    all_sources: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """Builds transparent provenance flags so Demo data is never disguised as real."""
    sources_set = set(all_sources or ([latest_source] if latest_source else [SOURCE_DEMO]))
    has_demo = SOURCE_DEMO in sources_set or latest_source == SOURCE_DEMO

    if latest_source == SOURCE_AGMARKNET and not has_demo:
        return {
            "source": SOURCE_AGMARKNET,
            "is_demo": False,
            "source_label": "Live Agmarknet",
            "source_label_ta": "நேரடி Agmarknet தரவு",
        }
    if latest_source == SOURCE_LIVE_SCRAPED:
        return {
            "source": SOURCE_LIVE_SCRAPED if not has_demo else "live_today_plus_demo_history",
            "is_demo": has_demo,
            "source_label": "Today live wholesale + Demo data history" if has_demo else "Live scraped today",
            "source_label_ta": "இன்றைய நேரடி விலை + மாதிரி தரவு (Demo data)" if has_demo else "இன்றைய நேரடி விலை",
        }
    return {
        "source": SOURCE_DEMO,
        "is_demo": True,
        "source_label": "Demo data (simulated)",
        "source_label_ta": "மாதிரி தரவு (Demo data)",
    }


def compute_farmer_decision(
    latest_record: Optional[Dict[str, Any]],
    forecast_7days: List[Dict[str, Any]],
    nearby_records: Optional[List[Dict[str, Any]]] = None,
    avg_30d_price: Optional[float] = None,
    history_count: int = 0,
    all_sources: Optional[List[str]] = None,
    transport_cost_per_quintal: Optional[float] = None,
    reference_date: Optional[datetime] = None,
    tool_error: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Computes deterministic farmer decision: SELL, WAIT, or NOT ENOUGH DATA.
    All numeric reasoning comes strictly from observed tool inputs.
    """
    if tool_error or not latest_record:
        reason_en = tool_error or "No market price data was found for this crop and mandi."
        reason_ta = (
            f"தரவு கிடைக்கவில்லை: {tool_error}"
            if tool_error
            else "இந்த பயிர் மற்றும் சந்தைக்கான விலை தரவு கிடைக்கவில்லை."
        )
        return {
            "decision": "NOT ENOUGH DATA",
            "decision_code": "NOT_ENOUGH_DATA",
            "color": "gray",
            "traffic_icon": "⚪",
            "badge_en": "NOT ENOUGH DATA",
            "badge_ta": "போதுமான தரவு இல்லை",
            "reasons_en": [reason_en],
            "reasons_ta": [reason_ta],
            "explanation_en": reason_en,
            "explanation_ta": reason_ta,
            "speech_en": reason_en,
            "speech_ta": reason_ta,
            "modal_price": None,
            "pct_change_dod": None,
            "data_date": None,
            "is_stale": True,
            "age_days": None,
            "source": "unavailable",
            "source_label": "Unavailable",
            "source_label_ta": "தரவு இல்லை",
            "is_demo": False,
            "confidence_note_en": "Low confidence: required market data could not be retrieved.",
            "confidence_note_ta": "குறைந்த நம்பகத்தன்மை: தேவையான சந்தை தரவு கிடைக்கவில்லை.",
            "nearby_options": [],
            "higher_price_mandis": [],
            "best_higher_price_mandi": None,
            "has_higher_price_nearby": False,
            "transport_cost_included": transport_cost_per_quintal is not None,
            "transport_note_en": "Transport cost is not included unless entered by the user.",
            "transport_note_ta": "போக்குவரத்து செலவு சேர்க்கப்படவில்லை (பயனர் உள்ளிடாதவரை).",
        }

    commodity = latest_record.get("commodity", "Crop")
    market = latest_record.get("market", "Mandi")
    district = str(latest_record.get("district", "")).strip()
    latest_date = latest_record.get("date")
    price = float(latest_record.get("modal_price", 0.0))
    pct_change = float(latest_record.get("pct_change_dod", 0.0) or 0.0)
    is_confirmed = bool(latest_record.get("is_confirmed", False))
    latest_source = str(latest_record.get("source", SOURCE_DEMO))

    prov = summarize_provenance(latest_source, all_sources)
    is_stale, age_days = check_data_staleness(latest_date, reference_date=reference_date)

    # Forecast metrics
    forecast_3d_price = forecast_7days[2]["projected_price"] if len(forecast_7days) >= 3 else None
    forecast_7d_price = forecast_7days[-1]["projected_price"] if forecast_7days else None
    forecast_slope_3d = ((forecast_3d_price - price) / price * 100.0) if (forecast_3d_price and price > 0) else 0.0
    forecast_slope_7d = ((forecast_7d_price - price) / price * 100.0) if (forecast_7d_price and price > 0) else 0.0

    # Nearby mandi comparison (strictly showing distance; transport excluded unless entered)
    nearby_options: List[Dict[str, Any]] = []
    if nearby_records:
        t_lat = float(latest_record.get("market_lat", 0.0) or 0.0)
        t_lng = float(latest_record.get("market_lng", 0.0) or 0.0)

        for n in nearby_records:
            n_market = str(n.get("market", ""))
            if not n_market or n_market.lower() == market.lower():
                continue
            n_lat = float(n.get("market_lat", 0.0) or 0.0)
            n_lng = float(n.get("market_lng", 0.0) or 0.0)
            n_price = float(n.get("modal_price", 0.0) or 0.0)
            n_district = str(n.get("district", "")).strip()
            dist_km = round(haversine_distance(t_lat, t_lng, n_lat, n_lng), 1)
            is_same_district = bool(district and n_district and n_district.lower() == district.lower())

            if dist_km <= 200.0 or is_same_district:
                price_diff = round(n_price - price, 0)
                if transport_cost_per_quintal is not None:
                    t_cost = round(float(transport_cost_per_quintal), 0)
                    net_gain = round(price_diff - t_cost, 0)
                    transport_included = True
                else:
                    t_cost = None
                    net_gain = None
                    transport_included = False

                nearby_options.append({
                    "market": n_market,
                    "district": n_district,
                    "is_same_district": is_same_district,
                    "lat": n_lat,
                    "lng": n_lng,
                    "distance_km": dist_km,
                    "modal_price": round(n_price, 0),
                    "price_diff": price_diff,
                    "transport_cost_included": transport_included,
                    "transport_cost": t_cost,
                    "net_gain": net_gain,
                    "is_profitable": (net_gain > 50.0) if net_gain is not None else (price_diff > 0),
                })

        nearby_options.sort(
            key=lambda x: (x["net_gain"] if x["net_gain"] is not None else x["price_diff"]),
            reverse=True,
        )

    higher_price_mandis = [n for n in nearby_options if n["price_diff"] > 0]
    higher_price_mandis.sort(key=lambda x: (x["modal_price"], -x["distance_km"]), reverse=True)
    district_higher = [n for n in higher_price_mandis if n["is_same_district"]]
    best_higher_mandi = district_higher[0] if district_higher else (higher_price_mandis[0] if higher_price_mandis else None)

    transport_included_flag = transport_cost_per_quintal is not None
    transport_note_en = (
        f"User-entered transport cost of ₹{round(transport_cost_per_quintal)}/quintal is deducted in net gain."
        if transport_included_flag
        else "Transport cost is NOT included in nearby mandi comparisons (enter your transport cost/quintal to calculate net gain)."
    )
    transport_note_ta = (
        f"நீங்கள் உள்ளிட்ட போக்குவரத்து செலவு ₹{round(transport_cost_per_quintal)}/குவிண்டால் கழிக்கப்பட்டுள்ளது."
        if transport_included_flag
        else "அருகிலுள்ள சந்தை விலையில் போக்குவரத்து செலவு சேர்க்கப்படவில்லை (தூரம் கி.மீ-ல் காட்டப்பட்டுள்ளது)."
    )

    # Check staleness -> NOT ENOUGH DATA
    if is_stale:
        reason_en = (
            f"Latest price data for {commodity} at {market} is from {latest_date} "
            f"({age_days} days old, older than the {STALE_DATA_DAYS}-day freshness limit)."
        )
        reason_ta = (
            f"{market} சந்தையில் {commodity} விலை தரவு {latest_date} தேதியது "
            f"({age_days} நாட்கள் பழமையானது; {STALE_DATA_DAYS} நாட்களுக்கு மேல் பழைய தரவு)."
        )
        return {
            "decision": "NOT ENOUGH DATA",
            "decision_code": "NOT_ENOUGH_DATA",
            "color": "gray",
            "traffic_icon": "⚪",
            "badge_en": "NOT ENOUGH DATA (STALE)",
            "badge_ta": "போதுமான புதிய தரவு இல்லை",
            "reasons_en": [reason_en],
            "reasons_ta": [reason_ta],
            "explanation_en": reason_en,
            "explanation_ta": reason_ta,
            "speech_en": reason_en,
            "speech_ta": reason_ta,
            "modal_price": round(price, 0),
            "pct_change_dod": round(pct_change, 1),
            "district": district,
            "data_date": latest_date,
            "is_stale": True,
            "age_days": age_days,
            **prov,
            "confidence_note_en": f"Low confidence: market data is {age_days} days stale ({prov['source_label']}).",
            "confidence_note_ta": f"குறைந்த நம்பகத்தன்மை: சந்தை தரவு {age_days} நாட்கள் பழமையானது ({prov['source_label_ta']}).",
            "nearby_options": nearby_options[:8],
            "higher_price_mandis": higher_price_mandis[:8],
            "best_higher_price_mandi": best_higher_mandi,
            "has_higher_price_nearby": bool(best_higher_mandi),
            "transport_cost_included": transport_included_flag,
            "transport_note_en": transport_note_en,
            "transport_note_ta": transport_note_ta,
        }

    # Deterministic SELL vs WAIT logic
    reasons_en: List[str] = []
    reasons_ta: List[str] = []

    above_30d_pct = ((price - avg_30d_price) / avg_30d_price * 100.0) if (avg_30d_price and avg_30d_price > 0) else 0.0

    is_positive_spike = (is_confirmed and pct_change > 0) or pct_change >= 10.0
    is_negative_drop = (is_confirmed and pct_change < 0) or pct_change <= -10.0
    forecast_rising_strongly = forecast_slope_7d >= 2.5 or forecast_slope_3d >= 2.0
    forecast_falling = forecast_slope_3d <= -2.0 or forecast_slope_7d <= -2.5

    if is_positive_spike or (above_30d_pct >= 5.0 and forecast_slope_7d <= 0.5) or forecast_falling:
        decision = "SELL"
        decision_code = "SELL_NOW"
        color = "green"
        traffic_icon = "🟢"
        badge_en = "SELL NOW"
        badge_ta = "இன்றே விற்கவும் (SELL)"
        if is_positive_spike:
            reasons_en.append(f"Today's modal price ₹{int(round(price))}/qtl jumped {pct_change:+.1f}% vs previous day.")
            reasons_ta.append(f"இன்றைய விலை ₹{int(round(price))}/குவிண்டால், முந்தைய நாளை விட {pct_change:+.1f}% உயர்ந்துள்ளது.")
        if avg_30d_price:
            reasons_en.append(f"Current price is {above_30d_pct:+.1f}% vs the 30-day average (₹{int(round(avg_30d_price))}/qtl).")
            reasons_ta.append(f"30 நாள் சராசரியை (₹{int(round(avg_30d_price))}) விட {above_30d_pct:+.1f}% நிலையில் உள்ளது.")
        if forecast_7d_price:
            reasons_en.append(f"7-day projection is ₹{int(round(forecast_7d_price))}/qtl ({forecast_slope_7d:+.1f}%).")
            reasons_ta.append(f"7 நாள் முன்னறிவிப்பு ₹{int(round(forecast_7d_price))}/குவிண்டால் ({forecast_slope_7d:+.1f}%).")
    elif is_negative_drop or forecast_rising_strongly:
        decision = "WAIT"
        decision_code = "HOLD"
        color = "red"
        traffic_icon = "🔴"
        badge_en = "WAIT / CHECK NEARBY"
        badge_ta = "காத்திருக்கவும் (WAIT)"
        if is_negative_drop:
            reasons_en.append(f"Today's price ₹{int(round(price))}/qtl dropped {pct_change:.1f}% vs previous day.")
            reasons_ta.append(f"இன்றைய விலை ₹{int(round(price))}/குவிண்டால் ({pct_change:.1f}% சரிவு).")
        if forecast_7d_price:
            reasons_en.append(f"7-day model projects recovery/rise toward ₹{int(round(forecast_7d_price))}/qtl ({forecast_slope_7d:+.1f}%).")
            reasons_ta.append(f"7 நாள் கணிப்பு ₹{int(round(forecast_7d_price))}/குவிண்டால் வரை உயர வாய்ப்புள்ளது ({forecast_slope_7d:+.1f}%).")
        if best_higher_mandi:
            reasons_en.append(
                f"Nearby {best_higher_mandi['market']} ({best_higher_mandi['distance_km']} km away) quotes ₹{int(best_higher_mandi['modal_price'])}/qtl (+₹{int(best_higher_mandi['price_diff'])}, transport cost not included)."
            )
            reasons_ta.append(
                f"அருகிலுள்ள {best_higher_mandi['market']} ({best_higher_mandi['distance_km']} கி.மீ) சந்தையில் ₹{int(best_higher_mandi['modal_price'])}/குவிண்டால் (போக்குவரத்து செலவு சேர்க்கப்படவில்லை)."
            )
    else:
        decision = "SELL"
        decision_code = "SELL_STEADY"
        color = "yellow"
        traffic_icon = "🟡"
        badge_en = "SELL (STEADY MARKET)"
        badge_ta = "விற்கலாம் (நிலையான விலை)"
        reasons_en.append(f"Price is steady at ₹{int(round(price))}/qtl ({pct_change:+.1f}% day-over-day).")
        reasons_ta.append(f"சந்தை விலை ₹{int(round(price))}/குவிண்டால் என நிலையாக உள்ளது ({pct_change:+.1f}%).")
        if avg_30d_price:
            reasons_en.append(f"30-day average is ₹{int(round(avg_30d_price))}/qtl ({above_30d_pct:+.1f}% difference).")
            reasons_ta.append(f"30 நாள் சராசரி ₹{int(round(avg_30d_price))}/குவிண்டால் ({above_30d_pct:+.1f}%).")
        if forecast_7d_price:
            reasons_en.append(f"7-day projection is ₹{int(round(forecast_7d_price))}/qtl ({forecast_slope_7d:+.1f}%).")
            reasons_ta.append(f"7 நாள் கணிப்பு ₹{int(round(forecast_7d_price))}/குவிண்டால் ({forecast_slope_7d:+.1f}%).")

    if prov["is_demo"]:
        confidence_en = (
            f"Moderate-Low confidence (Demo data): {history_count} price points analyzed, "
            f"source is '{prov['source_label']}'."
        )
        confidence_ta = (
            f"நடுத்தர/குறைந்த நம்பகத்தன்மை (மாதிரி தரவு / Demo data): {history_count} நாட்கள் பகுப்பாய்வு."
        )
    elif history_count >= 14:
        confidence_en = f"High confidence: {history_count} live historical points from {prov['source_label']}."
        confidence_ta = f"அதிக நம்பகத்தன்மை: {history_count} நேரடி தரவுப் புள்ளிகள் ({prov['source_label_ta']})."
    else:
        confidence_en = f"Moderate confidence: {history_count} data points from {prov['source_label']}."
        confidence_ta = f"நடுத்தர நம்பகத்தன்மை: {history_count} தரவுப் புள்ளிகள்."

    return {
        "decision": decision,
        "decision_code": decision_code,
        "color": color,
        "traffic_icon": traffic_icon,
        "badge_en": badge_en,
        "badge_ta": badge_ta,
        "reasons_en": reasons_en,
        "reasons_ta": reasons_ta,
        "explanation_en": " ".join(reasons_en),
        "explanation_ta": " ".join(reasons_ta),
        "speech_en": f"{decision}: " + " ".join(reasons_en),
        "speech_ta": f"{badge_ta}: " + " ".join(reasons_ta),
        "modal_price": round(price, 0),
        "pct_change_dod": round(pct_change, 1),
        "avg_30d_price": round(avg_30d_price, 0) if avg_30d_price else None,
        "forecast_7d_price": round(forecast_7d_price, 0) if forecast_7d_price else None,
        "forecast_slope_7d_pct": round(forecast_slope_7d, 1),
        "district": district,
        "data_date": latest_date,
        "is_stale": False,
        "age_days": age_days,
        **prov,
        "confidence_note_en": confidence_en,
        "confidence_note_ta": confidence_ta,
        "nearby_options": nearby_options[:8],
        "higher_price_mandis": higher_price_mandis[:8],
        "best_higher_price_mandi": best_higher_mandi,
        "has_higher_price_nearby": bool(best_higher_mandi),
        "transport_cost_included": transport_included_flag,
        "transport_note_en": transport_note_en,
        "transport_note_ta": transport_note_ta,
    }
