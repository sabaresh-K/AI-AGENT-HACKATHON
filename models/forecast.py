"""
Forecasting Module: models/forecast.py
Generates 7-day forward-looking price projections using an AR(1) + weekly seasonality model.
Implemented in pure Python so serverless deployments require no heavy array dependencies.
"""

import math
from datetime import datetime, timedelta
from typing import List, Dict, Any, Union


def generate_7day_forecast(df_series: Union[List[Dict[str, Any]], Any], days_ahead: int = 7) -> List[Dict[str, Any]]:
    if hasattr(df_series, "to_dict"):
        rows = df_series.to_dict(orient="records")
    else:
        rows = list(df_series or [])

    if len(rows) < 3:
        return []

    rows.sort(key=lambda r: str(r["date"]))
    prices = [float(r["modal_price"]) for r in rows]
    last_price = prices[-1]
    last_date = datetime.strptime(str(rows[-1]["date"])[:10], "%Y-%m-%d")

    if len(prices) >= 7:
        recent_window = prices[-7:]
        diffs = [recent_window[i] - recent_window[i - 1] for i in range(1, len(recent_window))]
        momentum = sum(diffs) / len(diffs)
        mean_w = sum(recent_window) / len(recent_window)
        volatility = math.sqrt(sum((p - mean_w) ** 2 for p in recent_window) / len(recent_window))
    else:
        momentum = (prices[-1] - prices[0]) / max(len(prices) - 1, 1)
        mean_w = sum(prices) / len(prices)
        volatility = math.sqrt(sum((p - mean_w) ** 2 for p in prices) / len(prices)) if len(prices) > 1 else last_price * 0.05

    max_drift = last_price * 0.03
    momentum = max(-max_drift, min(momentum, max_drift))

    forecast_results = []
    curr_price = last_price

    for day in range(1, days_ahead + 1):
        target_date = last_date + timedelta(days=day)
        day_of_week = target_date.weekday()
        weekly_seasonal_factor = math.sin(day_of_week / 7.0 * 2 * math.pi) * (volatility * 0.4)
        decay = 0.90 ** day
        curr_price = max(curr_price + (momentum * decay) + weekly_seasonal_factor, last_price * 0.4)

        lower_bound = curr_price - (1.2 * volatility * math.sqrt(day / 3.0))
        upper_bound = curr_price + (1.2 * volatility * math.sqrt(day / 3.0))
        pct_change = ((curr_price - last_price) / last_price) * 100.0 if last_price > 0 else 0.0

        if pct_change >= 2.0:
            trend_dir, arrow, label_ta, label_en = "rising", "↗️", "அதிகரிக்கும்", "Rising"
        elif pct_change <= -2.0:
            trend_dir, arrow, label_ta, label_en = "falling", "↘️", "குறையும்", "Falling"
        else:
            trend_dir, arrow, label_ta, label_en = "steady", "➡️", "நிலையானது", "Steady"

        forecast_results.append({
            "day_number": day,
            "date": target_date.strftime("%Y-%m-%d"),
            "day_name_en": target_date.strftime("%a"),
            "day_name_ta": ["திங்கள்", "செவ்வாய்", "புதன்", "வியாழன்", "வெள்ளி", "சனி", "ஞாயிறு"][day_of_week],
            "projected_price": round(curr_price, 0),
            "forecast_modal_price": round(curr_price, 0),
            "lower_bound": round(max(lower_bound, 0), 0),
            "upper_bound": round(upper_bound, 0),
            "direction": trend_dir,
            "arrow": arrow,
            "pct_change": round(pct_change, 1),
            "label_ta": label_ta,
            "label_en": label_en,
        })

    return forecast_results
