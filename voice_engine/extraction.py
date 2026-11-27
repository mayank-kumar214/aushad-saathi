"""Structured extraction from voice transcript — Google GenAI with rule fallback.

Every output carries extractor_source + confidence per Invariant #5.
"""
from __future__ import annotations

import json
import logging
import os
import re
from difflib import SequenceMatcher
from typing import Any

from voice_engine.gemini_client import generate_with_gemini_fallback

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

_MED_PATTERNS = {
    "PARA_500": r"\b(paracetamol|peracetamol|paracetemol|paracetmol|pcm|para)\b|पैरासिटामोल|पेरासिटामोल",
    "AMOX_500": r"\b(amoxicillin|amoxi|amox)\b|एमोक्सिसिलिन",
    "AZT_250": r"\b(azithromycin|azithro)\b|एज़िथ्रोमाइसिन|एजिथ्रोमाइसिन",
    "ORS_LOW": r"\b(ors|oral rehydration)\b|ओआरएस",
    "IRON_FOLIC": r"\b(iron.*folic|ifa|iron)\b|आयरन.*फोलिक|आयरन",
    "METFORMIN_500": r"\b(metformin)\b|मेटफॉर्मिन",
    "AMLO_5": r"\b(amlodipine|amlo)\b|एम्लोडिपाइन",
    "VIT_A_200k": r"\b(vitamin\s*a|retinol)\b|विटामिन\s*ए|रेटिनॉल",
    "ZINC_20": r"\b(zinc)\b|जिंक",
    "ALBEN_400": r"\b(albendazole)\b|एल्बेंडाजोल",
    "ARTE_LC": r"\b(artemether|lumefantrine|act|antimalarial)\b|आर्टेमेथर|ल्यूमेफैन्ट्रिन",
    "DOXY_100": r"\b(doxycycline|doxy)\b|डॉक्सीसाइक्लिन",
    "CETI_10": r"\b(cetirizine)\b|सेटिरिज़िन|सेटिरिजिन",
    "DICY_10": r"\b(dicyclomine)\b|डाइसाइक्लोमिन",
    "PHEN_25": r"\b(phenytoin)\b|फेनीटोइन",
    "SALB_100": r"\b(salbutamol|inhaler)\b|साल्ब्यूटामोल|इनहेलर|सालबुटामोल",
    "TAB_IBU_400": r"\b(ibuprofen)\b|इबुप्रोफेन",
    "CV_350": r"\b(contraceptive|ocp|pill)\b",
    "NS_500": r"\b(saline|iv fluid|normal saline|sodium chloride)\b|सलाइन|सोडियम क्लोराइड",
    "INSU_MIX": r"\b(insulin|mixtard)\b|इंसुलिन",
}

_DEVANAGARI_DIGITS = str.maketrans("०१२३४५६७८९", "0123456789")


def _normalize_medicine_text(text: str) -> str:
    normalized = text.translate(_DEVANAGARI_DIGITS).lower()
    normalized = re.sub(r"\bo\s*[.\s]*r\s*[.\s]*s\.?\b", " ors ", normalized)
    return re.sub(r"[^a-z0-9\u0900-\u097f]+", " ", normalized).strip()


def _medicine_mentioned(text: str, code: str, pattern: str) -> bool:
    normalized = _normalize_medicine_text(text)
    if re.search(pattern, normalized):
        return True

    words = normalized.split()
    for alias in _MEDICINE_ALIASES.get(code, ()):
        if len(alias) < 8 or " " in alias:
            continue
        max_distance = 2 if len(alias) >= 12 else 1
        for word in words:
            if abs(len(word) - len(alias)) <= max_distance and SequenceMatcher(None, word, alias).ratio() >= 0.82:
                return True
    return False


_GEMINI_AVAILABLE = False
try:
    from google import genai  # noqa: F401

    _GEMINI_AVAILABLE = True
except ImportError:
    logger.warning("google-genai not installed; rule-based extraction only")


def extract_stock_report(
    transcript: str,
    facility_code: str | None = None,
    language_hint: str | None = None,
) -> dict[str, Any]:
    """Return {items: [{medicine, qty, action}], urgency, _meta: {extractor, confidence}}."""
    if _GEMINI_AVAILABLE and os.getenv("GEMINI_API_KEY", "").strip():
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
    system = (
        "You are a stock report extractor for India's public health supply chain. "
        "Extract medicine names, quantities, and actions (received/dispensed/adjustment/shortage) "
        "from the transcript. Speech recognition may slightly misspell a medicine name; "
        "when the intended name is clear, normalize it to the standard formulary name. "
        "Do not guess a medicine when the transcript is ambiguous. Common names include "
        "Paracetamol, ORS sachet low osmolarity, insulin, amoxicillin, amlodipine, "
        "metformin, albendazole, sodium chloride, artemether/lumefantrine, cetirizine, "
        "zinc sulphate, ibuprofen, doxycycline, iron/folic acid, azithromycin, and "
        "salbutamol. "
        "Output ONLY valid JSON with this schema: "
        '{"items": [{"medicine": str, "qty": int, "action": "received|dispensed|adjustment|shortage"}], '
        '"urgency": "LOW|MEDIUM|HIGH|CRITICAL"}'
    )

    prompt = f"Transcript: {transcript}\n"
    if facility_code:
        prompt += f"Facility: {facility_code}\n"
    if language_hint:
        prompt += f"Language hint: {language_hint}\n"
    prompt += "\nJSON:"

    response = generate_with_gemini_fallback(
        prompt,
        system_instruction=system,
        response_mime_type="application/json",
        timeout_ms=12000,
    )

    text = response.text or "{}"
    try:
        data = json.loads(text)
    except json.JSONDecodeError:
        logger.warning("Gemini returned non-JSON: %s", text)
        return _rule_extract(transcript, facility_code, language_hint)

    items = []
    for it in data.get("items", []):
        try:
            action = str(it.get("action", "dispensed")).lower()
            if action not in ("received", "dispensed", "adjustment", "shortage"):
                action = "dispensed"
            items.append({
                "medicine": str(it.get("medicine", "")).strip(),
                "qty": max(1, int(it.get("qty", 0) or 0)),
                "action": action,
            })
        except (ValueError, TypeError):
            continue

    urgency = str(data.get("urgency", "MEDIUM")).upper()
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


def _parse_segment_action(segment_norm: str) -> str:
    if re.search(r"\b(received|arrived|delivered|added|got|stock\s+in)\b|मिला|मिले|प्राप्त|आया|आए|आली", segment_norm):
        return "received"
    if re.search(r"\b(adjust|count|balance|remaining|left)\b|बचा|बचे|स्टॉक|शेष|खत्म|शिल्लक", segment_norm):
        return "adjustment"
    if re.search(r"\b(short|shortage|out\s*of\s*stock|stock\s*out|need(?:ed|s)?|requir(?:e|ed|es)?|want(?:s|ed)?|request(?:s|ed)?)\b|please\s+send|चाहिए|ज़रूरत|जरूरत|कम|कमी", segment_norm):
        return "shortage"
    return "dispensed"


def _parse_segment_qty(segment_norm: str) -> int:
    for pattern in (
        r"\b(\d{1,6})\s*(?:tablets?|capsules?|strips?|bottles?|sachets?|units?|vials?|inhalers?|pieces?|pcs?)\b",
        r"\b(\d{1,6})\b",
    ):
        match = re.search(pattern, segment_norm)
        if match:
            val = int(match.group(1))
            if val > 0:
                return val
    return 50


def _rule_extract(
    transcript: str,
    facility_code: str | None,
    language_hint: str | None,
) -> dict[str, Any]:
    """Heuristic keyword extraction — honest fallback, parses segment numbers reliably."""
    clean = transcript.translate(_DEVANAGARI_DIGITS)
    pre_norm = re.sub(r"\bo\s*[.\s]*r\s*[.\s]*s\.?\b", " ORS ", clean, flags=re.IGNORECASE)
    segments = [
        seg.strip()
        for seg in re.split(r"[,;\n.।]+|\b(?:and|और|आणि)\b", pre_norm, flags=re.IGNORECASE)
        if seg.strip()
    ]

    items: list[dict[str, Any]] = []
    seen: set[str] = set()

    for segment in segments:
        seg_norm = _normalize_medicine_text(segment)
        qty = _parse_segment_qty(seg_norm)
        action = _parse_segment_action(seg_norm)
        for med_code, pattern in _MED_PATTERNS.items():
            if med_code in seen:
                continue
            if _medicine_mentioned(seg_norm, med_code, pattern):
                items.append({"medicine": med_code, "qty": qty, "action": action})
                seen.add(med_code)

    if not items and pre_norm.strip():
        full_norm = _normalize_medicine_text(pre_norm)
        qty = _parse_segment_qty(full_norm)
        action = _parse_segment_action(full_norm)
        for med_code, pattern in _MED_PATTERNS.items():
            if _medicine_mentioned(full_norm, med_code, pattern):
                items.append({"medicine": med_code, "qty": qty, "action": action})

    t_full = _normalize_medicine_text(pre_norm)
    urgency = "MEDIUM"
    if any(kw in t_full for kw in ["critical", "urgent", "emergency", "stock out", "out of stock", "shortage", "need", "want", "request", "चाहिए", "ज़रूरत", "जरूरत", "कमी"]):
        urgency = "HIGH"
    if any(kw in t_full for kw in ["crisis", "zero", "nothing left", "critical shortage", "stockout", "empty", "तुरंत", "अर्जेंट"]):
        urgency = "CRITICAL"

    return {
        "items": items,
        "urgency": urgency,
        "_meta": {
            "extractor": "RULE",
            "confidence": 0.45 if items else 0.1,
            "note": "Rule-based fallback (no Gemini or extraction failed).",
        },
    }
