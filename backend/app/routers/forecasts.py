"""Forecasts router: trigger runs, list runs, get predictions.

``POST /runs`` creates a RUNNING run and actually computes it synchronously via
the AI engine's StatsForecast ensemble, persisting predictions. If the engine
isn't available the run is marked FAILED rather than crashing the request.
Responses use the ``{data, total}`` / ``{ok, data}`` envelopes.
"""
from __future__ import annotations

from datetime import date, datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from backend.app.core.auth import CurrentUser, get_current_user, require_roles
from backend.app.core.envelopes import ok, ok_list
from backend.app.db.session import get_db
from backend.app.models import (
    Facility,
    ForecastPrediction,
    ForecastRun,
    ForecastStatus,
    Medicine,
    Provenance,
    RiskLevel,
    ScopeType,
)
from backend.app.schemas.intelligence_schemas import ForecastRunInfo, PredictionRow

router = APIRouter(prefix="/forecasts", tags=["forecasts"])


def _run_info(run: ForecastRun) -> dict:
    model_version = run.model_version.model_version if run.model_version else None
    return ForecastRunInfo(
        id=run.id,
        scope_type=run.scope_type.value,
        scope_id=run.scope_id,
        status=run.status.value,
        trigger=str(run.trigger),  # trigger is a plain string column, not an enum
        horizon_days=run.horizon_days,
        series_considered=run.series_considered,
        series_completed=run.series_completed,
        started_at=run.started_at,
        finished_at=run.finished_at,
        created_at=run.created_at,
        model_version=model_version,
        provenance=run.provenance.value if hasattr(run.provenance, "value") else str(run.provenance),
        summary_json=run.summary_json,
    ).model_dump()


def _visible_facility_ids(db: Session, current: CurrentUser) -> list[int]:
    stmt = select(Facility.id)
    if current.access_scope == "phc" and current.facility_id:
        stmt = stmt.where(Facility.id == current.facility_id)
    elif current.access_scope == "district" and current.district_id:
        stmt = stmt.where(Facility.district_id == current.district_id)
    elif current.access_scope == "state" and current.state_code:
        stmt = stmt.where(Facility.state_code == current.state_code)
    return list(db.execute(stmt).scalars())


def _compute_run(db: Session, run: ForecastRun, fac_ids: list[int], horizon: int, cap: int = 12) -> None:
    """Fit forecasts for a bounded set of (facility, medicine) series and persist."""
    from ai_engine.forecasting import forecast_demand  # lazy: keeps boot independent of engine deps

    facs = db.execute(select(Facility.id).where(Facility.id.in_(fac_ids))).scalars().all()
    meds = db.execute(select(Medicine.id)).scalars().all()
    pairs = [(f, m) for f in facs for m in meds][:cap]

    done = 0
    for fid, mid in pairs:
        try:
            preds = forecast_demand(db, fid, mid, horizon_days=horizon)
        except Exception:  # noqa: BLE001 — one bad series shouldn't fail the run
            continue
        for d in preds:
            db.add(ForecastPrediction(
                forecast_run_id=run.id,
                facility_id=fid,
                medicine_id=mid,
                forecast_date=date.fromisoformat(d["forecast_date"]),
                demand_q10=d["demand_q10"],
                demand_q50=d["demand_q50"],
                demand_q90=d["demand_q90"],
                stockout_risk=d["stockout_risk"],
                risk_level=RiskLevel(d["risk_level"]),
                projected_stockout_date=(
                    date.fromisoformat(d["projected_stockout_date"])
                    if d.get("projected_stockout_date") else None
                ),
                source_model=d["source_model"],
                provenance=Provenance.DERIVED,
            ))
        done += 1

    run.series_considered = len(pairs)
    run.series_completed = done
    run.status = ForecastStatus.COMPLETED
    run.finished_at = datetime.now(timezone.utc)
    run.summary_json = {"source": "statsforecast_ensemble", "series": done}


@router.post("/runs")
def create_forecast_run(
    body: dict = {},
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    """Trigger + compute a forecast run (district_officer, state_officer, national_policymaker)."""
    require_roles("district_officer", "state_officer", "national_policymaker")(current)
    horizon = int(body.get("horizon_days", 14) or 14)
    horizon = max(1, min(horizon, 90))

    run = ForecastRun(
        scope_type=ScopeType.NATIONAL,
        status=ForecastStatus.RUNNING,
        trigger="MANUAL",
        horizon_days=horizon,
        provenance=Provenance.DERIVED,
    )
    db.add(run)
    db.commit()
    db.refresh(run)

    fac_ids = _visible_facility_ids(db, current)
    try:
        _compute_run(db, run, fac_ids, horizon)
        db.commit()
    except Exception as exc:  # noqa: BLE001 — surface a FAILED run, not a 500
        db.rollback()
        run.status = ForecastStatus.FAILED
        run.error = str(exc)[:400]
        db.commit()
    db.refresh(run)
    return ok(_run_info(run))


@router.get("/runs")
def list_forecast_runs(
    limit: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    runs = db.execute(
        select(ForecastRun).order_by(ForecastRun.started_at.desc()).limit(limit)
    ).scalars().all()
    return ok_list([_run_info(r) for r in runs], total=len(runs))


@router.get("/runs/{run_id}/predictions")
def get_predictions(
    run_id: int,
    facility_code: str | None = None,
    medicine_code: str | None = None,
    page: int = Query(1, ge=1),
    limit: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    run = db.get(ForecastRun, run_id)
    if not run:
        raise HTTPException(404, "forecast run not found")

    base = (
        select(ForecastPrediction, Facility, Medicine)
        .join(Facility, Facility.id == ForecastPrediction.facility_id)
        .join(Medicine, Medicine.id == ForecastPrediction.medicine_id)
        .where(ForecastPrediction.forecast_run_id == run_id)
    )
    if facility_code:
        fac = db.scalar(select(Facility).where(Facility.facility_code == facility_code))
        if fac:
            base = base.where(ForecastPrediction.facility_id == fac.id)
    if medicine_code:
        med = db.scalar(select(Medicine).where(Medicine.medicine_code == medicine_code))
        if med:
            base = base.where(ForecastPrediction.medicine_id == med.id)

    total = db.scalar(select(func.count()).select_from(base.subquery())) or 0
    rows = db.execute(
        base.order_by(ForecastPrediction.facility_id, ForecastPrediction.medicine_id,
                      ForecastPrediction.forecast_date)
        .offset((page - 1) * limit).limit(limit)
    ).all()

    data = [
        PredictionRow(
            forecast_run_id=p.forecast_run_id,
            facility_id=p.facility_id,
            medicine_id=p.medicine_id,
            facility_code=f.facility_code,
            medicine_code=m.medicine_code,
            forecast_date=p.forecast_date,
            demand_q10=p.demand_q10,
            demand_q50=p.demand_q50,
            demand_q90=p.demand_q90,
            stockout_risk=p.stockout_risk,
            risk_level=p.risk_level.value,
            projected_stockout_date=p.projected_stockout_date,
            source_model=p.source_model,
            provenance=p.provenance.value if hasattr(p.provenance, "value") else str(p.provenance),
        ).model_dump()
        for p, f, m in rows
    ]
    return ok_list(data, total=total)