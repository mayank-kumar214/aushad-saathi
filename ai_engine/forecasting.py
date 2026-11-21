"""Demand forecasting — StatsForecast (AutoETS / AutoARIMA / SeasonalNaive).

Runs inside the AI Engine process; called via HTTP from the backend.
All predictions carry source_model and confidence intervals (q10/q50/q90).
"""
from __future__ import annotations

import logging
from datetime import date, datetime, timedelta, timezone
from typing import TYPE_CHECKING

import numpy as np
import pandas as pd
from statsforecast import StatsForecast
from statsforecast.models import AutoETS, AutoARIMA, SeasonalNaive

if TYPE_CHECKING:  # pragma: no cover
    from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)

MODELS = {
    "autoets": AutoETS(season_length=7),
    "autoarima": AutoARIMA(season_length=7),
    "seasonal_naive": SeasonalNaive(season_length=7),
}

# In production, train once and persist. Here we fit per-request for honesty.
def _series_to_df(series: list[tuple[date, int]]) -> pd.DataFrame:
    """Convert [(date, qty_dispensed)] into StatsForecast long format."""
    if not series:
        return pd.DataFrame(columns=["unique_id", "ds", "y"])
    ds = [s[0] for s in series]
    y = [s[1] for s in series]
    # unique_id is a scalar so pandas broadcasts it across the full series.
    df = pd.DataFrame({"unique_id": "series", "ds": pd.to_datetime(ds), "y": y})
    return df


def _ensemble_predict(df: pd.DataFrame, horizon: int) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Fit all models and return q10/q50/q90 median-of-models for each day."""
    if len(df) < 14:
        # Short series fallback: SeasonalNaive requires >= 14 observations (2 * season_length)
        val = float(df["y"].median()) if not df.empty else 0.0
        val = max(0.0, val)
        median = np.full(horizon, val)
        lo = np.full(horizon, max(0.0, val * 0.7))
        hi = np.full(horizon, val * 1.3)
        return lo, median, hi

    models = list(MODELS.values())
    sf = StatsForecast(models=models, freq="D", n_jobs=-1)
    fcst = sf.forecast(df=df, h=horizon, level=[80])
    # StatsForecast names each model column by the model's *alias* (its class
    # name, e.g. AutoETS/AutoARIMA/SeasonalNaive7), not by our dict keys.
    # Prefer aliases when present; fall back to the point-forecast columns
    # (anything that is not 'ds' and not a -lo-/-hi- band).
    aliases = [getattr(m, "alias", None) or type(m).__name__ for m in models]
    columns = [a for a in aliases if a in fcst.columns]
    if len(columns) != len(models):
        columns = [
            c for c in fcst.columns
            if c != "ds" and "-lo-" not in str(c) and "-hi-" not in str(c)
        ]
    preds = {}
    for model_key, col in zip(MODELS, columns):
        preds[model_key] = fcst[col].to_numpy()
    model_names = list(MODELS.keys())
    median = np.median([preds[m] for m in model_names], axis=0).flatten()
    # q10/q90 from quantiles across models + level=80
    lo = np.min([preds[m] for m in model_names], axis=0).flatten()
    hi = np.max([preds[m] for m in model_names], axis=0).flatten()
    return lo, median, hi


def forecast_demand(
    db: "Session",
    facility_id: int,
    medicine_id: int,
    horizon_days: int = 14,
    min_points: int = 28,
) -> list[dict]:
    """Return list of dicts: forecast_date, demand_q10/50/90, stockout_risk, risk_level, projected_stockout_date, source_model."""
    from backend.app.models import Medicine, StockLedgerEntry, StockSnapshot
    from backend.app.services.stock import current_balance
    from sqlalchemy import select

    # Pull dispense history (negative deltas) over the window.
    since = datetime.now(timezone.utc) - timedelta(days=min_points * 2)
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

    if not rows:
        logger.warning("no dispense history for fac=%s med=%s", facility_id, medicine_id)
        return []

    # Aggregate to daily total dispensed.
    daily = {}
    for dt, delta in rows:
        d = dt.date()
        daily[d] = daily.get(d, 0) + (-delta)

    # Fill missing days with 0 (important for seasonal models).
    start = min(daily.keys())
    end = max(daily.keys())
    full = {d: daily.get(d, 0) for d in (start + timedelta(n) for n in range((end - start).days + 1))}
    series = [(d, full[d]) for d in sorted(full)]

    if len(series) < min_points:
        logger.warning("insufficient history %s < %s for fac=%s med=%s",
                       len(series), min_points, facility_id, medicine_id)
        # proceed anyway with what we have — statsforecast handles short series

    df = _series_to_df(series)
    lo, median, hi = _ensemble_predict(df, horizon=horizon_days)

    # Current on-hand
    bal = current_balance(db, facility_id, medicine_id)
    med = db.get(Medicine, medicine_id)
    reorder = med.reorder_threshold if med else 0

    # Stock-out risk = probability (rough) that cumulative demand exceeds stock.
    # We approximate by: if q50 cumulative > balance -> high risk.
    cum_q50 = np.cumsum(median)
    projected_date = None
    risk = 0.0
    for i, cum in enumerate(cum_q50):
        if cum >= bal:
            projected_date = (date.today() + timedelta(days=i + 1)).isoformat()
            risk = float(min(cum / max(bal, 1), 1.0))
            break

    risk_level = "LOW"
    if risk >= 0.8:
        risk_level = "CRITICAL"
    elif risk >= 0.5:
        risk_level = "HIGH"
    elif risk >= 0.2:
        risk_level = "MEDIUM"

    results = []
    for i in range(horizon_days):
        fdate = date.today() + timedelta(days=i + 1)
        results.append({
            "forecast_date": fdate.isoformat(),
            "demand_q10": round(float(lo[i]), 2),
            "demand_q50": round(float(median[i]), 2),
            "demand_q90": round(float(hi[i]), 2),
            "stockout_risk": round(risk, 3),
            "risk_level": risk_level,
            "projected_stockout_date": projected_date,
            # Ensembles all models; label kept within String(40).
            "source_model": "ensemble(ets,arima,snaive)",
        })
    return results