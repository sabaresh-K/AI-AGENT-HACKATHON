"""
Decomposition Module: models/decompose.py
Performs STL time-series decomposition on commodity modal prices with fast contiguous-array path.
"""

import logging
import numpy as np
import pandas as pd

try:
    from statsmodels.tsa.seasonal import STL
    HAS_STATSMODELS = True
except ImportError:
    HAS_STATSMODELS = False

from config.config import STL_PERIOD_DAYS, MIN_HISTORY_POINTS

logger = logging.getLogger(__name__)


def decompose_series(
    df_series: pd.DataFrame,
    period: int = STL_PERIOD_DAYS,
    min_points: int = MIN_HISTORY_POINTS,
) -> pd.DataFrame:
    df_out = df_series.sort_values("date").reset_index(drop=True)
    n_obs = len(df_out)
    prices = df_out["modal_price"].to_numpy(dtype=float)

    if n_obs < min_points or not HAS_STATSMODELS:
        window = min(7, max(3, n_obs))
        trend = pd.Series(prices).rolling(window=window, min_periods=1).mean().to_numpy()
        df_out["trend"] = trend
        df_out["seasonal"] = 0.0
        df_out["residual"] = prices - trend
        return df_out

    try:
        dt_idx = pd.to_datetime(df_out["date"])
        span_days = int((dt_idx.iloc[-1] - dt_idx.iloc[0]).days) + 1
        stl_period = min(period, max(3, n_obs // 2))

        if span_days == n_obs:
            # Fast contiguous daily path: run STL directly on numpy array without reindex/merge overhead
            res = STL(prices, period=stl_period, robust=False).fit()
            df_out["trend"] = res.trend
            df_out["seasonal"] = res.seasonal
            df_out["residual"] = res.resid
        else:
            full_idx = pd.date_range(start=dt_idx.iloc[0], end=dt_idx.iloc[-1], freq="D")
            ts_series = pd.Series(prices, index=dt_idx).reindex(full_idx).interpolate(method="linear").bfill().ffill()
            adj_period = min(period, max(3, len(ts_series) // 2))
            res = STL(ts_series.to_numpy(), period=adj_period, robust=False).fit()
            ts_df = pd.DataFrame({"trend": res.trend, "seasonal": res.seasonal, "residual": res.resid}, index=full_idx)
            aligned = ts_df.loc[dt_idx]
            df_out["trend"] = aligned["trend"].to_numpy()
            df_out["seasonal"] = aligned["seasonal"].to_numpy()
            df_out["residual"] = aligned["residual"].to_numpy()
    except Exception as e:
        logger.warning(f"STL decomposition failed: {e}. Using rolling fallback.")
        trend = pd.Series(prices).rolling(window=7, min_periods=1).mean().to_numpy()
        df_out["trend"] = trend
        df_out["seasonal"] = 0.0
        df_out["residual"] = prices - trend

    return df_out


def run_decomposition_pipeline(df: pd.DataFrame) -> pd.DataFrame:
    if df.empty:
        return df
    df_sorted = df.sort_values(["market", "commodity", "date"]).reset_index(drop=True)
    decomposed_groups = [decompose_series(group) for _, group in df_sorted.groupby(["market", "commodity"], sort=False)]
    if decomposed_groups:
        return pd.concat(decomposed_groups, ignore_index=True)
    return df_sorted
