#!/usr/bin/env python3
"""Demo scenario runner — Nagpur dengue outbreak (Phase 11-12).

Creates a realistic 12-month synthetic history for hero facilities,
simulates a dengue spike at PHC Kheda (MH-13-PHC-036) and PHC Malhar (MH-13-PHC-040),
runs forecasting + anomaly detection + OR-Tools redistribution,
and produces a transfer proposal that the district officer can approve.

All data provenance marked as SIMULATED / DERIVED.

Double-run guard:
  * A plain run (``python scripts/run_demo_scenario.py``) refuses to run if demo
    data already exists — use ``make demo-reset`` first.
  * ``--force`` wipes the demo data for the hero facilities *first*, then
    rebuilds it cleanly, so re-running never appends duplicate ledger rows.
"""
from __future__ import annotations

import logging
import random
import sys
import uuid
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from sqlalchemy.orm import Session

# Make `backend` importable when run from anywhere (same pattern as seed_db.py).
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from backend.app.db.session import SessionLocal
from backend.app.models import (
    Facility, Medicine, Staff, Role, DataSource, StockLedgerEntry, StockSnapshot,
    ForecastRun, ForecastPrediction, Anomaly, Alert, Transfer, TransferEvent,
    FootfallLog, StaffAttendance, BedStatus,
)
from backend.app.services.stock import post_movement, current_balance
from backend.app.models.enums import (
    AnomalyKind, FacilityType, LedgerReason, LedgerSource, Provenance, ForecastStatus,
    RiskLevel, AlertStatus, AlertType, TransferStatus, TransferEventType,
    Priority, VoiceUrgency, ExtractorSource, IngestStatus,
)
from ai_engine.forecasting import forecast_demand
from ai_engine.anomaly import detect_anomalies
from ai_engine.optimizer import solve_transfers

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
logger = logging.getLogger(__name__)

DEMO_PASSWORD = "demo1234"

# Hero facility codes
PHC_KHEDA_CODE = "MH-13-PHC-036"
PHC_MALHAR_CODE = "MH-13-PHC-040"
DW_NAGPUR_CODE = "MH-13-DW-000"  # seed builds "-DW-000" (fallback includes "-DW-001")

# Key medicines for dengue + basics
DENGUE_MEDS = ["PARA_500", "ORS_LOW", "NS_500", "SALB_100", "CV_350", "AMLO_5", "METFORMIN_500"]


def _get_hero_facilities(db: "Session") -> tuple:
    """Resolve the hero PHCs by code and the Nagpur DW by district (robust to code drift)."""
    phc_kheda = db.query(Facility).filter(Facility.facility_code == PHC_KHEDA_CODE).first()
    phc_malhar = db.query(Facility).filter(Facility.facility_code == PHC_MALHAR_CODE).first()

    dw_nagpur = None
    if phc_kheda:
        for code in (DW_NAGPUR_CODE, "MH-13-DW-001"):
            dw_nagpur = db.query(Facility).filter(
                Facility.facility_code == code,
                Facility.district_id == phc_kheda.district_id,
            ).first()
            if dw_nagpur:
                break
    return phc_kheda, phc_malhar, dw_nagpur


def _get_medicines(db: "Session") -> list:
    return db.query(Medicine).filter(Medicine.medicine_code.in_(DENGUE_MEDS)).all()


def _seed_12_month_history(db: "Session", force: bool = False) -> None:
    """Generate synthetic 12-month stock ledger for hero facilities.

    Provenance = DEMO (honest data provenance).
    """
    phc_kheda, phc_malhar, dw_nagpur = _get_hero_facilities(db)
    medicines = _get_medicines(db)

    if not force:
        # Check if history already exists
        existing = db.query(StockLedgerEntry).filter(
            StockLedgerEntry.facility_id.in_([f.id for f in [phc_kheda, phc_malhar, dw_nagpur] if f])
        ).first()
        if existing:
            logger.info("12-month history already exists; skipping (use --force to overwrite)")
            return

    logger.info("Seeding 12-month synthetic history (SIMULATED)...")

    # Base daily dispense rates (per facility per medicine)
    # DW has higher volume as it supplies PHCs
    base_rates = {
        "PARA_500": {"phc": 15, "dw": 120},
        "ORS_LOW": {"phc": 8, "dw": 60},
        "NS_500": {"phc": 5, "dw": 40},
        "SALB_100": {"phc": 3, "dw": 25},
        "CV_350": {"phc": 10, "dw": 80},
        "AMLO_5": {"phc": 6, "dw": 50},
        "METFORMIN_500": {"phc": 7, "dw": 55},
        "INSU_MIX": {"phc": 2, "dw": 20},
    }

    # Opening balances (large at DW, moderate at PHCs)
    opening_balances = {
        "PARA_500": {"phc": 500, "dw": 5000},
        "ORS_LOW": {"phc": 200, "dw": 2000},
        "NS_500": {"phc": 150, "dw": 1500},
        "SALB_100": {"phc": 80, "dw": 800},
        "CV_350": {"phc": 300, "dw": 3000},
        "AMLO_5": {"phc": 200, "dw": 2000},
        "METFORMIN_500": {"phc": 250, "dw": 2500},
        "INSU_MIX": {"phc": 50, "dw": 500},
    }

    # Post opening balances as RECEIPT (simulated procurement)
    for med in medicines:
        code = med.medicine_code
        for fac, label in [(phc_kheda, "phc"), (phc_malhar, "phc"), (dw_nagpur, "dw")]:
            bal = opening_balances.get(code, {}).get(label, 0)
            if bal > 0:
                post_movement(
                    db,
                    facility_id=fac.id,
                    medicine_id=med.id,
                    delta=bal,
                    reason=LedgerReason.OPENING_BALANCE,
                    source=LedgerSource.DEMO,
                    actor_user_id=None,
                    occurred_at=datetime(2025, 9, 1, tzinfo=timezone.utc),
                    note="DEMO opening balance for demo scenario",
                    reference_type=None,
                    reference_id=None,
                    quantity_after=bal,  # starts from a zero ledger
                    defer_flush=True,
                )

    # Generate daily movements for 12 months (Sep 2025 - Aug 2026)
    start_date = date(2025, 9, 1)
    end_date = date(2026, 8, 31)

    # Dengue spike: July 2026 (weeks 2-4)
    dengue_start = date(2026, 7, 8)
    dengue_end = date(2026, 7, 28)

    # Local running balance so dispenses are clamped to real on-hand stock.
    # Clamping turns low/no-stock days into honest stock-outs that post_movement
    # would otherwise reject (a real chain cannot go negative).
    balance: dict[tuple[int, int], int] = {
        (fac.id, med.id): current_balance(db, fac.id, med.id)
        for fac in [phc_kheda, phc_malhar, dw_nagpur]
        for med in medicines
    }

    # In-seed alert trail: first moment each hero (facility, medicine) crossed
    # the stock-out / reorder-threshold line. Pure in-memory dicts (no round
    # trips) so the hot loop stays fast; persisted as OPEN Alert rows at the end
    # so the Alerts screen has a live narrative even though final balances
    # recover post-dengue. STOCK_LOW is gated to the dengue window so chronically
    # under-threshold basics (e.g. AMLO_5/METFORMIN_500 open below threshold)
    # don't flood day-1 noise and crowd out the spike story.
    first_stockout: dict[tuple[int, int], date] = {}
    first_low: dict[tuple[int, int], date] = {}
    med_by_id = {m.id: m for m in medicines}
    fac_by_id = {f.id: f for f in [phc_kheda, phc_malhar, dw_nagpur] if f}

    current_date = start_date
    movement_count = 0
    while current_date <= end_date:
        for fac, label in [(phc_kheda, "phc"), (phc_malhar, "phc"), (dw_nagpur, "dw")]:
            for med in medicines:
                code = med.medicine_code
                bal = balance[(fac.id, med.id)]
                base = base_rates.get(code, {}).get(label, 5)

                # Weekly seasonality (Mon higher, weekends lower)
                dow = current_date.weekday()
                weekly_factor = 1.2 if dow == 0 else (0.7 if dow >= 5 else 1.0)

                # Dengue spike at PHCs only
                spike_factor = 1.0
                if label == "phc" and dengue_start <= current_date <= dengue_end:
                    if code in ["PARA_500", "ORS_LOW", "NS_500", "SALB_100"]:
                        spike_factor = 4.0  # 4x normal demand

                # Periodic resupply: the DW self-replenishes roughly twice a month;
                # PHCs receive district consignments roughly 1.5x per month. Spike
                # meds get a deliberately *short* resupply during the dengue window
                # so the stock-out narrative actually materialises.
                resupply_every = 14 if label == "dw" else 21
                if current_date.day % resupply_every == 1:
                    in_spike = (
                        label == "phc"
                        and dengue_start <= current_date <= dengue_end
                        and code in ["PARA_500", "ORS_LOW", "NS_500"]
                    )
                    shortage_factor = 0.55 if in_spike else 1.25
                    receipt_qty = max(1, int(base * resupply_every * shortage_factor))
                    balance[(fac.id, med.id)] += receipt_qty
                    post_movement(
                        db,
                        facility_id=fac.id,
                        medicine_id=med.id,
                        delta=receipt_qty,
                        reason=LedgerReason.RECEIVED,
                        source=LedgerSource.DEMO,
                        actor_user_id=None,
                        occurred_at=datetime.combine(current_date, datetime.min.time()).replace(tzinfo=timezone.utc),
                        note="demo periodic receipt at %s" % label.upper(),
                        reference_type=None,
                        reference_id=None,
                        quantity_after=balance[(fac.id, med.id)],
                        defer_flush=True,
                    )
                    movement_count += 1

                # Daily dispense, clamped to available stock.
                daily = max(0, int(random.gauss(base * weekly_factor * spike_factor, base * 0.3)))
                dispense = min(daily, balance[(fac.id, med.id)])
                if dispense > 0:
                    balance[(fac.id, med.id)] -= dispense
                    post_movement(
                        db,
                        facility_id=fac.id,
                        medicine_id=med.id,
                        delta=-dispense,
                        reason=LedgerReason.DISPENSED,
                        source=LedgerSource.DEMO,
                        actor_user_id=None,
                        occurred_at=datetime.combine(current_date, datetime.min.time()).replace(tzinfo=timezone.utc),
                        note="demo daily dispense",
                        reference_type=None,
                        reference_id=None,
                        quantity_after=balance[(fac.id, med.id)],
                        defer_flush=True,
                    )
                    movement_count += 1

                # Capture the alert moment: STOCK_OUT beats anything else; low is
                # only recorded during the dengue window (see note above).
                b = balance[(fac.id, med.id)]
                if b <= 0:
                    first_stockout.setdefault((fac.id, med.id), current_date)
                elif dengue_start <= current_date <= dengue_end and b <= med.reorder_threshold:
                    first_low.setdefault((fac.id, med.id), current_date)

        # Bounded flushes: keep each executemany small enough for the pooler's
        # statement_timeout, and commit weekly to bound the transaction.
        if movement_count >= 4000:
            db.flush()
            movement_count = 0
        if (current_date - start_date).days % 7 == 6:
            db.flush()
            movement_count = 0
            db.commit()

        current_date += timedelta(days=1)

    # Post-dengue: DW ships extra to PHCs (late July) — balance comes from the
    # in-memory tracker (the ledger is still unflushed at this point).
    for code in ["PARA_500", "ORS_LOW", "NS_500"]:
        med = db.query(Medicine).filter(Medicine.medicine_code == code).first()
        if not med:
            continue
        dw_bal = balance[(dw_nagpur.id, med.id)]
        if dw_bal > 200:
            for phc in [phc_kheda, phc_malhar]:
                transfer_qty = min(150, dw_bal // 2)
                if transfer_qty > 0:
                    balance[(dw_nagpur.id, med.id)] -= transfer_qty
                    dw_bal -= transfer_qty
                    balance[(phc.id, med.id)] += transfer_qty
                    post_movement(
                        db,
                        facility_id=dw_nagpur.id,
                        medicine_id=med.id,
                        delta=-transfer_qty,
                        reason=LedgerReason.TRANSFER_OUT,
                        source=LedgerSource.DEMO,
                        actor_user_id=None,
                        occurred_at=datetime(2026, 7, 25, tzinfo=timezone.utc),
                        note=f"DEMO transfer to {phc.facility_code} during dengue response",
                        reference_type="transfer",
                        reference_id=0,
                        quantity_after=balance[(dw_nagpur.id, med.id)],
                        defer_flush=True,
                    )
                    post_movement(
                        db,
                        facility_id=phc.id,
                        medicine_id=med.id,
                        delta=transfer_qty,
                        reason=LedgerReason.TRANSFER_IN,
                        source=LedgerSource.DEMO,
                        actor_user_id=None,
                        occurred_at=datetime(2026, 7, 25, tzinfo=timezone.utc),
                        note=f"DEMO receipt from {dw_nagpur.facility_code} during dengue response",
                        reference_type="transfer",
                        reference_id=0,
                        quantity_after=balance[(phc.id, med.id)],
                        defer_flush=True,
                    )

    # Final bulk flush, then rebuild the snapshot mirror in one pass.
    db.flush()
    from backend.app.services.stock import rebuild_snapshots
    rebuild_snapshots(db, balance)

    # Persist the in-seed alert trail. Mirrors minimax_stock_alert_from_snapshot
    # (STOCK_OUT → CRITICAL; STOCK_LOW → HIGH for CRITICAL/HIGH criticality, else
    # MEDIUM), but anchored to the historical first-fault moment and kept OPEN so
    # the Alerts screen shows the live dengue supply story.
    alert_rows = []
    for (fac_id, med_id), fault_date in first_stockout.items():
        med, fac = med_by_id.get(med_id), fac_by_id.get(fac_id)
        if not med or not fac:
            continue
        alert_rows.append(Alert(
            alert_type=AlertType.STOCK_OUT,
            severity=RiskLevel.CRITICAL,
            title=f"{med.name} OUT OF STOCK — {med.medicine_code}",
            message=(
                f"On hand at {fac.facility_code} hit 0 on {fault_date.isoformat()} "
                f"— demand outpaced resupply during the dengue window."
            ),
            facility_id=fac_id,
            medicine_id=med_id,
            created_by_source="DEMO",
            items_json={
                "balance": 0,
                "reorder_threshold": med.reorder_threshold,
                "criticality": med.criticality.value,
                "first_occurred_on": fault_date.isoformat(),
            },
            status=AlertStatus.OPEN,
        ))
    for (fac_id, med_id), fault_date in first_low.items():
        if (fac_id, med_id) in first_stockout:
            continue  # the stock-out already tells the stronger story
        med, fac = med_by_id.get(med_id), fac_by_id.get(fac_id)
        if not med or not fac:
            continue
        alert_rows.append(Alert(
            alert_type=AlertType.STOCK_LOW,
            severity=RiskLevel.HIGH if med.criticality.value in ("CRITICAL", "HIGH") else RiskLevel.MEDIUM,
            title=f"{med.name} low — under reorder threshold",
            message=(
                f"On hand at {fac.facility_code} dropped below {med.reorder_threshold} "
                f"on {fault_date.isoformat()} (dengue demand spike)."
            ),
            facility_id=fac_id,
            medicine_id=med_id,
            created_by_source="DEMO",
            items_json={
                "reorder_threshold": med.reorder_threshold,
                "criticality": med.criticality.value,
                "first_occurred_on": fault_date.isoformat(),
            },
            status=AlertStatus.OPEN,
        ))
    if alert_rows:
        db.add_all(alert_rows)
        logger.info("In-seed alert trail: %s alert rows", len(alert_rows))

    db.commit()
    logger.info("12-month history seeded (DEMO provenance).")


def _run_forecast_pass(db: "Session") -> ForecastRun:
    """Run forecasts for all hero facility/medicine combos; persist as ForecastRun."""
    phc_kheda, phc_malhar, dw_nagpur = _get_hero_facilities(db)
    medicines = _get_medicines(db)
    facilities = [phc_kheda, phc_malhar, dw_nagpur]

    run = ForecastRun(
        trigger="DEMO_SCENARIO",
        status=ForecastStatus.COMPLETED,
        horizon_days=14,
        series_considered=0,
        series_completed=0,
        summary_json={"note": "SIMULATED demo forecast run for Nagpur dengue scenario"},
        provenance=Provenance.SIMULATED,
    )
    db.add(run)
    db.flush()

    for fac in facilities:
        if not fac:
            continue
        for med in medicines:
            preds = forecast_demand(db, fac.id, med.id, horizon_days=14, min_points=14)
            if not preds:
                continue
            run.series_considered += 1
            for p in preds:
                db.add(ForecastPrediction(
                    forecast_run_id=run.id,
                    facility_id=fac.id,
                    medicine_id=med.id,
                    forecast_date=date.fromisoformat(p["forecast_date"]),
                    demand_q10=p["demand_q10"],
                    demand_q50=p["demand_q50"],
                    demand_q90=p["demand_q90"],
                    stockout_risk=p["stockout_risk"],
                    risk_level=RiskLevel(p["risk_level"]),
                    projected_stockout_date=date.fromisoformat(p["projected_stockout_date"]) if p["projected_stockout_date"] else None,
                    source_model=p["source_model"],
                    provenance=Provenance.DERIVED,
                ))
            run.series_completed += 1

    db.commit()
    logger.info("Forecast run %s completed: %s series", run.id, run.series_completed)
    return run


def _run_anomaly_pass(db: "Session") -> int:
    """Run anomaly detection; persist as Anomaly records."""
    phc_kheda, phc_malhar, dw_nagpur = _get_hero_facilities(db)
    medicines = _get_medicines(db)
    facilities = [phc_kheda, phc_malhar, dw_nagpur]

    count = 0
    for fac in facilities:
        if not fac:
            continue
        for med in medicines:
            anomalies = detect_anomalies(db, fac.id, med.id, contamination=0.02, lookback_days=90)
            for a in anomalies:
                db.add(Anomaly(
                    facility_id=fac.id,
                    medicine_id=med.id,
                    log_date=date.fromisoformat(a["detected_at"]),
                    kind=AnomalyKind(a["kind"]),
                    z_score=a["z_score"],
                    observed_value=a["value"],
                    confidence=a.get("confidence"),
                    ai_backend=a["ai_backend"],
                    provenance=Provenance.DERIVED,
                ))
                count += 1
    db.commit()
    logger.info("Anomaly pass: %s anomalies detected", count)
    return count


def _run_optimizer_pass(db: "Session") -> list:
    """Run OR-Tools redistribution for Nagpur district; return proposals."""
    phc_kheda, phc_malhar, dw_nagpur = _get_hero_facilities(db)
    district_id = phc_kheda.district_id if phc_kheda else None
    if not district_id:
        return []

    proposals = solve_transfers(db, district_id, horizon_days=14, max_distance_km=80.0, solver_time_limit=30)
    logger.info("Optimizer produced %s transfer proposals", len(proposals))
    return proposals


def _create_transfer_proposals(db: "Session", proposals: list) -> list:
    """Create Transfer records from optimizer proposals."""
    transfers = []
    for p in proposals:
        from_fac = db.query(Facility).filter(Facility.facility_code == p["from_facility_code"]).first()
        to_fac = db.query(Facility).filter(Facility.facility_code == p["to_facility_code"]).first()
        med = db.query(Medicine).filter(Medicine.medicine_code == p["medicine_code"]).first()
        if not (from_fac and to_fac and med):
            continue

        t = Transfer(
            transfer_code=f"XF-{from_fac.id}-{to_fac.id}-{uuid.uuid4().hex[:8]}",
            optimization_source="ORTOOLS",
            proposal_json=p,
            from_facility_id=from_fac.id,
            to_facility_id=to_fac.id,
            medicine_id=med.id,
            quantity=p["quantity"],
            priority=Priority[p["priority"]],
            reason=p["reason"],
            status=TransferStatus.PROPOSED,
            provenance=Provenance.DERIVED,
        )
        db.add(t)
        db.flush()

        db.add(TransferEvent(
            transfer_id=t.id,
            event_type=TransferEventType.PROPOSED,
            actor_user_id=None,
            note=f"OR-Tools proposed: {p['reason']}",
            provenance=Provenance.DERIVED,
        ))
        transfers.append(t)

    db.commit()
    logger.info("Created %s Transfer records (PROPOSED)", len(transfers))
    return transfers


def _seed_operational_data(db: "Session") -> None:
    """Seed footfall, staff attendance, bed status for the demo window (SIMULATED)."""
    phc_kheda, phc_malhar, dw_nagpur = _get_hero_facilities(db)

    # Footfall spike during dengue (July 2026)
    for fac in [phc_kheda, phc_malhar]:
        if not fac:
            continue
        base_opd = 40
        base_ipd = 5
        for day_offset in range(0, 31):  # July 1-31
            d = date(2026, 7, 1) + timedelta(days=day_offset)
            spike = 3.0 if 8 <= day_offset <= 28 else 1.0
            opd = int(random.gauss(base_opd * spike, base_opd * 0.2))
            ipd = int(random.gauss(base_ipd * spike, base_ipd * 0.3))
            db.add(FootfallLog(
                facility_id=fac.id,
                log_date=d,
                opd_count=max(0, opd),
                ipd_count=max(0, ipd),
                deliveries=max(0, int(random.gauss(2 * spike, 1))),
                provenance=Provenance.SIMULATED,
            ))

    # Staff attendance (mostly present)
    for fac in [phc_kheda, phc_malhar]:
        if not fac:
            continue
        staff = db.query(Staff).filter(Staff.facility_id == fac.id).all()
        for day_offset in range(0, 31):
            d = date(2026, 7, 1) + timedelta(days=day_offset)
            for st in staff:
                present = random.random() > 0.05  # 95% attendance
                db.add(StaffAttendance(
                    staff_id=st.id,
                    facility_id=fac.id,
                    log_date=d,
                    present=present,
                    shift="MORNING",
                    provenance=Provenance.SIMULATED,
                ))

    # Bed status (low occupancy normally, higher during dengue)
    for fac in [phc_kheda, phc_malhar]:
        if not fac:
            continue
        total_beds = 12 if fac.facility_code == PHC_KHEDA_CODE else 10
        for day_offset in range(0, 31):
            d = date(2026, 7, 1) + timedelta(days=day_offset)
            spike = 2.5 if 8 <= day_offset <= 28 else 1.0
            occupied = min(total_beds, int(random.gauss(3 * spike, 2)))
            db.add(BedStatus(
                facility_id=fac.id,
                log_date=d,
                beds_total=total_beds,
                beds_occupied=max(0, occupied),
                oxygen_beds=2,
                icu_beds=0,
                provenance=Provenance.SIMULATED,
            ))

    db.commit()
    logger.info("Operational data seeded for demo window")


def run_demo_scenario(force: bool = False) -> dict:
    """
    Main entry point — runs the full demo scenario.

    Double-run guard:
      * Without --force: refuses to run if demo data already exists at the
        hero facilities.  Run ``make demo-reset`` first.
      * With --force: wipes existing demo data first (reset_demo), then
        rebuilds cleanly — no duplicate ledger rows.
    """
    db = SessionLocal()
    try:
        # ── Double-run guard ────────────────────────────────────────────
        hero_facility_ids = [
            f.id
            for f in _get_hero_facilities(db)
            if f is not None
        ]
        if hero_facility_ids:
            demo_ledger = (
                db.query(StockLedgerEntry)
                .filter(
                    StockLedgerEntry.facility_id.in_(hero_facility_ids),
                    StockLedgerEntry.source == LedgerSource.DEMO,
                )
                .first()
            )
            if demo_ledger is not None:
                if force:
                    logger.info(
                        "Demo data already exists; --force: resetting before "
                        "rebuilding…"
                    )
                    reset_demo(db)
                else:
                    logger.warning(
                        "⚠️  Demo data already exists for the hero facilities. "
                        "Refusing to run again (prevents duplicate rows). "
                        "Fix:  make demo-reset && make demo-scenario"
                    )
                    return {
                        "skipped": True,
                        "reason": "demo_data_exists",
                        "message": (
                            "Demo data already present. Run 'make demo-reset' "
                            "first, or pass --force to wipe and rebuild."
                        ),
                    }

        logger.info("🏥 Starting Aushadhi Setu demo scenario — Nagpur dengue outbreak")
        logger.info("=" * 70)

        # 1. Seed 12-month history
        _seed_12_month_history(db, force=force)

        # 2. Run forecast pass
        run = _run_forecast_pass(db)

        # 3. Run anomaly detection
        anomaly_count = _run_anomaly_pass(db)

        # 4. Run optimizer
        proposals = _run_optimizer_pass(db)

        # 5. Create transfer proposals
        transfers = _create_transfer_proposals(db, proposals)

        # 6. Seed operational data
        _seed_operational_data(db)

        # 7. Run stock alert pass (from stock service)
        from backend.app.services.stock import run_stock_alert_pass
        alerts_fired = run_stock_alert_pass(db)
        logger.info("demo | alerts_fired=%d", alerts_fired)

        result = {
            "forecast_run_id": run.id,
            "series_forecasted": run.series_completed,
            "anomalies_detected": anomaly_count,
            "transfer_proposals": len(transfers),
            "transfers": [t.id for t in transfers],
            "alerts_fired": alerts_fired,
        }

        logger.info("=" * 70)
        logger.info("✅ Demo scenario complete")
        logger.info("   Forecast series: %d", run.series_completed)
        logger.info("   Anomalies detected: %d", anomaly_count)
        logger.info("   Transfer proposals: %d", len(transfers))
        logger.info("   Alerts fired: %d", alerts_fired)

        return result
    finally:
        db.close()


def reset_demo(db: "Session" | None = None) -> None:
    """Remove all SIMULATED/DERIVED data for hero facilities (for re-run)."""
    owns_db = db is None
    if owns_db:
        db = SessionLocal()

    try:
        phc_kheda, phc_malhar, dw_nagpur = _get_hero_facilities(db)
        fac_ids = [f.id for f in [phc_kheda, phc_malhar, dw_nagpur] if f]

        # Delete in order of FK dependencies
        db.query(TransferEvent).filter(TransferEvent.transfer_id.in_(
            db.query(Transfer.id).filter(
                Transfer.from_facility_id.in_(fac_ids) | Transfer.to_facility_id.in_(fac_ids)
            )
        )).delete(synchronize_session=False)

        db.query(Transfer).filter(
            Transfer.from_facility_id.in_(fac_ids) | Transfer.to_facility_id.in_(fac_ids)
        ).delete(synchronize_session=False)

        db.query(ForecastPrediction).filter(
            ForecastPrediction.facility_id.in_(fac_ids)
        ).delete(synchronize_session=False)

        db.query(ForecastRun).filter(
            ForecastRun.trigger == "DEMO_SCENARIO"
        ).delete(synchronize_session=False)

        db.query(Anomaly).filter(Anomaly.facility_id.in_(fac_ids)).delete(synchronize_session=False)

        db.query(Alert).filter(Alert.facility_id.in_(fac_ids)).delete(synchronize_session=False)

        db.query(StockSnapshot).filter(StockSnapshot.facility_id.in_(fac_ids)).delete(synchronize_session=False)

        db.query(StockLedgerEntry).filter(StockLedgerEntry.facility_id.in_(fac_ids)).delete(synchronize_session=False)

        db.query(FootfallLog).filter(FootfallLog.facility_id.in_(fac_ids)).delete(synchronize_session=False)
        db.query(StaffAttendance).filter(StaffAttendance.facility_id.in_(fac_ids)).delete(synchronize_session=False)
        db.query(BedStatus).filter(BedStatus.facility_id.in_(fac_ids)).delete(synchronize_session=False)

        db.commit()
        logger.info("Demo data reset complete")
    finally:
        if owns_db:
            db.close()


if __name__ == "__main__":
    import sys
    force = "--force" in sys.argv
    result = run_demo_scenario(force=force)
    print("Demo scenario result:", result)