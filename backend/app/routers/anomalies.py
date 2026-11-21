"""Anomalies router — AI-detected demand/stock/footfall anomalies.

Read-only list (paginated, scope-aware) + ACK/CLOSE status patch.
Anomalies themselves are written only by the AI engine (via the demo scenario
runner or the ingest pipeline), never by this router — invariant #2/#5.
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from backend.app.core.audit import audit
from backend.app.core.auth import CurrentUser, get_current_user, require_roles
from backend.app.core.envelopes import ok, ok_list
from backend.app.db.session import get_db
from backend.app.events import publish_event
from backend.app.models import Anomaly, AnomalyKind, AlertStatus, Facility, Medicine
from backend.app.schemas.intelligence_schemas import AlertAckRequest, AnomalyRow

router = APIRouter(prefix="/anomalies", tags=["anomalies"])


def _visible_facility_ids(db: Session, current: CurrentUser) -> list[int]:
    stmt = select(Facility.id)
    if current.access_scope == "phc" and current.facility_id:
        stmt = stmt.where(Facility.id == current.facility_id)
    elif current.access_scope == "district" and current.district_id:
        stmt = stmt.where(Facility.district_id == current.district_id)
    elif current.access_scope == "state" and current.state_code:
        stmt = stmt.where(Facility.state_code == current.state_code)
    return list(db.execute(stmt).scalars())


@router.get("")
def list_anomalies(
    search: str | None = None,
    kind: str | None = None,
    facility: str | None = None,
    status: str | None = None,
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=500),
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    fac_ids = _visible_facility_ids(db, current)
    base = (
        select(Anomaly, Facility, Medicine)
        .join(Facility, Facility.id == Anomaly.facility_id)
        .join(Medicine, Medicine.id == Anomaly.medicine_id)
        .where(Anomaly.facility_id.in_(fac_ids))
    )
    if kind and kind.strip():
        try:
            base = base.where(Anomaly.kind == AnomalyKind(kind.strip().upper()))
        except ValueError:
            pass
    if status and status.strip():
        try:
            base = base.where(Anomaly.status == AlertStatus(status.strip().upper()))
        except ValueError:
            pass
    if facility:
        fac = db.scalar(select(Facility).where(Facility.facility_code == facility))
        if fac:
            base = base.where(Anomaly.facility_id == fac.id)
        else:
            return ok_list([], total=0)
    if search:
        like = f"%{search.lower()}%"
        base = base.where(
            or_(
                func.lower(Facility.name).like(like),
                func.lower(Facility.facility_code).like(like),
                func.lower(Medicine.name).like(like),
                func.lower(Medicine.medicine_code).like(like),
            )
        )

    total = db.scalar(select(func.count()).select_from(base.subquery())) or 0
    rows = db.execute(
        base.order_by(Anomaly.log_date.desc(), Anomaly.id.desc())
        .offset((page - 1) * limit).limit(limit)
    ).all()

    data = [
        AnomalyRow(
            id=a.id,
            facility_code=f.facility_code,
            medicine_code=m.medicine_code,
            log_date=a.log_date,
            kind=a.kind.value,
            z_score=a.z_score,
            expected_value=a.expected_value,
            observed_value=a.observed_value,
            confidence=a.confidence,
            ai_backend=a.ai_backend,
            explanation=a.explanation,
            status=a.status.value,
            provenance=a.provenance.value if hasattr(a.provenance, "value") else str(a.provenance),
        ).model_dump()
        for a, f, m in rows
    ]
    return ok_list(data, total=total)


@router.patch("/{anomaly_id}/status")
def update_anomaly_status(
    anomaly_id: int,
    body: AlertAckRequest,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    require_roles("pharmacist", "district_officer", "state_officer", "national_policymaker")(current)
    anomaly = db.get(Anomaly, anomaly_id)
    if not anomaly:
        raise HTTPException(404, "anomaly not found")
    old_status = anomaly.status.value
    anomaly.status = AlertStatus(body.status)  # ACK | CLOSED
    audit(
        db, actor_user_id=current.id, actor_role=current.role_slug,
        action="ANOMALY_STATUS_CHANGE", resource_type="anomaly",
        resource_id=anomaly.id,
        before={"status": old_status}, after={"status": body.status},
    )
    db.commit()
    fac = db.get(Facility, anomaly.facility_id)
    publish_event(
        "anomaly.updated",
        topics=[f"facility:{fac.facility_code}" if fac else "national"],
        payload={"anomaly_id": anomaly.id, "new_status": body.status},
    )
    return ok({"id": anomaly.id, "status": body.status})