"""Anomaly detection — IsolationForest over daily dispense rates per (facility, medicine).

Returns anomalies with z-score + kind + ai_backend flag. Invariant #5: every
AI-derived output carries source/confidence metadata.
"""
from __future__ import annotations

import logging
from datetime import date, datetime, timedelta, timezone
from typing import TYPE_CHECKING

import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest

if TYPE_CHECKING:  # pragma: no cover
    from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)


def _daily_dispense_series(
    db: "Session", facility_id: int, medicine_id: int, lookback_days: int = 90
) -> dict[date, int]:
    from backend.app.models import StockLedgerEntry
    from sqlalchemy import select

    since = datetime.now(timezone.utc) - timedelta(days=lookback_days)
    rows = db.execute(
        select(StockLedgerEntry.occurred_at, StockLedgerEntry.delta)
        .where(
            StockLedgerEntry.facility_id == facility_id,
            StockLedgerEntry.medicine_id == medicine_id,
            StockLedgerEntry.delta < 0,
            StockLedgerEntry.occurred_at >= since,
        )
        .order_by(StockLedgerEntry.occurred_at.asc())
    ).all()

    daily = {}
    for dt, delta in rows:
        d = dt.date()
        daily[d] = daily.get(d, 0) + (-delta)

    # Fill full range
    if daily:
        start = min(daily.keys())
        end = max(daily.keys())
        full = {d: daily.get(d, 0) for d in (start + timedelta(n) for n in range((end - start).days + 1))}
        return full
    return {}


def detect_anomalies(
    db: "Session",
    facility_id: int,
    medicine_id: int,
    contamination: float = 0.02,
    lookback_days: int = 90,
) -> list[dict]:
    """Return list of anomaly dicts with date, value, z_score, kind, ai_backend."""
    series = _daily_dispense_series(db, facility_id, medicine_id, lookback_days)
    if len(series) < 14:  # need some history
        return []

    dates = sorted(series.keys())
    values = np.array([series[d] for d in dates], dtype=float)

    # IsolationForest on (value, rolling_mean_7, rolling_std_7) features
    window = 7
    if len(values) <= window:
        return []

    roll_mean = pd.Series(values).rolling(window, min_periods=1).mean().to_numpy()
    roll_std = pd.Series(values).rolling(window, min_periods=1).std().fillna(1.0).to_numpy()

    X = np.column_stack([values, roll_mean, roll_std])

    clf = IsolationForest(contamination=contamination, random_state=42)
    preds = clf.fit_predict(X)
    scores = -clf.score_samples(X)  # higher = more anomalous

    anomalies = []
    for i, (d, pred, score) in enumerate(zip(dates, preds, scores)):
        if pred == -1:
            # z-score relative to recent window
            z = (values[i] - roll_mean[i]) / max(roll_std[i], 1.0)
            kind = "DEMAND_SPIKE" if z > 0 else "STOCK_DROP"
            anomalies.append({
                "detected_at": d.isoformat(),
                "value": float(values[i]),
                "z_score": round(float(z), 3),
                "kind": kind,
                "ai_backend": "IsolationForest",
                "confidence": round(float(score), 3),
            })
    return anomalies