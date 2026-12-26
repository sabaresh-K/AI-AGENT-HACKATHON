"""
Cross-Mandi Comparator Module: models/cross_market.py
Spatial sanity checker using Haversine distance.
"""

import math
import pandas as pd
import numpy as np

from config.config import (
    CROSS_MARKET_NEIGHBOR_COUNT,
    MAX_NEIGHBOR_DISTANCE_KM,
    CROSS_MARKET_DIVERGENCE_THRESHOLD,
)


def haversine_distance(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    R = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    delta_phi = math.radians(lat2 - lat1)
    delta_lambda = math.radians(lon2 - lon1)
    a = (
        math.sin(delta_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(delta_lambda / 2.0) ** 2
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    return R * c


def evaluate_cross_market_anomalies(df: pd.DataFrame) -> pd.DataFrame:
    df_out = df.copy()
    if df_out.empty:
        df_out["nearby_markets"] = ""
        df_out["nearby_median_change"] = 0.0
        df_out["nearby_median_price"] = 0.0
        df_out["divergence_pct"] = 0.0
        df_out["is_confirmed"] = False
        return df_out

    market_coords = (
        df_out[["market", "market_lat", "market_lng"]]
        .dropna()
        .drop_duplicates(subset=["market"])
        .set_index("market")
    )
    markets_list = list(market_coords.index)
    dist_cache = {}
    for i in range(len(markets_list)):
        m1 = markets_list[i]
        lat1, lng1 = market_coords.loc[m1, "market_lat"], market_coords.loc[m1, "market_lng"]
        for j in range(i + 1, len(markets_list)):
            m2 = markets_list[j]
            lat2, lng2 = market_coords.loc[m2, "market_lat"], market_coords.loc[m2, "market_lng"]
            d = haversine_distance(lat1, lng1, lat2, lng2)
            dist_cache[(m1, m2)] = d
            dist_cache[(m2, m1)] = d

    res_nearby_markets = {}
    res_nearby_median_change = {}
    res_nearby_median_price = {}
    res_divergence_pct = {}
    res_is_confirmed = {}

    latest_dates = set(sorted(df_out["date"].unique())[-3:])

    for (date_val, _), group in df_out.groupby(["date", "commodity"]):
        # Skip expensive neighbor search for old dates without any anomalies
        if date_val not in latest_dates and not bool(group["is_anomaly"].any()):
            for idx in group.index:
                res_is_confirmed[idx] = False
            continue

        if len(group) < 2:
            for idx in group.index:
                res_is_confirmed[idx] = bool(group.loc[idx, "is_anomaly"] and group.loc[idx, "anomaly_score"] >= 0.75)
            continue

        records = group.to_dict(orient="records")
        idx_list = group.index.tolist()

        for i, target in enumerate(records):
            target_idx = idx_list[i]
            target_market = target["market"]
            t_pct_change = target.get("pct_change_dod", 0.0) or 0.0
            t_price = target["modal_price"]
            is_anom = bool(target.get("is_anomaly", False))
            anom_score = float(target.get("anomaly_score", 0.0))

            neighbors = []
            for j, neighbor in enumerate(records):
                if i == j or neighbor["market"] == target_market:
                    continue
                n_market = neighbor["market"]
                dist = dist_cache.get((target_market, n_market))
                if dist is None:
                    dist = haversine_distance(
                        target["market_lat"], target["market_lng"],
                        neighbor["market_lat"], neighbor["market_lng"]
                    )
                    dist_cache[(target_market, n_market)] = dist
                if dist <= MAX_NEIGHBOR_DISTANCE_KM:
                    neighbors.append((
                        dist, n_market, neighbor["modal_price"], neighbor.get("pct_change_dod", 0.0) or 0.0
                    ))

            if not neighbors:
                res_is_confirmed[target_idx] = bool(is_anom and anom_score >= 0.75)
                continue

            neighbors.sort(key=lambda x: x[0])
            nearest = neighbors[:CROSS_MARKET_NEIGHBOR_COUNT]
            med_change = float(np.median([n[3] for n in nearest]))
            med_price = float(np.median([n[2] for n in nearest]))
            change_divergence = abs(t_pct_change - med_change)
            price_divergence = abs(t_price - med_price) / (med_price + 1e-6) * 100.0
            divergence_pct = max(change_divergence, price_divergence)

            res_nearby_markets[target_idx] = ", ".join([n[1] for n in nearest])
            res_nearby_median_change[target_idx] = round(med_change, 2)
            res_nearby_median_price[target_idx] = round(med_price, 2)
            res_divergence_pct[target_idx] = round(divergence_pct, 2)
            res_is_confirmed[target_idx] = bool(is_anom and divergence_pct >= CROSS_MARKET_DIVERGENCE_THRESHOLD)

    df_out["nearby_markets"] = [res_nearby_markets.get(i, "") for i in df_out.index]
    df_out["nearby_median_change"] = [res_nearby_median_change.get(i, 0.0) for i in df_out.index]
    df_out["nearby_median_price"] = [res_nearby_median_price.get(i, 0.0) for i in df_out.index]
    df_out["divergence_pct"] = [res_divergence_pct.get(i, 0.0) for i in df_out.index]
    df_out["is_confirmed"] = [res_is_confirmed.get(i, False) for i in df_out.index]
    return df_out
