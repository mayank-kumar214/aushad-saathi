"""Seed the Aushad Saathi database with reference + demo data.

Loads the processed reference catalogues (``data/processed/*.csv``) into
PostgreSQL via the backend ORM, plus demo roles/users and data-source records.

Idempotent: exits early if the core tables already have rows, unless ``--force``
(which truncates and reseeds — NEVER run against a populated production DB).

Usage:
    python scripts/seed_db.py            # seed if empty
    python scripts/seed_db.py --force    # drop + reseed core reference tables
"""
from __future__ import annotations

import argparse
import csv
import sys
from pathlib import Path

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

# Make `backend` importable when run from the repo root.
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from backend.app.core.security import hash_password  # noqa: E402
from backend.app.db.session import SessionLocal  # noqa: E402
from backend.app.models import (  # noqa: E402
    DataSource,
    District,
    Facility,
    Medicine,
    Role,
    Staff,
    State,
    User,
)
from backend.app.models.enums import (  # noqa: E402
    Criticality,
    DataSourceKind,
    FacilityType,
    OperationalStatus,
    Provenance,
    RoleSlug,
    StaffCategory,
)

PROCESSED = ROOT / "data" / "processed"

DEMO_PASSWORD = "demo1234"  # documented for the demo; not for production use

DEMO_USERS: list[dict] = [
    {"username": "pharmacist.kheda", "full_name": "Anita Deshmukh",
     "role": RoleSlug.PHARMACIST, "facility_name": "PHC Kheda", "state": "MH"},
    {"username": "pharmacist.malhar", "full_name": "Ravi Wankhede",
     "role": RoleSlug.PHARMACIST, "facility_name": "PHC Malhar", "state": "MH"},
    {"username": "officer.nagpur", "full_name": "Sneha Kulkarni",
     "role": RoleSlug.DISTRICT_OFFICER, "district": "Nagpur", "state": "MH"},
    {"username": "officer.state", "full_name": "Arun Joshi",
     "role": RoleSlug.STATE_OFFICER, "state": "MH"},
    {"username": "policymaker.national", "full_name": "Meera Iyer",
     "role": RoleSlug.NATIONAL_POLICYMAKER, "state": None},
    {"username": "asha.nagpur", "full_name": "Kavita Meshram",
     "role": RoleSlug.ASHA, "facility_name": "PHC Kheda", "state": "MH"},
]

DATA_SOURCES: list[dict] = [
    {"source_key": "nlem2022_subset", "name": "NLEM 2022 — Selected Subset",
     "kind": DataSourceKind.OFFICIAL, "url": "https://www.cdsco.gov.in",
     "license_note": "National List of Essential Medicines 2022 (selected subset)",
     "provenance_label": "OFFICIAL"},
    {"source_key": "district_population_2021", "name": "District population estimates 2021",
     "kind": DataSourceKind.DERIVED, "provenance_label": "DERIVED",
     "license_note": "Prototype scaling; derived from Census 2011 + RBI/annual estimates"},
    {"source_key": "phc_reference_seed", "name": "PHC reference seed catalogue",
     "kind": DataSourceKind.SIMULATED, "provenance_label": "REFERENCE_SEED",
     "license_note": "Plausible prototype catalogue — not an official extraction"},
    {"source_key": "seasonal_calendar", "name": "Seasonal disease calendar",
     "kind": DataSourceKind.DERIVED, "provenance_label": "DERIVED"},
    {"source_key": "simulated_history", "name": "Simulated 12-month operational history",
     "kind": DataSourceKind.SIMULATED, "provenance_label": "SIMULATED"},
]


def read_csv(path: Path) -> list[dict[str, str]]:
    with path.open("r", encoding="utf-8") as fh:
        return list(csv.DictReader(fh))


def seed_roles(db: Session) -> dict[RoleSlug, Role]:
    roles: dict[RoleSlug, Role] = {}
    specs = {
        RoleSlug.PHARMACIST: ("Pharmacist", "PHC Pharmacist / ANM / CHO", "phc"),
        RoleSlug.DISTRICT_OFFICER: ("District Drug Officer", "Drug Warehouse officer", "district"),
        RoleSlug.STATE_OFFICER: ("State Officer (NHM)", "State health mission officer", "state"),
        RoleSlug.NATIONAL_POLICYMAKER: ("National Policymaker (MoHFW)", "National program view", "national"),
        RoleSlug.ASHA: ("ASHA / Citizen", "Field-level reporter, read-only signals", "asha"),
    }
    for slug, (name, desc, scope) in specs.items():
        roles[slug] = Role(slug=slug, name=name, description=desc, access_scope=scope)
        db.add(roles[slug])
    db.flush()
    return roles


def seed_states_and_districts(db: Session) -> tuple[dict[str, State], dict[str, District]]:
    rows = read_csv(PROCESSED / "district_population.csv")
    states: dict[str, State] = {}
    districts: dict[str, District] = {}
    for r in rows:
        sc = r["state_code"]
        if sc not in states:
            states[sc] = State(
                state_code=sc,
                name=r["state"],
                population_2021_est=int(r["population_2021_est"]),
                source=r["source"],
                provenance=Provenance.DERIVED,
            )
            db.add(states[sc])
        districts[r["district"]] = District(
            state_code=sc,
            district_code=r["district_code"],
            name=r["district"],
            population_2021_est=int(r["population_2021_est"]),
            latitude=None,
            longitude=None,
        )
        db.add(districts[r["district"]])
    db.flush()
    return states, districts


def seed_medicines(db: Session) -> dict[str, Medicine]:
    rows = read_csv(PROCESSED / "medicines.csv")
    meds: dict[str, Medicine] = {}
    for r in rows:
        meds[r["medicine_code"]] = Medicine(
            medicine_code=r["medicine_code"],
            name=r["name"],
            category=r["category"],
            unit=r["unit"],
            criticality=Criticality(r["criticality"]),
            reorder_threshold=int(r["reorder_threshold"]),
            minimum_buffer_days=int(r["minimum_buffer_days"]),
            source=r["source"],
            source_url=r.get("source_url"),
            nlem_year=r.get("nlem_year"),
        )
        db.add(meds[r["medicine_code"]])
    db.flush()
    return meds


def seed_facilities(
    db: Session, districts: dict[str, District]
) -> dict[str, Facility]:
    """PHCs from phcs.csv + one Drug Warehouse per district."""
    facilities: dict[str, Facility] = {}

    # District drug warehouses — the sourcing node for transfers.
    for dname, district in districts.items():
        dw_code = f"{district.state_code}-{district.district_code}-DW-000"
        facilities[dw_code] = Facility(
            facility_code=dw_code,
            name=f"District Drug Warehouse {district.name}",
            facility_type=FacilityType.DW,
            state_code=district.state_code,
            district_id=district.id,
            block="(district)",
            latitude=district.latitude,
            longitude=district.longitude,
            population_served=district.population_2021_est,
            beds_total=0,
            operational_status=OperationalStatus.OPERATIONAL,
            source="Derived from reference catalogue (prototype)",
            provenance=Provenance.DERIVED,
        )
        db.add(facilities[dw_code])

    for r in read_csv(PROCESSED / "phcs.csv"):
        district = districts[r["district"]]
        facilities[r["facility_code"]] = Facility(
            facility_code=r["facility_code"],
            name=r["name"],
            facility_type=FacilityType(r["facility_type"]),
            state_code=r["state_code"],
            district_id=district.id,
            block=r.get("block"),
            latitude=float(r["latitude"]) if r.get("latitude") else None,
            longitude=float(r["longitude"]) if r.get("longitude") else None,
            population_served=int(r["population_served"]),
            beds_total=int(r.get("beds_total") or 0),
            operational_status=OperationalStatus(r.get("operational_status") or "OPERATIONAL"),
            source=r["source"],
            source_record_id=r.get("source_record_id"),
            provenance=Provenance.REFERENCE_SEED,
        )
        db.add(facilities[r["facility_code"]])
    db.flush()
    return facilities


def seed_users(
    db: Session, roles: dict[RoleSlug, Role], facilities: dict[str, Facility],
    states: dict[str, State], districts: dict[str, District],
) -> None:
    for spec in DEMO_USERS:
        facility = None
        if spec.get("facility_name"):
            facility = next(
                (f for f in facilities.values() if f.name == spec["facility_name"]), None
            )
        district = districts.get(spec.get("district") or "")
        db.add(User(
            username=spec["username"],
            full_name=spec["full_name"],
            email=f"{spec['username']}@aushad-saathi.example",
            password_hash=hash_password(DEMO_PASSWORD),
            role=roles[spec["role"]],
            facility_id=facility.id if facility else None,
            district_id=district.id if district else None,
            state_code=spec.get("state"),
        ))
    db.flush()


# Staff roster for the hero facilities so operational attendance has people to
# post against. Keyed by facility code; unknown codes are skipped gracefully.
HERO_STAFF: dict[str, list[tuple[str, StaffCategory, str]]] = {
    "MH-13-PHC-036": [  # PHC Kheda
        ("Dr. Pratibha Kulkarni", StaffCategory.DOCTOR, "MORNING"),
        ("Sister Nirmala Pawar", StaffCategory.NURSE, "MORNING"),
        ("Anita Deshmukh", StaffCategory.PHARMACIST, "MORNING"),
        ("Kanta Bhel", StaffCategory.ANM, "MORNING"),
        ("Ramesh Jadhav", StaffCategory.OTHER, "AFTERNOON"),
    ],
    "MH-13-PHC-040": [  # PHC Malhar
        ("Dr. Sandeep Rao", StaffCategory.DOCTOR, "MORNING"),
        ("Sister Meena Patil", StaffCategory.NURSE, "MORNING"),
        ("Ravi Wankhede", StaffCategory.PHARMACIST, "MORNING"),
        ("Sunita Kamble", StaffCategory.ANM, "AFTERNOON"),
    ],
}


def seed_staff(db: Session, facilities: dict[str, Facility]) -> None:
    for code, roster in HERO_STAFF.items():
        fac = facilities.get(code)
        if not fac:
            print(f"  (skip staff for unknown facility {code})")
            continue
        for full_name, category, shift in roster:
            db.add(Staff(
                facility_id=fac.id,
                full_name=full_name,
                staff_category=category,
                shift=shift,
                active=True,
                provenance=Provenance.REFERENCE_SEED,
            ))
    db.flush()


def seed_data_sources(db: Session) -> None:
    for spec in DATA_SOURCES:
        db.add(DataSource(**spec))
    db.flush()


def is_seeded(db: Session) -> bool:
    for table in (State, Medicine, Facility, Role, User):
        if db.scalar(select(func.count()).select_from(table)):
            return True
    return False


def seed(db: Session, *, force: bool = False) -> None:
    if is_seeded(db):
        if not force:
            print("Database already seeded — pass --force to reseed.")
            return
        # Truncate in FK-safe order.
        for m in (Staff, User, Facility, District, State, Medicine, Role, DataSource):
            db.execute(delete(m))
        db.flush()

    roles = seed_roles(db)
    states, districts = seed_states_and_districts(db)
    seed_medicines(db)
    facilities = seed_facilities(db, districts)
    seed_users(db, roles, facilities, states, districts)
    seed_staff(db, facilities)
    seed_data_sources(db)
    db.commit()

    print("Seed complete:")
    print(f"  states        : {db.scalar(select(func.count()).select_from(State))}")
    print(f"  districts     : {db.scalar(select(func.count()).select_from(District))}")
    print(f"  facilities    : {db.scalar(select(func.count()).select_from(Facility))}")
    print(f"  medicines     : {db.scalar(select(func.count()).select_from(Medicine))}")
    print(f"  staff         : {db.scalar(select(func.count()).select_from(Staff))}")
    print(f"  users         : {db.scalar(select(func.count()).select_from(User))}")
    print(f"  roles         : {db.scalar(select(func.count()).select_from(Role))}")
    print(f"  data sources  : {db.scalar(select(func.count()).select_from(DataSource))}")
    print(f"Demo password for all seeded accounts: {DEMO_PASSWORD}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed the Aushad Saathi database.")
    parser.add_argument("--force", action="store_true", help="truncate & reseed core tables")
    args = parser.parse_args()
    with SessionLocal() as db:
        seed(db, force=args.force)


if __name__ == "__main__":
    main()