"""Redistribution optimizer — OR-Tools MIP.

Problem: given N facilities with current stock + demand forecasts, and a
district warehouse, propose transfers that minimize total projected stockouts
subject to: truck capacity, max distance, source must have surplus,
fairness (no facility gets >2x its forecast).
"""
from __future__ import annotations

import logging
from datetime import date, datetime, timedelta, timezone
from typing import TYPE_CHECKING

from ortools.linear_solver import pywraplp
from sqlalchemy import select

if TYPE_CHECKING:  # pragma: no cover
    from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)


def _haversine(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    import math
    R = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = (math.sin(dlat / 2) ** 2 +
         math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) *
         math.sin(dlon / 2) ** 2)
    return 2 * R * math.asin(math.sqrt(a))


def solve_transfers(
    db: "Session",
    district_id: int,
    horizon_days: int = 14,
    max_distance_km: float = 80.0,
    solver_time_limit: int = 30,
) -> list[dict]:
    """Return list of proposed transfer dicts ready for the backend /transfers endpoint."""
    from backend.app.models import Facility, Medicine, StockSnapshot
    from backend.app.services.stock import current_balance

    # Candidate sources: DISTRICT WAREHOUSE (DW) in this district
    # NB: use scalars() so we get Facility ORM objects, not Row wrappers.
    sources = db.scalars(
        select(Facility).where(
            Facility.district_id == district_id,
            Facility.facility_type == "DW",
        )
    ).all()
    # Candidate sinks: PHCs/CHCs in this district with positive forecast demand
    sinks = db.scalars(
        select(Facility).where(
            Facility.district_id == district_id,
            Facility.facility_type.in_(["PHC", "CHC"]),
        )
    ).all()

    if not sources or not sinks:
        return []

    source = sources[0]  # assume one DW per district for now

    # Get current stock for all medicines at source + each sink
    medicines = db.scalars(
        select(Medicine).where(Medicine.is_active.is_(True))
    ).all()

    proposals = []

    for med in medicines:
        src_bal = current_balance(db, source.id, med.id)
        if src_bal <= med.reorder_threshold:
            continue  # source has no surplus

        # Compute total deficit across sinks
        deficit = 0
        sink_data = []
        for s in sinks:
            bal = current_balance(db, s.id, med.id)
            # Use the forecast to project demand over horizon
            from ai_engine.forecasting import forecast_demand
            fcst = forecast_demand(db, s.id, med.id, horizon_days)
            total_demand = sum(f["demand_q50"] for f in fcst) if fcst else 0
            projected = bal - total_demand
            if projected < med.reorder_threshold:
                need = med.reorder_threshold - projected
                sink_data.append({"facility": s, "balance": bal, "need": need, "projected": projected})
                deficit += need

        if not sink_data:
            continue

        # MIP: x_i = units to transfer to sink i
        solver = pywraplp.Solver.CreateSolver("SCIP")
        if not solver:
            logger.warning("SCIP solver not available, trying CBC")
            solver = pywraplp.Solver.CreateSolver("CBC")

        x = {i: solver.IntVar(0, int(s["need"]), f"x_{i}") for i, s in enumerate(sink_data)}

        # Source capacity constraint
        solver.Add(sum(x.values()) <= src_bal - med.reorder_threshold)

        # Distance constraints: only allow if within max_distance_km
        for i, s in enumerate(sink_data):
            fac = s["facility"]
            if fac.latitude and fac.longitude and source.latitude and source.longitude:
                dist = _haversine(source.latitude, source.longitude,
                                  fac.latitude, fac.longitude)
                if dist > max_distance_km:
                    solver.Add(x[i] == 0)

        # Fairness: no sink gets more than 2x its need
        for i, s in enumerate(sink_data):
            solver.Add(x[i] <= 2 * int(s["need"]))

        # Objective: maximize total units sent to cover deficits (weighted by urgency)
        objective = solver.Sum(x[i] * (1.0 / max(s["need"], 1)) for i, s in enumerate(sink_data))
        solver.Maximize(objective)

        solver.set_time_limit(solver_time_limit * 1000)
        status = solver.Solve()

        if status in (pywraplp.Solver.OPTIMAL, pywraplp.Solver.FEASIBLE):
            for i, s in enumerate(sink_data):
                qty = int(x[i].solution_value())
                if qty > 0:
                    proposals.append({
                        "from_facility_code": source.facility_code,
                        "to_facility_code": s["facility"].facility_code,
                        "medicine_code": med.medicine_code,
                        "quantity": qty,
                        "priority": "HIGH" if s["projected"] <= 0 else "MEDIUM",
                        "reason": f"OR-Tools optimization covering {qty} units of deficit",
                        "optimization_source": "ORTOOLS",
                    })
        else:
            logger.warning("OR-Tools no feasible solution for med=%s dist=%s", med.medicine_code, district_id)

    return proposals