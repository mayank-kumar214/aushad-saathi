export interface ExtractedStockItem {
  medicine_code?: string
  medicine: string
  qty: number
  action: "received" | "dispensed" | "adjustment" | "shortage"
}

export interface VoiceExtractionResult {
  items: ExtractedStockItem[]
  urgency: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL"
  _meta: {
    extractor: "RULE" | "GEMINI"
    confidence: number
    facility_code: string | null
    language_hint: string | null
  }
}

interface MedicinePattern {
  code: string
  label: string
  patterns: RegExp[]
}

const MEDICINE_PATTERNS: MedicinePattern[] = [
  {
    code: "PARA_500",
    label: "Paracetamol 500mg",
    patterns: [/paracetamol/i, /peracetamol/i, /paracetemol/i, /para\b/i, /पैरासिटामोल/, /पेरासिटामोल/, /pcm\b/i],
  },
  {
    code: "ORS_LOW",
    label: "ORS Sachet Low Osmolarity",
    patterns: [/\bors\b/i, /ओआरएस/, /ओ\.आर\.एस/, /rehydration/i],
  },
  {
    code: "INSU_MIX",
    label: "Insulin Human Mixtard 30/70",
    patterns: [/insulin/i, /इंसुलिन/, /mixtard/i],
  },
  {
    code: "AMOX_500",
    label: "Amoxicillin 500mg",
    patterns: [/amoxicillin/i, /amox/i, /एमोक्सिसिलिन/],
  },
  {
    code: "AMLO_5",
    label: "Amlodipine 5mg",
    patterns: [/amlodipine/i, /amlo/i, /एम्लोडिपाइन/],
  },
  {
    code: "METFORMIN_500",
    label: "Metformin 500mg",
    patterns: [/metformin/i, /मेटफॉर्मिन/],
  },
  {
    code: "ALBEN_400",
    label: "Albendazole 400mg",
    patterns: [/albendazole/i, /एल्बेंडाजोल/],
  },
  {
    code: "NS_500",
    label: "Sodium Chloride 0.9% IV Infusion 500ml",
    patterns: [/saline/i, /sodium chloride/i, /\bns\b/i, /सलाइन/],
  },
  {
    code: "ARTE_LC",
    label: "Artemether + Lumefantrine 20/120mg",
    patterns: [/artemether/i, /malaria/i, /lumefantrine/i],
  },
  {
    code: "CETI_10",
    label: "Cetirizine 10mg",
    patterns: [/cetirizine/i, /सेटिरिज़िन/],
  },
  {
    code: "ZINC_20",
    label: "Zinc Sulphate 20mg",
    patterns: [/zinc/i, /जिंक/],
  },
  {
    code: "TAB_IBU_400",
    label: "Ibuprofen 400mg",
    patterns: [/ibuprofen/i, /इबुप्रोफेन/],
  },
  {
    code: "DOXY_100",
    label: "Doxycycline 100mg",
    patterns: [/doxycycline/i, /doxy/i, /डॉक्सीसाइक्लिन/],
  },
  {
    code: "IRON_FOLIC",
    label: "Iron + Folic Acid 100mg+0.5mg",
    patterns: [/iron/i, /folic/i, /\bifa\b/i, /आयरन/],
  },
  {
    code: "AZT_250",
    label: "Azithromycin 250mg",
    patterns: [/azithromycin/i, /azithro/i, /एज़िथ्रोमाइसिन/],
  },
  {
    code: "SALB_100",
    label: "Salbutamol Inhaler 100mcg",
    patterns: [/salbutamol/i, /inhaler/i, /सालबुटामोल/],
  },
]

const RECEIVED_REGEX = /received|arrived|delivered|added|got|मिला|मिले|प्राप्त|आया|आए|आली/i
const ADJUSTMENT_REGEX = /adjust|count|balance|remaining|left|बचा|बचे|स्टॉक|शेष|खत्म|शिल्लक/i
const SHORTAGE_REGEX = /shortage|short|out of stock|stock\s*out|\bneed(?:ed|s)?\b|\brequir(?:e|ed|es)?\b|\bwant(?:s|ed)?\b|\brequest(?:s|ed)?\b|please\s+send|कम|कमी/i
const CRITICAL_REGEX = /out of stock|stockout|empty|urgent|emergency|critical|खत्म|तुरंत|अर्जेंट|शून्य/i
const HIGH_REGEX = /low|running out|shortage|\bneed(?:ed|s)?\b|\brequir(?:e|ed|es)?\b|\bwant(?:s|ed)?\b|\brequest(?:s|ed)?\b|please\s+send|कम|कमी/i

const FUZZY_MEDICINE_TERMS: Record<string, string[]> = {
  PARA_500: ["paracetamol"],
  AMOX_500: ["amoxicillin"],
  AMLO_5: ["amlodipine"],
  METFORMIN_500: ["metformin"],
  ALBEN_400: ["albendazole"],
  ARTE_LC: ["artemether", "lumefantrine"],
  CETI_10: ["cetirizine"],
  TAB_IBU_400: ["ibuprofen"],
  DOXY_100: ["doxycycline"],
  AZT_250: ["azithromycin"],
  SALB_100: ["salbutamol"],
}

function normalizeMedicineText(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\bo\s*[.\s]\s*r\s*[.\s]\s*s\.?/gi, " ors ")
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097f]+/g, " ")
    .trim()
}

function editDistance(left: string, right: string): number {
  const previous = Array.from({ length: right.length + 1 }, (_, index) => index)
  for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
    let diagonal = previous[0]
    previous[0] = leftIndex
    for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
      const above = previous[rightIndex]
      previous[rightIndex] = Math.min(
        previous[rightIndex] + 1,
        previous[rightIndex - 1] + 1,
        diagonal + (left[leftIndex - 1] === right[rightIndex - 1] ? 0 : 1)
      )
      diagonal = above
    }
  }
  return previous[right.length]
}

function isMedicineMention(segment: string, med: MedicinePattern): boolean {
  const normalized = normalizeMedicineText(segment)
  if (med.patterns.some((pattern) => pattern.test(segment) || pattern.test(normalized))) return true

  const terms = FUZZY_MEDICINE_TERMS[med.code] ?? []
  const words = normalized.split(/\s+/).filter(Boolean)
  return terms.some((term) => {
    // Fuzzy matching is limited to distinctive, longer names. Short fragments
    // such as "amox" or "para" are handled only by explicit aliases above.
    const maxDistance = term.length >= 12 ? 2 : term.length >= 8 ? 1 : 0
    return words.some(
      (word) => word.length >= term.length - maxDistance && editDistance(word, term) <= maxDistance
    )
  })
}

export function resolveMedicineCode(medicineName: string): string | undefined {
  return MEDICINE_PATTERNS.find((med) => isMedicineMention(medicineName, med))?.code
}

function parseAction(segment: string): "received" | "dispensed" | "adjustment" | "shortage" {
  if (RECEIVED_REGEX.test(segment)) return "received"
  if (ADJUSTMENT_REGEX.test(segment)) return "adjustment"
  if (SHORTAGE_REGEX.test(segment)) return "shortage"
  return "dispensed"
}

function parseQuantity(segment: string): number {
  const normalized = segment.replace(/[०-९]/g, (ch) =>
    String("०१२३४५६७८९".indexOf(ch))
  )
  const match = normalized.match(/\b(\d{1,6})\b/)
  if (!match) return 0
  return Number.parseInt(match[1], 10)
}

export function extractStockReport(
  transcript: string,
  facilityCode: string | null = null,
  languageHint: string | null = null
): VoiceExtractionResult {
  const clean = transcript.trim()
  const normalizedTranscript = clean.replace(/\bo\s*[.\s]\s*r\s*[.\s]\s*s\.?/gi, " ORS ")
  const segments = normalizedTranscript
    .split(/[,;\n.।]+|\band\b|\bऔर\b|\bआणि\b/i)
    .map((s) => s.trim())
    .filter(Boolean)

  const items: ExtractedStockItem[] = []
  const seenCodes = new Set<string>()

  for (const segment of segments) {
    for (const med of MEDICINE_PATTERNS) {
      if (isMedicineMention(segment, med)) {
        if (seenCodes.has(med.code)) continue
        const qty = parseQuantity(segment)
        const action = parseAction(segment)
        items.push({
          medicine_code: med.code,
          medicine: med.label,
          qty: qty > 0 ? qty : 50,
          action,
        })
        seenCodes.add(med.code)
      }
    }
  }

  // If no segment matched individually, check the whole transcript once
  if (items.length === 0 && normalizedTranscript.length > 0) {
    const qty = parseQuantity(normalizedTranscript)
    const action = parseAction(normalizedTranscript)
    for (const med of MEDICINE_PATTERNS) {
      if (isMedicineMention(normalizedTranscript, med)) {
        items.push({
          medicine_code: med.code,
          medicine: med.label,
          qty: qty > 0 ? qty : 50,
          action,
        })
      }
    }
  }

  let urgency: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL" = "MEDIUM"
  if (CRITICAL_REGEX.test(clean)) urgency = "CRITICAL"
  else if (HIGH_REGEX.test(clean)) urgency = "HIGH"
  else if (items.length > 0 && items.every((i) => i.action === "received")) urgency = "LOW"

  return {
    items,
    urgency,
    _meta: {
      extractor: "RULE",
      confidence: items.length > 0 ? 0.84 : 0.45,
      facility_code: facilityCode,
      language_hint: languageHint,
    },
  }
}
