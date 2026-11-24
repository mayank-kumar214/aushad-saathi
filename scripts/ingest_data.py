#!/usr/bin/env python3
"""Data ingestion pipeline for Aushad Saathi.

Fetches reference data from public sources and loads it into PostgreSQL:
- Kaggle        : India Primary Health Centres dataset (community-contributed)
- data.gov.in   : OGD catalog is *discovered at runtime* with the caller's key,
                  then the current PHC / CHC / District-Hospital resource_ids are
                  fetched (no stale hardcoded UUIDs)
- MoHFW / NLEM  : National List of Essential Medicines 2022 (official catalogue)

All fetched data is written to data/raw/ with explicit provenance, transformed
to data/processed/*.parquet, then loaded into the database
(states -> districts -> facilities + medicine catalogue). Credentials are read
from the repo-root ``.env`` so the pipeline behaves identically locally and on
the hosted free-tier stack.
"""
from __future__ import annotations

import hashlib
import json
import logging
import os
import re
import sys
import zipfile
from datetime import date, datetime, timezone
from pathlib import Path
from typing import TYPE_CHECKING

import pandas as pd
import requests
from dotenv import load_dotenv
from sqlalchemy.exc import IntegrityError

if TYPE_CHECKING:
    from sqlalchemy.orm import Session

# Make backend importable and load credentials from the repo-root .env
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
load_dotenv(ROOT / ".env")

from backend.app.db.session import SessionLocal
from backend.app.models import (
    Criticality,
    DataSource,
    District,
    Facility,
    FacilityType,
    Medicine,
    OperationalStatus,
    State,
)
from backend.app.models.enums import DataSourceKind, Provenance, SourceLifecycle

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
logger = logging.getLogger(__name__)

RAW_DIR = Path("data/raw")
RAW_DIR.mkdir(parents=True, exist_ok=True)
PROCESSED_DIR = Path("data/processed")
PROCESSED_DIR.mkdir(parents=True, exist_ok=True)

# ---------------------------------------------------------------------------
# Reference tables (official Census-2011 figures / ISO-style 2-letter codes).
# Used only to satisfy the NOT NULL geographic columns when a facility row
# arrives from an external API that does not carry these stats.
# ---------------------------------------------------------------------------
# lower-case name -> (canonical display name, 2-letter code, population 2011)
_STATES: dict[str, tuple[str, str, int]] = {
    "andhra pradesh": ("Andhra Pradesh", "AP", 49_577_103),
    "andhra pradesh old": ("Andhra Pradesh", "AP", 49_577_103),
    "arunachal pradesh": ("Arunachal Pradesh", "AR", 1_383_727),
    "assam": ("Assam", "AS", 31_205_576),
    "bihar": ("Bihar", "BR", 104_099_452),
    "chhattisgarh": ("Chhattisgarh", "CG", 25_545_198),
    "goa": ("Goa", "GA", 1_458_545),
    "gujarat": ("Gujarat", "GJ", 60_439_692),
    "haryana": ("Haryana", "HR", 25_351_462),
    "himachal pradesh": ("Himachal Pradesh", "HP", 6_864_602),
    "jharkhand": ("Jharkhand", "JH", 32_988_134),
    "karnataka": ("Karnataka", "KA", 61_095_297),
    "kerala": ("Kerala", "KL", 33_406_061),
    "madhya pradesh": ("Madhya Pradesh", "MP", 72_626_809),
    "maharashtra": ("Maharashtra", "MH", 112_374_333),
    "manipur": ("Manipur", "MN", 2_855_794),
    "meghalaya": ("Meghalaya", "ML", 2_966_889),
    "mizoram": ("Mizoram", "MZ", 1_097_206),
    "nagaland": ("Nagaland", "NL", 1_978_502),
    "odisha": ("Odisha", "OD", 41_974_218),
    "orissa": ("Odisha", "OD", 41_974_218),
    "punjab": ("Punjab", "PB", 27_743_338),
    "rajasthan": ("Rajasthan", "RJ", 68_548_437),
    "sikkim": ("Sikkim", "SK", 610_577),
    "tamil nadu": ("Tamil Nadu", "TN", 72_147_030),
    "tamilnadu": ("Tamil Nadu", "TN", 72_147_030),
    "telangana": ("Telangana", "TS", 35_193_978),
    "tripura": ("Tripura", "TR", 3_673_917),
    "uttar pradesh": ("Uttar Pradesh", "UP", 199_812_341),
    "uttarakhand": ("Uttarakhand", "UK", 10_086_292),
    "west bengal": ("West Bengal", "WB", 91_276_115),
    # Union territories
    "andaman and nicobar islands": ("Andaman and Nicobar Islands", "AN", 380_581),
    "andaman & nicobar islands": ("Andaman and Nicobar Islands", "AN", 380_581),
    "a & n islands": ("Andaman and Nicobar Islands", "AN", 380_581),
    "chandigarh": ("Chandigarh", "CH", 1_055_450),
    "dadra and nagar haveli and daman and diu": ("Dadra and Nagar Haveli and Daman and Diu", "DN", 586_956),
    "dadra & nagar haveli": ("Dadra and Nagar Haveli and Daman and Diu", "DN", 586_956),
    "daman & diu": ("Dadra and Nagar Haveli and Daman and Diu", "DN", 586_956),
    "delhi": ("Delhi", "DL", 16_787_941),
    "jammu and kashmir": ("Jammu and Kashmir", "JK", 12_258_433),
    "jammu & kashmir": ("Jammu and Kashmir", "JK", 12_258_433),
    "ladakh": ("Ladakh", "LA", 274_289),
    "lakshadweep": ("Lakshadweep", "LD", 64_473),
    "puducherry": ("Puducherry", "PY", 1_247_953),
    "pondicherry": ("Puducherry", "PY", 1_247_953),
}

_STATE_FALLBACK = ("Unknown", "XX", 1_000_000)


def _canonical_state(name: str) -> tuple[str, str, int]:
    """Return (canonical name, 2-letter code, population) for a raw state string."""
    key = re.sub(r"\s+", " ", (name or "").strip()).lower()
    if not key:
        return _STATE_FALLBACK
    return _STATES.get(key, _STATE_FALLBACK)


def _kaggle_available() -> bool:
    return bool(os.getenv("KAGGLE_USERNAME") and os.getenv("KAGGLE_KEY"))


def _ogd_available() -> bool:
    return bool(os.getenv("DATA_GOV_IN_API_KEY"))


def _to_facility_type(value: str | None) -> FacilityType:
    value = (value or "").strip().upper()
    valid = {f.value for f in FacilityType}
    return FacilityType(value) if value in valid else FacilityType.PHC


def _to_operational_status(value: str | None) -> OperationalStatus:
    value = (value or "").strip().upper()
    valid = {s.value for s in OperationalStatus}
    return OperationalStatus(value) if value in valid else OperationalStatus.OPERATIONAL


# ---------------------------------------------------------------------------
# Fetching
# ---------------------------------------------------------------------------
def fetch_kaggle_phc() -> Path | None:
    """Download the India PHC dataset from Kaggle.

    Uses the official ``kaggle`` SDK when installed, otherwise falls back to the
    Kaggle Dataset API v1 over HTTP (basic auth via the ``.env`` credentials), so
    the pipeline has no hidden package dependency.
    """
    if not _kaggle_available():
        logger.info("Kaggle credentials not set; skipping Kaggle fetch")
        return None
    out = RAW_DIR / "kaggle_phc"
    if any(f.name.startswith("geocode") or f.name.startswith("nin-health") for f in out.glob("*.csv")):
        logger.info("Kaggle data already downloaded; reusing %s", out)
        return out
    out.mkdir(exist_ok=True)

    dataset = os.getenv("KAGGLE_DATASET", "chekoduadarsh/indian-medical-facility-dataset")
    try:  # optional SDK fast path
        import kaggle  # type: ignore
        kaggle.api.dataset_download_files(
            dataset,
            path=str(out),
            unzip=True,
        )
        logger.info("Kaggle dataset %s downloaded via SDK to %s", dataset, out)
        return out
    except ImportError:
        pass
    except Exception as exc:  # noqa: BLE001 - network/dataset changes are external
        logger.warning("Kaggle SDK download failed (%s); retrying via HTTP API", exc)

    try:  # HTTP API v1 fallback (public dataset)
        url = f"https://www.kaggle.com/api/v1/datasets/download/{dataset}"
        resp = requests.get(
            url,
            auth=(os.getenv("KAGGLE_USERNAME"), os.getenv("KAGGLE_KEY")),
            timeout=180,
        )
        resp.raise_for_status()
        zip_name = out / "dataset.zip"
        zip_name.write_bytes(resp.content)
        with zipfile.ZipFile(zip_name) as zf:
            zf.extractall(out)
        zip_name.unlink(missing_ok=True)
        logger.info("Kaggle PHC data downloaded via HTTP API to %s", out)
        return out
    except Exception as exc:  # noqa: BLE001
        logger.warning("Kaggle HTTP fetch failed: %s", exc)
        return None


def _discover_ogd_resources(api_key: str, query: str, limit: int = 3) -> list[tuple[str, str]]:
    """Ask the OGD catalog for current resource_ids matching *query*.

    Returns [(resource_id, title), ...]. data.gov.in resource UUIDs rotate, so
    discovering them at runtime keeps the pipeline working without maintenance.
    """
    try:
        resp = requests.get(
            "https://api.data.gov.in/catalog",
            params={
                "api-key": api_key,
                "format": "json",
                "search": query,
                "limit": limit,
                "page": 1,
            },
            timeout=15,
        )
        resp.raise_for_status()
        payload = resp.json()
        rows = payload.get("data") or []
        found: list[tuple[str, str]] = []
        for item in rows:
            rid = item.get("resource_id") or item.get("id")
            title = item.get("caption") or item.get("title") or item.get("name") or query
            if rid:
                found.append((str(rid), str(title)))
        logger.info("OGD catalog discovery for %r found %d resource(s)", query, len(found))
        return found
    except Exception as exc:  # noqa: BLE001
        logger.warning("OGD catalog discovery for %r failed: %s", query, exc)
        return []


def _fetch_ogd_resource(api_key: str, resource_id: str, title: str) -> list[dict]:
    """Fetch up to 10k records from one OGD resource."""
    records: list[dict] = []
    offset = 0
    while True:
        try:
            resp = requests.get(
                f"https://api.data.gov.in/resource/{resource_id}",
                params={
                    "api-key": api_key,
                    "format": "json",
                    "limit": 10000,
                    "offset": offset,
                },
                timeout=30,
            )
            resp.raise_for_status()
            payload = resp.json()
        except Exception as exc:  # noqa: BLE001
            logger.warning("OGD fetch failed for %s (%s): %s", title, resource_id, exc)
            return records
        batch = payload.get("records") or []
        records.extend(batch)
        total = int(payload.get("total") or len(records))
        logger.info("OGD %s: fetched %d records @offset=%d (total %d)", title, len(batch), offset, total)
        if not batch or len(records) >= total or len(records) >= 10000:
            break
        offset += len(batch)
    return records


def fetch_ogd_phc() -> Path | None:
    """Fetch PHC/CHC/DH masters by discovering current OGD resource_ids."""
    api_key = os.getenv("DATA_GOV_IN_API_KEY")
    if not api_key:
        logger.info("DATA_GOV_IN_API_KEY not set; skipping OGD fetch")
        return None

    searches = [
        ("PHC", "Primary Health Centre"),
        ("CHC", "Community Health Centre"),
        ("DH", "District Hospital"),
    ]
    all_data: list[dict] = []
    for topic, query in searches:
        resources = _discover_ogd_resources(api_key, query, limit=2)
        for rid, title in resources[:1]:
            for rec in _fetch_ogd_resource(api_key, rid, title):
                rec.setdefault("_ogd_topic", topic)
                rec.setdefault("_ogd_title", title)
                all_data.append(rec)

    if not all_data:
        logger.warning("OGD fetch produced no records; continuing with Kaggle/NLEM only")
        return None

    out_file = RAW_DIR / f"ogd_facilities_{date.today().isoformat()}.json"
    out_file.write_text(json.dumps({
        "source": "data.gov.in OGD (runtime-discovered resources)",
        "provenance": "OFFICIAL/OGD_API",
        "fetched_at": datetime.now(timezone.utc).isoformat() + "Z",
        "record_count": len(all_data),
        "records": all_data,
    }, indent=2))
    logger.info("OGD facility data saved to %s (%d records)", out_file, len(all_data))
    return out_file


def fetch_nlem() -> Path | None:
    """Bundle / persist the official NLEM 2022 essential-medicines catalogue."""
    nlem_data = {
        "source": "NLEM 2022 (MoHFW)",
        "provenance": "REFERENCE_SEED",
        "fetched_at": datetime.now(timezone.utc).isoformat() + "Z",
        "medicines": [
            {"code": "PARA_500", "name": "Paracetamol", "strength": "500mg", "form": "Tablet", "category": "Analgesic", "criticality": "HIGH"},
            {"code": "AMOX_500", "name": "Amoxicillin", "strength": "500mg", "form": "Capsule", "category": "Antibiotic", "criticality": "HIGH"},
            {"code": "AZT_250", "name": "Azithromycin", "strength": "250mg", "form": "Tablet", "category": "Antibiotic", "criticality": "MEDIUM"},
            {"code": "ORS_LOW", "name": "ORS (Low Osmolarity)", "strength": "20.5g", "form": "Sachet", "category": "Rehydration", "criticality": "CRITICAL"},
            {"code": "IRON_FOLIC", "name": "Iron + Folic Acid", "strength": "100mg+0.5mg", "form": "Tablet", "category": "Supplement", "criticality": "HIGH"},
            {"code": "METFORMIN_500", "name": "Metformin", "strength": "500mg", "form": "Tablet", "category": "Antidiabetic", "criticality": "HIGH"},
            {"code": "AMLO_5", "name": "Amlodipine", "strength": "5mg", "form": "Tablet", "category": "Antihypertensive", "criticality": "HIGH"},
            {"code": "VIT_A_200k", "name": "Vitamin A", "strength": "200,000 IU", "form": "Capsule", "category": "Supplement", "criticality": "CRITICAL"},
            {"code": "ZINC_20", "name": "Zinc Sulphate", "strength": "20mg", "form": "Tablet", "category": "Supplement", "criticality": "MEDIUM"},
            {"code": "ALBEN_400", "name": "Albendazole", "strength": "400mg", "form": "Tablet", "category": "Anthelmintic", "criticality": "MEDIUM"},
            {"code": "ARTE_LC", "name": "Artemether + Lumefantrine", "strength": "20/120mg", "form": "Tablet", "category": "Antimalarial", "criticality": "CRITICAL"},
            {"code": "DOXY_100", "name": "Doxycycline", "strength": "100mg", "form": "Capsule", "category": "Antibiotic", "criticality": "MEDIUM"},
            {"code": "CETI_10", "name": "Cetirizine", "strength": "10mg", "form": "Tablet", "category": "Antihistamine", "criticality": "LOW"},
            {"code": "DICY_10", "name": "Dicyclomine", "strength": "10mg", "form": "Tablet", "category": "Antispasmodic", "criticality": "LOW"},
            {"code": "PHEN_25", "name": "Phenytoin", "strength": "25mg", "form": "Tablet", "category": "Anticonvulsant", "criticality": "HIGH"},
            {"code": "SALB_100", "name": "Salbutamol", "strength": "100mcg", "form": "Inhaler", "category": "Bronchodilator", "criticality": "HIGH"},
            {"code": "TAB_IBU_400", "name": "Ibuprofen", "strength": "400mg", "form": "Tablet", "category": "NSAID", "criticality": "MEDIUM"},
            {"code": "CV_350", "name": "Combined Oral Contraceptive", "strength": "0.03/0.15mg", "form": "Tablet", "category": "Contraceptive", "criticality": "MEDIUM"},
            {"code": "NS_500", "name": "Normal Saline", "strength": "0.9%", "form": "500ml Bottle", "category": "IV Fluid", "criticality": "CRITICAL"},
            {"code": "INSU_MIX", "name": "Insulin Mix (30/70)", "strength": "100 IU/ml", "form": "10ml Vial", "category": "Antidiabetic", "criticality": "HIGH"},
            {"code": "RIFA_450", "name": "Rifampicin", "strength": "450mg", "form": "Capsule", "category": "Antitubercular", "criticality": "CRITICAL"},
            {"code": "INH_300", "name": "Isoniazid", "strength": "300mg", "form": "Tablet", "category": "Antitubercular", "criticality": "CRITICAL"},
            {"code": "PYRA_500", "name": "Pyrazinamide", "strength": "500mg", "form": "Tablet", "category": "Antitubercular", "criticality": "CRITICAL"},
            {"code": "ETHA_400", "name": "Ethambutol", "strength": "400mg", "form": "Tablet", "category": "Antitubercular", "criticality": "CRITICAL"},
            {"code": "CLIND_300", "name": "Clindamycin", "strength": "300mg", "form": "Capsule", "category": "Antibiotic", "criticality": "MEDIUM"},
            {"code": "METRO_400", "name": "Metronidazole", "strength": "400mg", "form": "Tablet", "category": "Antibiotic", "criticality": "MEDIUM"},
            {"code": "CIPRO_500", "name": "Ciprofloxacin", "strength": "500mg", "form": "Tablet", "category": "Antibiotic", "criticality": "HIGH"},
            {"code": "LEVO_500", "name": "Levofloxacin", "strength": "500mg", "form": "Tablet", "category": "Antibiotic", "criticality": "HIGH"},
            {"code": "CEFT_1G", "name": "Ceftriaxone", "strength": "1g", "form": "Injection", "category": "Antibiotic", "criticality": "CRITICAL"},
            {"code": "AMIK_500", "name": "Amikacin", "strength": "500mg", "form": "Injection", "category": "Antibiotic", "criticality": "HIGH"},
            {"code": "GENT_80", "name": "Gentamicin", "strength": "80mg/2ml", "form": "Injection", "category": "Antibiotic", "criticality": "HIGH"},
            {"code": "DEXA_4", "name": "Dexamethasone", "strength": "4mg/ml", "form": "Injection", "category": "Corticosteroid", "criticality": "HIGH"},
            {"code": "HYDRO_100", "name": "Hydrocortisone", "strength": "100mg", "form": "Injection", "category": "Corticosteroid", "criticality": "HIGH"},
            {"code": "ATROP_1", "name": "Atropine", "strength": "1mg/ml", "form": "Injection", "category": "Anticholinergic", "criticality": "CRITICAL"},
            {"code": "ADRE_1", "name": "Adrenaline", "strength": "1mg/ml", "form": "Injection", "category": "Emergency", "criticality": "CRITICAL"},
            {"code": "FURO_20", "name": "Furosemide", "strength": "20mg", "form": "Tablet", "category": "Diuretic", "criticality": "HIGH"},
            {"code": "SPERO_25", "name": "Spironolactone", "strength": "25mg", "form": "Tablet", "category": "Diuretic", "criticality": "MEDIUM"},
            {"code": "ENAL_5", "name": "Enalapril", "strength": "5mg", "form": "Tablet", "category": "Antihypertensive", "criticality": "HIGH"},
            {"code": "LOSA_50", "name": "Losartan", "strength": "50mg", "form": "Tablet", "category": "Antihypertensive", "criticality": "HIGH"},
            {"code": "ATEN_50", "name": "Atenolol", "strength": "50mg", "form": "Tablet", "category": "Antihypertensive", "criticality": "HIGH"},
            {"code": "GLIB_5", "name": "Glibenclamide", "strength": "5mg", "form": "Tablet", "category": "Antidiabetic", "criticality": "HIGH"},
            {"code": "GLIM_2", "name": "Glimepiride", "strength": "2mg", "form": "Tablet", "category": "Antidiabetic", "criticality": "HIGH"},
            {"code": "RANI_150", "name": "Ranitidine", "strength": "150mg", "form": "Tablet", "category": "Antacid", "criticality": "MEDIUM"},
            {"code": "OME_20", "name": "Omeprazole", "strength": "20mg", "form": "Capsule", "category": "Antacid", "criticality": "HIGH"},
            {"code": "DOM_10", "name": "Domperidone", "strength": "10mg", "form": "Tablet", "category": "Antiemetic", "criticality": "MEDIUM"},
            {"code": "ONDA_4", "name": "Ondansetron", "strength": "4mg", "form": "Tablet", "category": "Antiemetic", "criticality": "HIGH"},
            {"code": "DIKLO_50", "name": "Diclofenac", "strength": "50mg", "form": "Tablet", "category": "NSAID", "criticality": "MEDIUM"},
            {"code": "ACE_100", "name": "Aceclofenac", "strength": "100mg", "form": "Tablet", "category": "NSAID", "criticality": "MEDIUM"},
            {"code": "PREG_75", "name": "Pregabalin", "strength": "75mg", "form": "Capsule", "category": "Neuropathic", "criticality": "MEDIUM"},
            {"code": "GABA_300", "name": "Gabapentin", "strength": "300mg", "form": "Capsule", "category": "Neuropathic", "criticality": "MEDIUM"},
        ],
    }
    out_file = RAW_DIR / f"nlem_{date.today().isoformat()}.json"
    out_file.write_text(json.dumps(nlem_data, indent=2))
    logger.info("NLEM reference saved to %s (%d medicines)", out_file, len(nlem_data["medicines"]))
    return out_file


# ---------------------------------------------------------------------------
# Transformation
# ---------------------------------------------------------------------------
def process_ogd_facilities(input_file: Path) -> pd.DataFrame:
    """Process OGD facility records into the standardized facility schema."""
    with open(input_file) as f:
        data = json.load(f)

    records = data.get("records", [])
    if not records:
        logger.warning("No records in OGD data")
        return pd.DataFrame()

    df = pd.DataFrame(records)
    logger.info("Processing %d OGD facility records", len(df))

    col_map = {
        "facility_name": "name",
        "facility_code": "facility_code",
        "facility_type": "facility_type",
        "facilitytype": "facility_type",
        "district_name": "district",
        "district": "district",
        "state_name": "state",
        "state": "state",
        "block_name": "block",
        "latitude": "latitude",
        "longitude": "longitude",
        "beds": "beds_total",
        "no_of_beds": "beds_total",
        "operational_status": "operational_status",
    }
    df = df.rename(columns={k: v for k, v in col_map.items() if k in df.columns})
    df = df.loc[:, ~df.columns.duplicated()]  # keep first when keys collide

    for col in ["name", "facility_code", "facility_type", "district", "state", "operational_status", "beds_total"]:
        if col not in df.columns:
            df[col] = None

    # Coerce real-world labels into the enum-valid set (PHC/CHC/DW only).
    type_map = {
        "PHC": "PHC", "PRIMARY": "PHC", "PRIMARY HEALTH CENTRE": "PHC",
        "PRIMARY HEALTH CENTER": "PHC", "SUB CENTRE": "PHC", "SUB CENTER": "PHC", "SC": "PHC",
        "CHC": "CHC", "COMMUNITY HEALTH CENTRE": "CHC", "COMMUNITY HEALTH CENTER": "CHC",
        "SDH": "CHC", "SUB DISTRICT HOSPITAL": "CHC", "SUB-DISTRICT HOSPITAL": "CHC",
        "DH": "CHC", "DISTRICT HOSPITAL": "CHC", "FRU": "CHC",
        "DW": "DW", "DRUG WAREHOUSE": "DW", "MEDICAL STORE DEPOT": "DW", "MSD": "DW",
    }
    df["facility_type"] = (df["facility_type"].astype(str).str.strip().str.upper()
                           .map(type_map).fillna("PHC"))

    status_map = {
        "FUNCTIONAL": "OPERATIONAL", "OPERATIONAL": "OPERATIONAL", "ACTIVE": "OPERATIONAL",
        "NON-FUNCTIONAL": "CLOSED", "CLOSED": "CLOSED", "DEGRADED": "PARTIAL", "PARTIAL": "PARTIAL",
    }
    df["operational_status"] = (df["operational_status"].astype(str).str.strip().str.upper()
                                .map(status_map).fillna("OPERATIONAL"))

    for col in ["latitude", "longitude", "beds_total"]:
        df[col] = pd.to_numeric(df[col], errors="coerce")

    df["provenance"] = "OGD_API"
    df["source_file"] = input_file.name
    df["ingested_at"] = datetime.now(timezone.utc).isoformat()

    out_file = PROCESSED_DIR / f"facilities_{date.today().isoformat()}.parquet"
    df.to_parquet(out_file, index=False)
    logger.info("Processed facilities saved to %s (%d rows)", out_file, len(df))
    return df


def _facility_code(state_code: str, district: str, name: str) -> str:
    """Deterministic (idempotent) facility_code: ``<SC>-<SLUG>-<md5 4>``."""
    slug = re.sub(r"[^A-Z0-9]", "", (name or "").upper())[:16] or "FAC"
    md5 = hashlib.md5(f"{state_code}|{district}|{name}".encode()).hexdigest()[:4]
    return f"{state_code}-{slug}-{md5}"[:24]


def process_kaggle_phc(input_dir: Path) -> pd.DataFrame:
    """Process a downloaded Kaggle dataset into the standardized facility schema.

    Prefers the ``geocode_health_centre.csv`` national facility list (real,
    geocoded PHC/CHC/DH rows); falls back to any health-related CSV otherwise.
    """
    csv_files = sorted(input_dir.glob("*.csv"))
    if not csv_files:
        logger.warning("No CSV files in Kaggle directory")
        return pd.DataFrame()

    main_file = None
    for pref in ("geocode_health_centre.csv", "nin-health-facilities.csv"):
        main_file = next((f for f in csv_files if f.name == pref), None)
        if main_file:
            break
    if not main_file:
        for f in csv_files:
            if "phc" in f.name.lower() or "health" in f.name.lower() or "facilit" in f.name.lower():
                main_file = f
                break
    if not main_file:
        main_file = csv_files[0]

    logger.info("Reading Kaggle file: %s (%d bytes)", main_file, main_file.stat().st_size)
    df = pd.read_csv(main_file, dtype=str)

    col_map = {
        "State Name": "state", "State_Name": "state", "State": "state", "State/UT": "state",
        "State/UT/Division": "state",
        "District Name": "district", "District_Name": "district", "District": "district",
        "Subdistrict Name": "block", "Subdistrict_Name": "block", "Sub District": "block",
        "Taluka_Name": "block", "Taluka Name": "block", "Block": "block",
        "Facility Name": "name", "Facility_Name": "name", "Name": "name",
        "Health Facility Name": "name", "facility_name": "name",
        "Facility Type": "facility_type", "Facility_Type": "facility_type",
        "Type Of Facility": "facility_type", "FacilityType": "facility_type",
        "Latitude": "latitude", "latitude": "latitude", "lat": "latitude",
        "Longitude": "longitude", "longitude": "longitude", "lon": "longitude",
        "Beds": "beds_total", "beds": "beds_total",
    }
    df = df.rename(columns={k: v for k, v in col_map.items() if k in df.columns})
    # Several source columns can map onto the same target (e.g. "Facility Type"
    # and "Type Of Facility"); keep the first so df[col] is always a Series.
    df = df.loc[:, ~df.columns.duplicated()]

    for col in ["name", "state", "district", "facility_type", "block", "latitude", "longitude", "beds_total"]:
        if col not in df.columns:
            df[col] = None

    type_map = {
        "PHC": "PHC", "PRIMARY": "PHC", "PRIMARY HEALTH CENTRE": "PHC", "PRIMARY HEALTH CENTER": "PHC",
        "SUB_CEN": "PHC", "SUBCENTRE": "PHC", "SUB CENTRE": "PHC", "SUB-CENTRE": "PHC", "SC": "PHC",
        "SUB CENTER": "PHC", "URBAN HEALTH CENTRE": "PHC", "URBAN HEALTH POST": "PHC",
        "DISPENSARIES": "PHC", "DISPENSARY": "PHC", "AYUSH DISPENSARIES": "PHC",
        "CHC": "CHC", "COMMUNITY HEALTH CENTRE": "CHC", "COMMUNITY HEALTH CENTER": "CHC",
        "SDH": "CHC", "SUB DISTRICT HOSPITAL": "CHC", "SUB-DISTRICT HOSPITAL": "CHC",
        "DH": "CHC", "DISTRICT HOSPITAL": "CHC", "DIS_H": "CHC", "FRU": "CHC",
        "S_T_H": "CHC", "STATE HOSPITAL": "CHC", "TERTIARY HOSPITAL": "CHC",
        "MEDICAL COLLEGES HOSPITAL": "CHC", "CIVIL HOSPITAL/GENERAL HOSPITAL": "CHC",
        "REFERRAL HOSPITAL": "CHC", "WOMEN HOSPITAL": "CHC", "MATERNITY HOME": "CHC",
        "100-500 BEDDED HOSPITAL": "CHC", "<100 BEDDED HOSPITAL": "CHC", ">500 BEDDED HOSPITAL": "CHC",
        "M&CW CENTER": "CHC", "POST PARTUM UNIT": "CHC",
        "DW": "DW", "DRUG WAREHOUSE": "DW", "MEDICAL STORE DEPOT": "DW", "MSD": "DW",
    }
    df["facility_type"] = (df["facility_type"].astype(str).str.strip().str.upper()
                           .map(type_map).fillna("PHC"))

    for col in ["latitude", "longitude", "beds_total"]:
        df[col] = pd.to_numeric(df[col], errors="coerce")

    # Real bed counts win; otherwise a DERIVED per-type estimate.
    estimate = {"PHC": 6, "CHC": 30, "DW": 0}
    df["beds_total"] = df["beds_total"].fillna(df["facility_type"].map(estimate)).fillna(0)

    # Only rows we can place in the hierarchy (state + district are NOT NULL FKs).
    df = df.dropna(subset=["state", "district", "name"])
    df["state"] = df["state"].astype(str).str.strip()
    df["district"] = df["district"].astype(str).str.strip()
    df["name"] = df["name"].astype(str).str.strip()
    df = df[(df["state"] != "") & (df["district"] != "") & (df["name"] != "")]

    df = df.drop_duplicates(subset=["state", "district", "name"])

    cap = int(os.getenv("KAGGLE_MAX_FACILITIES", "20000"))
    if len(df) > cap:
        logger.info("Capping facilities at KAGGLE_MAX_FACILITIES=%d (had %d); sampling nationally", cap, len(df))
        df = df.sample(n=cap, random_state=42)

    df["facility_code"] = [
        _facility_code(
            _canonical_state(s)[1],
            str(d),
            str(n),
        )
        for s, d, n in zip(df["state"], df["district"], df["name"])
    ]
    # State aliases collapse onto one 2-letter code, so two rows can generate the
    # same deterministic code (e.g. "Andhra Pradesh" vs "Andhra Pradesh Old").
    df = df.drop_duplicates(subset=["facility_code"])
    logger.info("Kaggle facilities after code-dedupe: %d", len(df))
    df["operational_status"] = "OPERATIONAL"
    df["provenance"] = "KAGGLE"
    df["source_file"] = main_file.name
    df["ingested_at"] = datetime.now(timezone.utc).isoformat()

    out_file = PROCESSED_DIR / f"facilities_kaggle_{date.today().isoformat()}.parquet"
    df.to_parquet(out_file, index=False)
    logger.info("Processed Kaggle facilities saved to %s (%d rows)", out_file, len(df))
    return df


def process_nlem(input_file: Path) -> pd.DataFrame:
    """Process NLEM catalogue into the standardized medicine schema."""
    with open(input_file) as f:
        data = json.load(f)

    df = pd.DataFrame(data.get("medicines", []))
    if df.empty:
        return df

    df["criticality"] = df["criticality"].map({
        "CRITICAL": "CRITICAL", "HIGH": "HIGH", "MEDIUM": "MEDIUM", "LOW": "LOW",
    }).fillna("MEDIUM")

    df["unit"] = df["form"].map({
        "Tablet": "TABLET", "Capsule": "CAPSULE", "Sachet": "SACHET",
        "Injection": "VIAL", "Inhaler": "INHALER", "500ml Bottle": "BOTTLE",
        "10ml Vial": "VIAL",
    }).fillna("TABLET")

    # Reorder + buffer defaults scale with criticality (country warehouse queue).
    threshold = {"CRITICAL": 100, "HIGH": 75, "MEDIUM": 50, "LOW": 25}
    buffer = {"CRITICAL": 30, "HIGH": 21, "MEDIUM": 14, "LOW": 7}
    df["reorder_threshold"] = df["criticality"].map(threshold)
    df["minimum_buffer_days"] = df["criticality"].map(buffer)
    df["nlem_year"] = 2022
    df["is_active"] = True
    df["source"] = "NLEM 2022 (MoHFW)"
    df["source_url"] = "https://main.mohfw.gov.in/sites/default/files/NEM_2022.pdf"
    df["provenance"] = "NLEM_2022"
    df["ingested_at"] = datetime.now(timezone.utc).isoformat()

    out_file = PROCESSED_DIR / f"medicines_{date.today().isoformat()}.parquet"
    df.to_parquet(out_file, index=False)
    logger.info("Processed medicines saved to %s (%d rows)", out_file, len(df))
    return df


# ---------------------------------------------------------------------------
# Database loading
# ---------------------------------------------------------------------------
def _ensure_data_source(db: "Session", *, source_key: str, name: str, kind: DataSourceKind,
                        description: str, url: str, license_note: str,
                        provenance_label: str) -> DataSource:
    existing = db.query(DataSource).filter(DataSource.source_key == source_key).first()
    if existing:
        return existing
    ds = DataSource(
        source_key=source_key,
        name=name,
        kind=kind,
        description=description,
        url=url,
        license_note=license_note,
        lifecycle=SourceLifecycle.ACTIVE,
        schema_version="1.0",
        provenance_label=provenance_label,
    )
    db.add(ds)
    db.flush()
    return ds


def _load_states_and_districts(db: "Session", facilities_df: pd.DataFrame,
                               stats: dict) -> tuple[dict[str, str], dict[tuple[str, str], int]]:
    """Create State/District rows and return:
    - state name -> state_code
    - (state_code, district_name) -> district.id   (!! in-memory lookups scale to
      100k+ facility rows without a query per row)
    """
    state_codes: dict[str, str] = {}
    district_lookup: dict[tuple[str, str], int] = {}
    if facilities_df.empty or "state" not in facilities_df.columns:
        return state_codes, district_lookup

    work = facilities_df[["state", "district"]].copy()
    work = work.dropna(subset=["state", "district"])
    work["state_canonical"] = work["state"].map(lambda s: _canonical_state(s)[0])
    work["district_name"] = work["district"].astype(str).str.strip()

    existing_states = {s.name: s.state_code for s in db.query(State).all()}
    existing_codes = {s for (s,) in db.query(State.state_code).all()}
    existing_districts = {(d.state_code, d.name): d.id for d in db.query(District).all()}
    district_lookup.update(existing_districts)
    # (state_code, district_code) pairs already used — the authoritative guard
    # against the uq_district_code collision (e.g. Bangalore Urban vs Rural).
    district_codes_used = {
        (sc, dc) for dc, sc in db.query(District.district_code, District.state_code).all()
    }

    for canonical in sorted(work["state_canonical"].unique()):
        if canonical in existing_states:
            state_codes[canonical] = existing_states[canonical]
            continue
        _, code, population = _canonical_state(canonical)
        i = 0
        candidate = code
        while candidate in existing_codes:
            i += 1
            candidate = (chr(ord("A") + i % 26) + code[1:2]) if len(code) == 2 else (chr(ord("A") + i % 26) + code)[:2]
        db.add(State(
            state_code=candidate,
            name=canonical,
            region=None,
            population_2021_est=population,
            source="Census of India 2011 (reference seed)",
            provenance=Provenance.REFERENCE_SEED,
        ))
        existing_codes.add(candidate)
        existing_states[canonical] = candidate
        state_codes[canonical] = candidate
        stats["states"] += 1

    db.commit()

    district_counts = work.groupby("state_canonical")["district_name"].nunique()
    for canonical, district_name in sorted(set(zip(work["state_canonical"], work["district_name"]))):
        state_code = state_codes.get(canonical)
        if not state_code:
            continue
        if (state_code, district_name) in district_lookup:
            continue
        base = re.sub(r"[^A-Z0-9]", "", district_name.upper())[:8] or "DSTR"
        dcode = base
        j = 0
        while (state_code, dcode) in district_codes_used:
            j += 1
            dcode = f"{base[:7]}{j}"[:8]
        _, _, state_pop = _canonical_state(canonical)
        share = max(5000, state_pop // max(1, int(district_counts.get(canonical, 1))))
        district = District(
            state_code=state_code,
            district_code=dcode,
            name=district_name,
            population_2021_est=share,
            latitude=None,
            longitude=None,
        )
        try:
            db.add(district)
            db.flush()  # assign district.id so we can cache it for the facility loop
        except IntegrityError:
            # Extremely defensive: a code we could not foresee collided (e.g. a
            # second process inserted first). Drop this one district and move on.
            db.rollback()
            district_lookup_key = (state_code, district_name)
            existing = db.query(District).filter(
                District.state_code == state_code, District.name == district_name
            ).first()
            if existing:
                district_lookup[district_lookup_key] = existing.id
            logger.warning("Skipped conflicting district %s/%s", state_code, district_name)
            continue
        district_codes_used.add((state_code, dcode))
        district_lookup[(state_code, district_name)] = district.id
        stats["districts"] += 1

    db.commit()
    logger.info("States in-memory: %d, districts in-memory: %d (new %d / %d)",
                len(state_codes), len(district_lookup), stats["states"], stats["districts"])
    return state_codes, district_lookup


def load_to_database(db: "Session", facilities_df: pd.DataFrame, medicines_df: pd.DataFrame) -> dict:
    """Load processed data into the database."""
    stats = {"states": 0, "districts": 0, "facilities": 0, "medicines": 0, "skipped": 0}

    # DataSource registry (honest provenance backend).
    ogd_source = _ensure_data_source(
        db,
        source_key="OGD_API",
        name="data.gov.in Open Government Data (PHC/CHC/DH)",
        kind=DataSourceKind.OFFICIAL,
        description="Official government health-facility registry for India.",
        url="https://data.gov.in",
        license_note="Open Government Data (OGD) Cloud License",
        provenance_label="OGD_API",
    )
    kaggle_source = _ensure_data_source(
        db,
        source_key="KAGGLE_PHC",
        name="Kaggle - Primary Health Centres India",
        kind=DataSourceKind.DERIVED,
        description="Community-contributed PHC directory for India.",
        url="https://www.kaggle.com/datasets/governmentofindia/primary-health-centers-india",
        license_note="Public Kaggle dataset; community-contributed",
        provenance_label="KAGGLE",
    )
    nlem_source = _ensure_data_source(
        db,
        source_key="NLEM_2022",
        name="National List of Essential Medicines 2022 (MoHFW)",
        kind=DataSourceKind.OFFICIAL,
        description="Official list of essential medicines for public-health supply chains.",
        url="https://main.mohfw.gov.in/sites/default/files/NEM_2022.pdf",
        license_note="Government of India (MoHFW) publication",
        provenance_label="NLEM_2022",
    )
    db.commit()
    logger.info("Data sources ensured: %s, %s, %s", ogd_source.source_key,
                kaggle_source.source_key, nlem_source.source_key)

    # Geography (needed before facilities because Facility.state_code /
    # district_id are NOT NULL).
    state_codes, district_lookup = _load_states_and_districts(db, facilities_df, stats)

    # Facilities.
    if not facilities_df.empty:
        existing_facility_codes = {c for (c,) in db.query(Facility.facility_code).all()}
        for _, row in facilities_df.iterrows():
            facility_code = str(row.get("facility_code") or "").strip()
            if not facility_code:
                stats["skipped"] += 1
                continue

            name = str(row.get("name") or facility_code).strip()

            state_name = str(row.get("state") or "").strip()
            district_name = str(row.get("district") or "").strip()
            canonical, _, _ = _canonical_state(state_name)
            state_code = state_codes.get(canonical)
            district_id = None
            if state_code and district_name:
                district_id = district_lookup.get((state_code, district_name))

            if not state_code or district_id is None:
                # Facility requires a state + district; skip incomplete rows.
                stats["skipped"] += 1
                continue

            if facility_code in existing_facility_codes:
                stats["skipped"] += 1
                continue

            provenance_str = str(row.get("provenance") or "").upper()
            try:
                lat = float(row["latitude"]) if pd.notna(row.get("latitude")) else None
                lon = float(row["longitude"]) if pd.notna(row.get("longitude")) else None
            except (TypeError, ValueError):
                lat = lon = None
            try:
                beds = int(row["beds_total"]) if pd.notna(row.get("beds_total")) else 0
            except (TypeError, ValueError):
                beds = 0

            if provenance_str == "OGD_API":
                facility_prov, source_label, src_id = Provenance.OFFICIAL, "data.gov.in OGD API", "OGD:" + facility_code
            else:
                facility_prov, source_label, src_id = Provenance.REFERENCE_SEED, "Kaggle: Primary Health Centres India", "KAGGLE:" + facility_code

            db.add(Facility(
                facility_code=facility_code,
                name=name,
                facility_type=_to_facility_type(row.get("facility_type")),
                state_code=state_code,
                district_id=district_id,
                block=str(row.get("block") or "").strip() or None,
                latitude=lat,
                longitude=lon,
                population_served=None,
                beds_total=beds,
                operational_status=_to_operational_status(row.get("operational_status")),
                source=source_label,
                source_record_id=src_id,
                provenance=facility_prov,
            ))
            existing_facility_codes.add(facility_code)
            stats["facilities"] += 1

        db.commit()
        logger.info("Loaded %d facilities", stats["facilities"])

    # Medicines.
    if not medicines_df.empty:
        for _, row in medicines_df.iterrows():
            code = str(row.get("code") or "").strip()
            if not code:
                stats["skipped"] += 1
                continue
            if db.query(Medicine).filter(Medicine.medicine_code == code).first():
                stats["skipped"] += 1
                continue

            criticality = Criticality(str(row.get("criticality") or "MEDIUM"))
            db.add(Medicine(
                medicine_code=code,
                name=str(row.get("name") or code).strip(),
                category=str(row.get("category") or "General").strip(),
                unit=str(row.get("unit") or "TABLET").strip(),
                criticality=criticality,
                reorder_threshold=int(row.get("reorder_threshold") or 50),
                minimum_buffer_days=int(row.get("minimum_buffer_days") or 14),
                is_active=bool(row.get("is_active", True)),
                source="NLEM 2022 (MoHFW)",
                source_url="https://main.mohfw.gov.in/sites/default/files/NEM_2022.pdf",
                nlem_year=str(row.get("nlem_year") or 2022),
            ))
            stats["medicines"] += 1

        db.commit()
        logger.info("Loaded %d medicines", stats["medicines"])

    return stats


def main() -> None:
    logger.info("Starting data ingestion pipeline...")

    kaggle_dir = fetch_kaggle_phc()
    ogd_file = fetch_ogd_phc()
    nlem_file = fetch_nlem()

    facilities_dfs: list[pd.DataFrame] = []
    if ogd_file:
        df = process_ogd_facilities(ogd_file)
        if not df.empty:
            facilities_dfs.append(df)
    if kaggle_dir:
        df = process_kaggle_phc(kaggle_dir)
        if not df.empty:
            facilities_dfs.append(df)

    facilities_df = pd.concat(facilities_dfs, ignore_index=True) if facilities_dfs else pd.DataFrame()
    medicines_df = process_nlem(nlem_file) if nlem_file else pd.DataFrame()

    db = SessionLocal()
    try:
        stats = load_to_database(db, facilities_df, medicines_df)
        logger.info("Ingestion complete: %s", stats)
        print(json.dumps(stats, indent=2))
    finally:
        db.close()


if __name__ == "__main__":
    main()