"""
Forecasting Module: models/forecast.py
Generates 7-day forward-looking price projections using an AR(1) + weekly seasonality model.
"""

import math
from typing import List, Dict, Any
from datetime import timedelta
import pandas as pd
import numpy as np


def generate_7day_forecast(df_series: pd.DataFrame, days_ahead: int = 7) -> List[Dict[str, Any]]:
    if df_series.empty or len(df_series) < 3:
        return []

    df = df_series.sort_values("date").reset_index(drop=True)
    prices = df["modal_price"].values
    last_price = float(prices[-1])
    last_date = pd.to_datetime(df["date"].iloc[-1])

    if len(prices) >= 7:
        recent_window = prices[-7:]
        momentum = float(np.mean(np.diff(recent_window)))
        volatility = float(np.std(recent_window))
    else:
        momentum = float(prices[-1] - prices[0]) / max(len(prices) - 1, 1)
        volatility = float(np.std(prices)) if len(prices) > 1 else last_price * 0.05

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
