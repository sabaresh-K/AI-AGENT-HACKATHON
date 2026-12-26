"""
Anomaly Detection Module: models/anomaly.py
Combines Z-Score, Interquartile Range (IQR), and Isolation Forest ML models.
"""

import logging
import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest

from config.config import DEFAULT_ANOMALY_THRESHOLD, CROP_ANOMALY_THRESHOLDS

logger = logging.getLogger(__name__)


def compute_statistical_outliers(df: pd.DataFrame) -> pd.DataFrame:
    df_out = df.copy()
    df_out = df_out.sort_values(["market", "commodity", "date"]).reset_index(drop=True)
    df_out["prev_price"] = df_out.groupby(["market", "commodity"])["modal_price"].shift(1)
    df_out["pct_change_dod"] = (
        (df_out["modal_price"] - df_out["prev_price"]) / df_out["prev_price"] * 100.0
    ).fillna(0.0)

    mean_res = df_out.groupby(["market", "commodity"])["residual"].transform("mean")
    std_res = df_out.groupby(["market", "commodity"])["residual"].transform("std").fillna(0.0)
    df_out["z_score"] = np.where(std_res > 1e-6, (df_out["residual"] - mean_res) / std_res, 0.0)

    q1 = df_out.groupby(["market", "commodity"])["residual"].transform(lambda x: x.quantile(0.25))
    q3 = df_out.groupby(["market", "commodity"])["residual"].transform(lambda x: x.quantile(0.75))
    iqr = q3 - q1
    lower_bound = q1 - 1.5 * iqr
    upper_bound = q3 + 1.5 * iqr
    df_out["iqr_outlier"] = np.where(
        iqr > 1e-6, (df_out["residual"] < lower_bound) | (df_out["residual"] > upper_bound), False
    )
    df_out.drop(columns=["prev_price"], errors="ignore", inplace=True)
    return df_out


def fit_isolation_forest(df: pd.DataFrame) -> pd.DataFrame:
    df_out = df.copy()
    df_out["iforest_score"] = 0.0
    if df_out.empty:
        return df_out

    feature_cols = ["residual", "pct_change_dod", "arrivals_tonnes"]
    for commodity, group in df_out.groupby("commodity"):
        if len(group) < 5:
            continue
        X = group[feature_cols].fillna(0.0).values
        if np.std(X) < 1e-6:
            X = X + np.random.normal(0, 1e-5, X.shape)
        try:
            clf = IsolationForest(n_estimators=100, contamination=0.05, random_state=42)
            clf.fit(X)
            raw_scores = clf.decision_function(X)
            min_s, max_s = raw_scores.min(), raw_scores.max()
            if max_s - min_s > 1e-6:
                norm_scores = 1.0 - (raw_scores - min_s) / (max_s - min_s)
            else:
                norm_scores = np.zeros_like(raw_scores)
            df_out.loc[group.index, "iforest_score"] = norm_scores
        except Exception as e:
            logger.warning(f"Isolation Forest failed for {commodity}: {e}")
    return df_out


def detect_anomalies(df: pd.DataFrame) -> pd.DataFrame:
    if df.empty:
        return df
    df_stat = compute_statistical_outliers(df)
    df_ml = fit_isolation_forest(df_stat)
    df_ml["z_score_norm"] = np.minimum(np.abs(df_ml["z_score"]) / 3.0, 1.0)
    df_ml["iqr_score"] = df_ml["iqr_outlier"].astype(float)
    df_ml["anomaly_score"] = (
        0.40 * df_ml["z_score_norm"]
        + 0.35 * df_ml["iforest_score"]
        + 0.25 * df_ml["iqr_score"]
    )
    df_ml["is_anomaly"] = df_ml.apply(
        lambda row: bool(
            row["anomaly_score"] >= CROP_ANOMALY_THRESHOLDS.get(str(row["commodity"]).lower(), DEFAULT_ANOMALY_THRESHOLD)
        ),
        axis=1,
    )
    df_ml.drop(columns=["z_score_norm", "iqr_score"], errors="ignore", inplace=True)
    return df_ml
