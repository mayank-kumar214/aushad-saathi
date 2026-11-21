"""Alerts router: list, acknowledge, resolve."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select, func
from sqlalchemy.orm import Session

from backend.app.core.audit import audit
from backend.app.core.auth import CurrentUser, get_current_user, require_roles
from backend.app.core.envelopes import ok, ok_list
from backend.app.db.session import get_db
from backend.app.events import publish_event
from backend.app.models import Alert, AlertStatus, Facility, Medicine
from backend.app.schemas.intelligence_schemas import AlertAckRequest, AlertResponse

router = APIRouter(prefix="/alerts", tags=["alerts"])


def _enrich(alert: Alert, db: Session) -> dict:
    facility_code = clinic_name = district = medicine_code = medicine_name = None
    if alert.facility_id:
        f = db.get(Facility, alert.facility_id)
        if f:
            facility_code = f.facility_code
            clinic_name = f.name
            district = f.district.name if f.district else None
    if alert.medicine_id:
        m = db.get(Medicine, alert.medicine_id)
        if m:
            medicine_code = m.medicine_code
            medicine_name = m.name
    return AlertResponse(
        id=alert.id,
        alert_type=alert.alert_type.value,
        severity=alert.severity.value,
        title=alert.title,
        message=alert.message,
        facility_code=facility_code,
        clinic_name=clinic_name,
        district=district,
        district_name=district,
        medicine_code=medicine_code,
        medicine_name=medicine_name,
        status=alert.status.value,
        created_by_source=alert.created_by_source,
        created_at=alert.created_at,
        items_json=alert.items_json,
    ).model_dump()


@router.get("")
def list_alerts(
    status: str = Query("OPEN"),
    severity: str | None = None,
    type: str | None = None,
    facility_code: str | None = None,
    search: str | None = None,
    page: int = Query(1, ge=1),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    stmt = select(Alert)
    if status and status.strip():
        try:
            stmt = stmt.where(Alert.status == AlertStatus(status.strip().upper()))
        except ValueError:
            pass
    if severity and severity.strip():
        from backend.app.models import RiskLevel
        try:
            stmt = stmt.where(Alert.severity == RiskLevel(severity.strip().upper()))
        except ValueError:
            pass
    if type and type.strip():
        from backend.app.models import AlertType
        try:
            stmt = stmt.where(Alert.alert_type == AlertType(type.strip().upper()))
        except ValueError:
            pass
    if facility_code:
        fac = db.scalar(select(Facility).where(Facility.facility_code == facility_code))
        if fac:
            stmt = stmt.where(Alert.facility_id == fac.id)
    # Scope: district_officer sees only district alerts.
    if current.access_scope == "district" and current.district_id:
        fac_ids = list(db.execute(select(Facility.id).where(Facility.district_id == current.district_id)).scalars())
        stmt = stmt.where(Alert.facility_id.in_(fac_ids))
    elif current.access_scope == "phc" and current.facility_id:
        stmt = stmt.where(Alert.facility_id == current.facility_id)

    if search:
        like = f"%{search.lower()}%"
        stmt = stmt.where(
            func.lower(Alert.title).like(like)
            | func.lower(Alert.message).like(like)
        )

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    stmt = stmt.order_by(Alert.created_at.desc()).offset((page - 1) * limit).limit(limit)
    alerts = db.execute(stmt).scalars().all()
    return ok_list([_enrich(a, db) for a in alerts], total=total)


@router.patch("/{alert_id}/status")
def update_alert_status(
    alert_id: int,
    body: AlertAckRequest,
    db: Session = Depends(get_db),
    current: CurrentUser = Depends(get_current_user),
):
    require_roles("pharmacist", "district_officer", "state_officer", "national_policymaker")(current)
    alert = db.get(Alert, alert_id)
    if not alert:
        raise HTTPException(404, "alert not found")
    old_status = alert.status.value
    alert.status = AlertStatus(body.status)
    audit(
        db,
        actor_user_id=current.id,
        actor_role=current.role_slug,
        action="ALERT_STATUS_CHANGE",
        resource_type="alert",
        resource_id=alert.id,
        before={"status": old_status},
        after={"status": body.status},
    )
    db.commit()
    facility_code = None
    if alert.facility_id:
        f = db.get(Facility, alert.facility_id)
        facility_code = f.facility_code if f else None
    publish_event(
        "alert.updated",
        topics=[f"facility:{facility_code}" if facility_code else "national"],
        payload={"alert_id": alert.id, "new_status": body.status},
    )
    return ok({"alert_id": alert.id, "status": body.status})
