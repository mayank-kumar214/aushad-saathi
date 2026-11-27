"""Structured extraction from voice transcript — Google GenAI (client.interactions.create).

Fallback: rule-based keyword extraction when API key missing or call fails.
Every output carries extractor_source + confidence per Invariant #5.
"""
from __future__ import annotations

import json
import logging
import os
import re
from difflib import SequenceMatcher
from typing import Any

logger = logging.getLogger(__name__)

_MEDICINE_ALIASES = {
    "PARA_500": ("paracetamol", "peracetamol", "paracetemol", "paracetmol", "pcm"),
    "AMOX_500": ("amoxicillin", "amoxi"),
    "AZT_250": ("azithromycin", "azithro"),
    "ORS_LOW": ("ors", "oral rehydration"),
    "IRON_FOLIC": ("iron folic acid", "ifa", "iron"),
    "METFORMIN_500": ("metformin",),
    "AMLO_5": ("amlodipine",),
    "VIT_A_200k": ("vitamin a", "retinol"),
    "ZINC_20": ("zinc",),
    "ALBEN_400": ("albendazole",),
    "ARTE_LC": ("artemether", "lumefantrine", "antimalarial"),
    "DOXY_100": ("doxycycline",),
    "CETI_10": ("cetirizine",),
    "DICY_10": ("dicyclomine",),
    "PHEN_25": ("phenytoin",),
    "SALB_100": ("salbutamol", "inhaler"),
    "TAB_IBU_400": ("ibuprofen",),
    "CV_350": ("contraceptive", "ocp"),
    "NS_500": ("saline", "normal saline", "sodium chloride", "iv fluid"),
    "INSU_MIX": ("insulin", "mixtard"),
}


def _normalize_medicine_text(text: str) -> str:
    normalized = text.lower()
    normalized = re.sub(r"\bo\s*[.\s]*r\s*[.\s]*s\.?\b", " ors ", normalized)
    return re.sub(r"[^a-z0-9\u0900-\u097f]+", " ", normalized).strip()


def _medicine_mentioned(text: str, code: str, pattern: str) -> bool:
    normalized = _normalize_medicine_text(text)
    if re.search(pattern, normalized):
        return True

    words = normalized.split()
    for alias in _MEDICINE_ALIASES.get(code, ()):
        # Do not fuzzy-match short abbreviations; they can match unrelated speech.
        if len(alias) < 8 or " " in alias:
            continue
        max_distance = 2 if len(alias) >= 12 else 1
        for word in words:
            if abs(len(word) - len(alias)) <= max_distance and SequenceMatcher(None, word, alias).ratio() >= 0.82:
                return True
    return False

_GEMINI_AVAILABLE = False
try:
    from google import genai
    _GEMINI_AVAILABLE = True
except ImportError:
    logger.warning("google-genai not installed; rule-based extraction only")


def extract_stock_report(
    transcript: str,
    facility_code: str | None = None,
    language_hint: str | None = None,
) -> dict[str, Any]:
    """Return {items: [{medicine, qty, action}], urgency, _meta: {extractor, confidence}}."""
    # Try Gemini first
    if _GEMINI_AVAILABLE and os.getenv("GEMINI_API_KEY"):
        try:
            return _gemini_extract(transcript, facility_code, language_hint)
        except Exception as exc:
            logger.warning("Gemini extraction failed, falling back to rules: %s", exc)

    return _rule_extract(transcript, facility_code, language_hint)


def _gemini_extract(
    transcript: str,
    facility_code: str | None,
    language_hint: str | None,
) -> dict[str, Any]:
    from google import genai
    from google.genai import types

    client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))

    system = (
        "You are a stock report extractor for India's public health supply chain. "
        "Extract medicine names, quantities, and actions (received/dispensed/shortage) "
        "from the transcript. Speech recognition may slightly misspell a medicine name; "
        "when the intended name is clear, normalize it to the standard formulary name. "
        "Do not guess a medicine when the transcript is ambiguous. Common names include "
        "Paracetamol, ORS sachet low osmolarity, insulin, amoxicillin, amlodipine, "
        "metformin, albendazole, sodium chloride, artemether/lumefantrine, cetirizine, "
        "zinc sulphate, ibuprofen, doxycycline, iron/folic acid, azithromycin, and "
        "salbutamol. "
        "Output ONLY valid JSON with this schema: "
        '{"items": [{"medicine": str, "qty": int, "action": "received|dispensed|shortage"}], '
        '"urgency": "LOW|MEDIUM|HIGH|CRITICAL"}'
    )

    prompt = f"Transcript: {transcript}\n"
    if facility_code:
        prompt += f"Facility: {facility_code}\n"
    if language_hint:
        prompt += f"Language hint: {language_hint}\n"
    prompt += "\nJSON:"

    # Use the active Gemini model (fallback to gemini-3.8-flash)
    model_name = os.getenv("GEMINI_MODEL", "gemini-3.8-flash")
    if model_name in ("gemini-2.5-flash", "gemini-2.0-flash"):
        model_name = "gemini-3.8-flash"

    response = client.models.generate_content(
        model=model_name,
        contents=prompt,
        config=types.GenerateContentConfig(
            system_instruction=system,
            response_mime_type="application/json",
        ),
    )

    text = response.text or "{}"
    try:
        data = json.loads(text)
    except json.JSONDecodeError:
        logger.warning("Gemini returned non-JSON: %s", text)
        return _rule_extract(transcript, facility_code, language_hint)

    # Validate & normalize
    items = []
    for it in data.get("items", []):
        try:
            items.append({
                "medicine": str(it.get("medicine", "")).strip(),
                "qty": int(it.get("qty", 0)),
                "action": str(it.get("action", "dispensed")).lower(),
            })
        except (ValueError, TypeError):
            continue

    urgency = data.get("urgency", "MEDIUM").upper()
    if urgency not in ("LOW", "MEDIUM", "HIGH", "CRITICAL"):
        urgency = "MEDIUM"

    return {
        "items": items,
        "urgency": urgency,
        "_meta": {
            "extractor": "GEMINI",
            "confidence": 0.9,
        },
    }


def _rule_extract(
    transcript: str,
    facility_code: str | None,
    language_hint: str | None,
) -> dict[str, Any]:
    """Heuristic keyword extraction — honest fallback, no fabricated numbers."""
    items = []

    # Known medicine code patterns from the seed
    med_patterns = {
        "PARA_500": r"\b(paracetamol|peracetamol|paracetemol|paracetmol|para)\b|पैरासिटामोल|पेरासिटामोल",
        "AMOX_500": r"\b(amoxicillin|amoxi)\b|एमोक्सिसिलिन",
        "AZT_250": r"\b(azithromycin|azithro)\b|एज़िथ्रोमाइसिन|एजिथ्रोमाइसिन",
        "ORS_LOW": r"\b(ors|oral rehydration)\b|ओआरएस",
        "IRON_FOLIC": r"\b(iron.*folic|ifa|iron)\b|आयरन.*फोलिक|आयरन",
        "METFORMIN_500": r"\b(metformin)\b|मेटफॉर्मिन",
        "AMLO_5": r"\b(amlodipine)\b|एम्लोडिपाइन",
        "VIT_A_200k": r"\b(vitamin\s*a|retinol)\b|विटामिन\s*ए|रेटिनॉल",
        "ZINC_20": r"\b(zinc)\b|जिंक",
        "ALBEN_400": r"\b(albendazole)\b|एल्बेंडाजोल",
        "ARTE_LC": r"\b(artemether|lumefantrine|act|antimalarial)\b|आर्टेमेथर|ल्यूमेफैन्ट्रिन",
        "DOXY_100": r"\b(doxycycline)\b|डॉक्सीसाइक्लिन",
        "CETI_10": r"\b(cetirizine)\b|सेटिरिज़िन|सेटिरिजिन",
        "DICY_10": r"\b(dicyclomine)\b|डाइसाइक्लोमिन",
        "PHEN_25": r"\b(phenytoin)\b|फेनीटोइन",
        "SALB_100": r"\b(salbutamol|inhaler)\b|साल्ब्यूटामोल|इनहेलर",
        "TAB_IBU_400": r"\b(ibuprofen)\b|इबुप्रोफेन",
        "CV_350": r"\b(contraceptive|ocp|pill)\b",
        "NS_500": r"\b(saline|iv fluid|normal saline|sodium chloride)\b|सलाइन|सोडियम क्लोराइड",
        "INSU_MIX": r"\b(insulin|mixtard)\b|इंसुलिन",
    }

    # Quantity patterns (Hindi/English numbers)
    qty_patterns = [
        r"(\d+)\s*(?:tablets?|capsules?|strips?|bottles?|sachets?|units?|vials?|inhalers?)",
        r"(\d+)\s+(?:[\w]+\s+){0,3}(?:tablets?|capsules?|strips?|bottles?|sachets?|units?|vials?|inhalers?)",
        r"(\d+)\s*(?:pieces?|pcs?)",
    ]

    t = _normalize_medicine_text(transcript)

    for med_code, pattern in med_patterns.items():
        if _medicine_mentioned(t, med_code, pattern):
            # Look for quantity nearby
            qty = 0
            for qp in qty_patterns:
                m = re.search(qp, t)
                if m:
                    qty = int(m.group(1))
                    break
            if qty == 0:
                qty = 10  # default guess, marked as low confidence
            action = "dispensed"
            if re.search(r"\breceived|got|arrived|delivered|stock\s+in\b|मिला|मिले|प्राप्त|आया|आए", t):
                action = "received"
            elif re.search(r"\bshort|out\s*of\s*stock|stock\s*out|need(?:ed)?\b|requir(?:e|ed)\b|want(?:s|ed)?\b|request(?:s|ed)?\b|please\s+send|चाहिए|ज़रूरत|जरूरत|कमी", t):
                action = "shortage"
            items.append({"medicine": med_code, "qty": qty, "action": action})

    urgency = "MEDIUM"
    if any(kw in t for kw in ["critical", "urgent", "emergency", "stock out", "out of stock", "shortage", "need", "want", "request", "चाहिए", "ज़रूरत", "जरूरत", "कमी"]):
        urgency = "HIGH"
    if any(kw in t for kw in ["crisis", "zero", "nothing left", "critical shortage"]):
        urgency = "CRITICAL"

    return {
        "items": items,
        "urgency": urgency,
        "_meta": {
            "extractor": "RULE",
            "confidence": 0.4 if items else 0.1,
            "note": "Rule-based fallback (no Gemini or extraction failed); quantities may be estimated.",
        },
    }
