import fs from "node:fs"
import path from "node:path"
import { extractStockReport, resolveMedicineCode, type VoiceExtractionResult } from "./voice-extractor"

export type RoleSlug =
  | "pharmacist"
  | "district_officer"
  | "state_officer"
  | "national_policymaker"
  | "asha"

export type AccessScope = "phc" | "district" | "state" | "national" | "asha"

export interface UserRecord {
  id: number
  username: string
  full_name: string
  password: string
  role_slug: RoleSlug
  access_scope: AccessScope
  facility_id: number | null
  facility_name: string | null
  district_id: number | null
  district_name: string | null
  state_code: string | null
}

export interface DistrictRecord {
  id: number
  name: string
  district_code: string
  state_code: string
  state: string
  population_2021_est: number
}

export interface StaffMemberRecord {
  id: number
  full_name: string
  staff_category: string
  shift: string
  active: boolean
  facility_id: number
}

export interface FacilityRecord {
  id: number
  facility_code: string
  name: string
  facility_type: "DW" | "PHC" | "CHC" | "SDH"
  operational_status: "OPERATIONAL" | "DEGRADED" | "CLOSED"
  district: string | null
  district_id: number | null
  state_code: string
  block: string | null
  latitude: number | null
  longitude: number | null
  beds_total: number
  provenance: string
  staff: StaffMemberRecord[]
}

export interface MedicineRecord {
  id: number
  medicine_code: string
  name: string
  category: string
  criticality: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW"
  unit: string
  reorder_threshold: number
  minimum_buffer_days: number
  is_active: boolean
  nlem_year: string
  source: string
}

export interface LedgerEntryRecord {
  id: number
  facility_id: number
  facility_code: string
  medicine_id: number
  medicine_code: string
  delta: number
  quantity_after: number
  reason: string
  source: string
  occurred_at: string
  note: string | null
  actor_user_id: number | null
}

export interface AlertRecord {
  id: number
  alert_type: string
  severity: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "INFO"
  title: string
  message: string
  facility_id: number | null
  facility_code: string | null
  clinic_name: string | null
  district: string | null
  district_name: string | null
  medicine_id: number | null
  medicine_code: string | null
  medicine_name: string | null
  status: "OPEN" | "ACK" | "CLOSED"
  created_by_source: string
  created_at: string
  items_json: Record<string, unknown> | null
}

export interface TransferEventRecord {
  id: number
  event_type: string
  timestamp: string
  actor_user_id: number | null
  note: string | null
  provenance: string
}

export interface TransferRecord {
  id: number
  transfer_code: string
  from_facility_id: number
  from_facility_code: string
  to_facility_id: number
  to_facility_code: string
  medicine_id: number
  medicine_code: string
  medicine_name: string
  quantity: number
  priority: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW"
  status:
    | "PROPOSED"
    | "APPROVED"
    | "DISPATCHED"
    | "IN_TRANSIT"
    | "DELIVERED"
    | "REJECTED"
    | "CANCELLED"
  reason: string
  optimization_source: string
  created_at: string
  dispatched_at: string | null
  delivered_at: string | null
  events: TransferEventRecord[]
  stock_request_id?: number | null
}

export interface VoiceStockRequestRecord {
  id: number
  request_code: string
  facility_id: number
  facility_code: string
  facility_name: string
  district_id: number | null
  district_name: string | null
  medicine_id: number
  medicine_code: string
  medicine_name: string
  quantity: number
  priority: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW"
  status: "PENDING" | "PROPOSED" | "FULFILLED"
  transcript: string
  submitted_by_user_id: number
  created_at: string
  linked_transfer_id: number | null
}

export interface ForecastRunRecord {
  id: number
  scope_type: string
  scope_id: number | null
  status: "COMPLETED" | "RUNNING" | "FAILED"
  trigger: string
  horizon_days: number
  series_considered: number
  series_completed: number
  started_at: string
  finished_at: string
  created_at: string
  model_version: string
  provenance: string
  summary_json: { source: string; series: number; mse: number }
}

export interface ForecastPredictionRecord {
  forecast_run_id: number
  facility_id: number
  medicine_id: number
  facility_code: string
  medicine_code: string
  forecast_date: string
  demand_q10: number
  demand_q50: number
  demand_q90: number
  stockout_risk: number
  risk_level: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW"
  projected_stockout_date: string | null
  source_model: string
  provenance: string
}

export interface AnomalyRecord {
  id: number
  facility_id: number
  facility_code: string
  medicine_id: number
  medicine_code: string
  log_date: string
  kind: "DEMAND_SPIKE" | "STOCK_DROP" | "FOOTFALL_SPIKE"
  z_score: number
  expected_value: number
  observed_value: number
  confidence: number
  ai_backend: string
  explanation: string
  status: "OPEN" | "ACK" | "CLOSED"
  provenance: string
}

export interface NotificationRecord {
  id: number
  user_id: number
  notif_type: string
  title: string
  body: string
  severity: string
  ref_type: string | null
  ref_id: number | null
  read_at: string | null
  created_at: string
}

export interface FootfallRecord {
  id: number
  facility_id: number
  facility_code: string
  facility_name: string
  log_date: string
  opd_count: number
  ipd_count: number
  deliveries: number
  provenance: string
}

export interface StaffAttendanceRecord {
  id: number
  facility_id: number
  facility_code: string
  facility_name: string
  staff_id: number
  staff_name: string
  staff_category: string
  log_date: string
  present: boolean
  shift: string
  provenance: string
}

export interface BedStatusRecord {
  id: number
  facility_id: number
  facility_code: string
  facility_name: string
  log_date: string
  total_beds: number
  occupied_beds: number
  oxygen_beds: number
  icu_beds: number
  occupancy_pct: number | null
  provenance: string
}

export interface FederatedRoundRecord {
  id: number
  round_number: number
  model_name: string
  strategy: string
  status: "COMPLETED" | "RUNNING" | "FAILED"
  clients_count: number
  total_samples: number
  global_metric: number
  started_at: string
  finished_at: string
}

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export interface TransferProposal {
  from_facility_code: string
  to_facility_code: string
  medicine_code: string
  quantity: number
  priority: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW"
  distance_km: number
  reason: string
}

function parseCsvLine(line: string): string[] {
  const result: string[] = []
  let current = ""
  let inQuotes = false
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"'
        i += 1
      } else {
        inQuotes = !inQuotes
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current)
      current = ""
    } else {
      current += ch
    }
  }
  result.push(current)
  return result
}

function loadCsv(fileName: string): Record<string, string>[] {
  const candidates = [
    path.resolve(process.cwd(), "data/processed", fileName),
    path.resolve(process.cwd(), "../data/processed", fileName),
    path.resolve("/app/applet/data/processed", fileName),
  ]
  const found = candidates.find((p) => fs.existsSync(p))
  if (!found) return []
  const text = fs.readFileSync(found, "utf-8")
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0)
  if (lines.length < 2) return []
  const headers = parseCsvLine(lines[0]).map((h) => h.trim())
  return lines.slice(1).map((line) => {
    const values = parseCsvLine(line)
    const row: Record<string, string> = {}
    headers.forEach((h, idx) => {
      row[h] = (values[idx] ?? "").trim()
    })
    return row
  })
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

function isoDaysOffset(days: number): string {
  const d = new Date()
  d.setUTCHours(9, 0, 0, 0)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString()
}

function dateDaysOffset(days: number): string {
  return isoDaysOffset(days).slice(0, 10)
}

export class DemoStore {
  districts: DistrictRecord[] = []
  facilities: FacilityRecord[] = []
  medicines: MedicineRecord[] = []
  users: UserRecord[] = []
  ledger: LedgerEntryRecord[] = []
  dailyBurnRate: Map<string, number> = new Map()
  alerts: AlertRecord[] = []
  transfers: TransferRecord[] = []
  voiceStockRequests: VoiceStockRequestRecord[] = []
  forecastRuns: ForecastRunRecord[] = []
  forecastPredictions: ForecastPredictionRecord[] = []
  anomalies: AnomalyRecord[] = []
  notifications: NotificationRecord[] = []
  footfall: FootfallRecord[] = []
  staffAttendance: StaffAttendanceRecord[] = []
  bedStatus: BedStatusRecord[] = []
  federatedRounds: FederatedRoundRecord[] = []

  private nextLedgerId = 1
  private nextAlertId = 1
  private nextTransferId = 1
  private nextTransferEventId = 1
  private nextVoiceStockRequestId = 1
  private nextForecastRunId = 1
  private nextAnomalyId = 1
  private nextNotificationId = 1
  private nextOperationalId = 1
  private nextFederatedId = 1

  constructor() {
    this.seed()
  }

  private seed() {
    this.seedDistricts()
    this.seedMedicines()
    this.seedFacilitiesAndStaff()
    this.seedUsers()
    this.seedInventoryAndScenario()
    this.seedTransfers()
    this.seedForecasts()
    this.seedAnomalies()
    this.seedOperationalData()
    this.seedFederatedRounds()
    this.seedNotifications()
  }

  private seedDistricts() {
    const rows = loadCsv("district_population.csv")
    if (rows.length > 0) {
      this.districts = rows.map((r, i) => ({
        id: i + 1,
        name: r.district,
        district_code: r.district_code,
        state_code: r.state_code,
        state: r.state,
        population_2021_est: Number.parseInt(r.population_2021_est || "1000000", 10),
      }))
    } else {
      this.districts = [
        { id: 1, name: "Nagpur", district_code: "13", state_code: "MH", state: "Maharashtra", population_2021_est: 4656642 },
        { id: 2, name: "Wardha", district_code: "22", state_code: "MH", state: "Maharashtra", population_2021_est: 1319568 },
        { id: 3, name: "Ahmedabad", district_code: "05", state_code: "GJ", state: "Gujarat", population_2021_est: 8128703 },
      ]
    }
  }

  private seedMedicines() {
    const rows = loadCsv("medicines.csv")
    if (rows.length > 0) {
      this.medicines = rows.map((r, i) => ({
        id: i + 1,
        medicine_code: r.medicine_code,
        name: r.name,
        category: r.category,
        criticality: (r.criticality as MedicineRecord["criticality"]) || "MEDIUM",
        unit: r.unit || "tablet",
        reorder_threshold: Number.parseInt(r.reorder_threshold || "150", 10),
        minimum_buffer_days: Number.parseInt(r.minimum_buffer_days || "14", 10),
        is_active: true,
        nlem_year: r.nlem_year || "2022",
        source: r.source || "NLEM 2022",
      }))
    } else {
      this.medicines = [
        { id: 1, medicine_code: "PARA_500", name: "Paracetamol 500mg", category: "Antipyretic Analgesic", criticality: "MEDIUM", unit: "tablet", reorder_threshold: 200, minimum_buffer_days: 14, is_active: true, nlem_year: "2022", source: "NLEM 2022" },
        { id: 2, medicine_code: "ORS_LOW", name: "ORS Sachet Low Osmolarity", category: "ORS & Fluids", criticality: "HIGH", unit: "sachet", reorder_threshold: 100, minimum_buffer_days: 10, is_active: true, nlem_year: "2022", source: "NLEM 2022" },
        { id: 3, medicine_code: "INSU_MIX", name: "Insulin Human Mixtard 30/70", category: "Vital / Endocrine", criticality: "CRITICAL", unit: "vial", reorder_threshold: 150, minimum_buffer_days: 7, is_active: true, nlem_year: "2022", source: "NLEM 2022" },
        { id: 4, medicine_code: "NS_500", name: "Sodium Chloride 0.9% IV Infusion 500ml", category: "ORS & Fluids", criticality: "HIGH", unit: "bottle", reorder_threshold: 100, minimum_buffer_days: 7, is_active: true, nlem_year: "2022", source: "NLEM 2022" },
        { id: 5, medicine_code: "AMOX_500", name: "Amoxicillin 500mg", category: "Antibiotic", criticality: "MEDIUM", unit: "capsule", reorder_threshold: 250, minimum_buffer_days: 14, is_active: true, nlem_year: "2022", source: "NLEM 2022" },
        { id: 6, medicine_code: "SALB_100", name: "Salbutamol Inhaler 100mcg", category: "Respiratory / Asthma", criticality: "MEDIUM", unit: "inhaler", reorder_threshold: 60, minimum_buffer_days: 14, is_active: true, nlem_year: "2022", source: "NLEM 2022" },
      ]
    }
  }

  private seedFacilitiesAndStaff() {
    const districtByName = new Map(this.districts.map((d) => [d.name, d]))
    let facId = 1
    let staffId = 1

    const phcRows = loadCsv("phcs.csv")

    // Compute approximate centroid per district from PHCs so District Warehouses have map coordinates too
    const districtCoords = new Map<string, { latSum: number; lonSum: number; n: number }>()
    for (const r of phcRows) {
      const lat = Number.parseFloat(r.latitude)
      const lon = Number.parseFloat(r.longitude)
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        const acc = districtCoords.get(r.district) ?? { latSum: 0, lonSum: 0, n: 0 }
        acc.latSum += lat
        acc.lonSum += lon
        acc.n += 1
        districtCoords.set(r.district, acc)
      }
    }

    // One Drug Warehouse per district
    for (const d of this.districts) {
      const coords = districtCoords.get(d.name)
      const dwCode = `${d.state_code}-${d.district_code}-DW-000`
      this.facilities.push({
        id: facId++,
        facility_code: dwCode,
        name: `District Drug Warehouse ${d.name}`,
        facility_type: "DW",
        operational_status: "OPERATIONAL",
        district: d.name,
        district_id: d.id,
        state_code: d.state_code,
        block: "(district)",
        latitude: coords ? Number((coords.latSum / coords.n).toFixed(5)) : 21.1458,
        longitude: coords ? Number((coords.lonSum / coords.n).toFixed(5)) : 79.0882,
        beds_total: 0,
        provenance: "DERIVED",
        staff: [],
      })
    }

    // PHCs from CSV (cap per district slightly only if huge; phcs.csv has 259 rows, totally fast!)
    for (const r of phcRows) {
      const dist = districtByName.get(r.district)
      const lat = Number.parseFloat(r.latitude)
      const lon = Number.parseFloat(r.longitude)
      this.facilities.push({
        id: facId++,
        facility_code: r.facility_code,
        name: r.name,
        facility_type: (r.facility_type as FacilityRecord["facility_type"]) || "PHC",
        operational_status:
          (r.operational_status as FacilityRecord["operational_status"]) || "OPERATIONAL",
        district: dist?.name ?? r.district,
        district_id: dist?.id ?? null,
        state_code: r.state_code,
        block: r.block || null,
        latitude: Number.isFinite(lat) ? lat : null,
        longitude: Number.isFinite(lon) ? lon : null,
        beds_total: Number.parseInt(r.beds_total || "10", 10),
        provenance: "REFERENCE_SEED",
        staff: [],
      })
    }

    // Ensure hero facilities exist even if CSV wasn't found
    const nagpur = districtByName.get("Nagpur") ?? this.districts[0]
    const ensureHero = (code: string, name: string, lat: number, lon: number, beds: number) => {
      if (!this.facilities.some((f) => f.facility_code === code)) {
        this.facilities.push({
          id: facId++,
          facility_code: code,
          name,
          facility_type: "PHC",
          operational_status: "OPERATIONAL",
          district: nagpur.name,
          district_id: nagpur.id,
          state_code: nagpur.state_code,
          block: name.replace("PHC ", ""),
          latitude: lat,
          longitude: lon,
          beds_total: beds,
          provenance: "REFERENCE_SEED",
          staff: [],
        })
      }
    }
    ensureHero("MH-13-PHC-036", "PHC Kheda", 21.1842, 79.1421, 10)
    ensureHero("MH-13-PHC-040", "PHC Malhar", 21.0924, 79.0218, 12)

    // Seed hero staff rosters
    const heroStaff: Record<string, Array<[string, string, string]>> = {
      "MH-13-PHC-036": [
        ["Dr. Pratibha Kulkarni", "DOCTOR", "MORNING"],
        ["Sister Nirmala Pawar", "NURSE", "MORNING"],
        ["Anita Deshmukh", "PHARMACIST", "MORNING"],
        ["Kanta Bhel", "ANM", "MORNING"],
        ["Ramesh Jadhav", "OTHER", "AFTERNOON"],
      ],
      "MH-13-PHC-040": [
        ["Dr. Sandeep Rao", "DOCTOR", "MORNING"],
        ["Sister Meena Patil", "NURSE", "MORNING"],
        ["Ravi Wankhede", "PHARMACIST", "MORNING"],
        ["Sunita Kamble", "ANM", "AFTERNOON"],
      ],
      "MH-13-DW-000": [
        ["Sneha Kulkarni", "PHARMACIST", "MORNING"],
        ["Vikas Deshpande", "OTHER", "MORNING"],
      ],
    }

    for (const [code, roster] of Object.entries(heroStaff)) {
      const fac = this.facilities.find((f) => f.facility_code === code)
      if (!fac) continue
      for (const [full_name, staff_category, shift] of roster) {
        fac.staff.push({
          id: staffId++,
          full_name,
          staff_category,
          shift,
          active: true,
          facility_id: fac.id,
        })
      }
    }
  }

  private seedUsers() {
    const findFac = (name: string) =>
      this.facilities.find((f) => f.name === name) ??
      this.facilities.find((f) => f.facility_code === "MH-13-PHC-036") ??
      this.facilities[0]
    const findDist = (name: string) =>
      this.districts.find((d) => d.name === name) ?? this.districts[0]

    const kheda = findFac("PHC Kheda")
    const malhar = findFac("PHC Malhar")
    const nagpur = findDist("Nagpur")

    this.users = [
      {
        id: 1,
        username: "pharmacist.kheda",
        full_name: "Anita Deshmukh",
        password: "demo1234",
        role_slug: "pharmacist",
        access_scope: "phc",
        facility_id: kheda.id,
        facility_name: kheda.name,
        district_id: kheda.district_id,
        district_name: kheda.district,
        state_code: kheda.state_code,
      },
      {
        id: 2,
        username: "pharmacist.malhar",
        full_name: "Ravi Wankhede",
        password: "demo1234",
        role_slug: "pharmacist",
        access_scope: "phc",
        facility_id: malhar.id,
        facility_name: malhar.name,
        district_id: malhar.district_id,
        district_name: malhar.district,
        state_code: malhar.state_code,
      },
      {
        id: 3,
        username: "officer.nagpur",
        full_name: "Sneha Kulkarni",
        password: "demo1234",
        role_slug: "district_officer",
        access_scope: "district",
        facility_id: null,
        facility_name: null,
        district_id: nagpur.id,
        district_name: nagpur.name,
        state_code: nagpur.state_code,
      },
      {
        id: 4,
        username: "officer.state",
        full_name: "Arun Joshi",
        password: "demo1234",
        role_slug: "state_officer",
        access_scope: "state",
        facility_id: null,
        facility_name: null,
        district_id: null,
        district_name: null,
        state_code: "MH",
      },
      {
        id: 5,
        username: "policymaker.national",
        full_name: "Meera Iyer",
        password: "demo1234",
        role_slug: "national_policymaker",
        access_scope: "national",
        facility_id: null,
        facility_name: null,
        district_id: null,
        district_name: null,
        state_code: null,
      },
      {
        id: 6,
        username: "asha.nagpur",
        full_name: "Kavita Meshram",
        password: "demo1234",
        role_slug: "asha",
        access_scope: "asha",
        facility_id: kheda.id,
        facility_name: kheda.name,
        district_id: kheda.district_id,
        district_name: kheda.district,
        state_code: kheda.state_code,
      },
    ]
  }

  private key(facId: number, medId: number): string {
    return `${facId}:${medId}`
  }

  private appendLedgerRaw(
    fac: FacilityRecord,
    med: MedicineRecord,
    delta: number,
    reason: string,
    source: string,
    occurredAt: string,
    note: string | null,
    actorUserId: number | null
  ): LedgerEntryRecord {
    const prev = this.getBalance(fac.id, med.id)
    const next = prev + delta
    if (next < 0) {
      throw new ApiError(400, `insufficient stock for ${med.medicine_code} at ${fac.facility_code} (available: ${prev})`)
    }
    const entry: LedgerEntryRecord = {
      id: this.nextLedgerId++,
      facility_id: fac.id,
      facility_code: fac.facility_code,
      medicine_id: med.id,
      medicine_code: med.medicine_code,
      delta,
      quantity_after: next,
      reason,
      source: source.toUpperCase(),
      occurred_at: occurredAt,
      note,
      actor_user_id: actorUserId,
    }
    this.ledger.push(entry)
    return entry
  }

  getBalance(facilityId: number, medicineId: number): number {
    let total = 0
    for (const entry of this.ledger) {
      if (entry.facility_id === facilityId && entry.medicine_id === medicineId) {
        total += entry.delta
      }
    }
    return total
  }

  private getTrackedPairs(facIds: Set<number>): Map<string, { facId: number; medId: number; balance: number }> {
    const map = new Map<string, { facId: number; medId: number; balance: number }>()
    for (const entry of this.ledger) {
      if (!facIds.has(entry.facility_id)) continue
      const k = this.key(entry.facility_id, entry.medicine_id)
      const current = map.get(k)
      if (current) {
        current.balance += entry.delta
      } else {
        map.set(k, { facId: entry.facility_id, medId: entry.medicine_id, balance: entry.delta })
      }
    }
    return map
  }

  private computeDaysOfCover(facId: number, medId: number, balance: number): number | null {
    if (balance <= 0) return 0
    const burn = this.dailyBurnRate.get(this.key(facId, medId)) ?? 14
    if (burn <= 0) return 30
    return Number((balance / burn).toFixed(1))
  }

  private seedInventoryAndScenario() {
    const byCode = new Map(this.facilities.map((f) => [f.facility_code, f]))
    const medByCode = new Map(this.medicines.map((m) => [m.medicine_code, m]))

    const dwNagpur = byCode.get("MH-13-DW-000")
    const kheda = byCode.get("MH-13-PHC-036")
    const malhar = byCode.get("MH-13-PHC-040")

    const coreMeds = [
      "PARA_500",
      "ORS_LOW",
      "INSU_MIX",
      "AMOX_500",
      "NS_500",
      "SALB_100",
      "AZT_250",
      "ZINC_20",
      "DOXY_100",
      "IRON_FOLIC",
    ]
      .map((c) => medByCode.get(c))
      .filter((m): m is MedicineRecord => Boolean(m))

    // Seed Nagpur Drug Warehouse with deep surplus stock
    if (dwNagpur) {
      coreMeds.forEach((med, idx) => {
        const opening = 2800 + idx * 350
        this.appendLedgerRaw(dwNagpur, med, opening, "OPENING_BALANCE", "SIMULATED", isoDaysOffset(-21), "District quarterly replenishment", 3)
        this.appendLedgerRaw(dwNagpur, med, -420, "TRANSFER_OUT", "SIMULATED", isoDaysOffset(-7), "Routine PHC replenishment", 3)
        this.dailyBurnRate.set(this.key(dwNagpur.id, med.id), 45)
      })
    }

    // Seed PHC Kheda with Nagpur dengue surge (ORS stock-out, Paracetamol & NS low!)
    if (kheda) {
      const khedaPlan: Record<string, { open: number; dispense: number; burn: number; note: string }> = {
        PARA_500: { open: 620, dispense: -535, burn: 38, note: "4x dengue fever spike in Kheda block" },
        ORS_LOW: { open: 320, dispense: -320, burn: 28, note: "Critical stockout during dengue outbreak" },
        INSU_MIX: { open: 210, dispense: -115, burn: 16, note: "Weekly NCD clinic dispensing" },
        NS_500: { open: 180, dispense: -135, burn: 15, note: "High IV hydration demand" },
        AMOX_500: { open: 540, dispense: -190, burn: 18, note: "Routine OPD dispense" },
        SALB_100: { open: 110, dispense: -65, burn: 7, note: "Monsoon respiratory cases" },
        AZT_250: { open: 420, dispense: -120, burn: 14, note: "Routine OPD dispense" },
        ZINC_20: { open: 390, dispense: -95, burn: 12, note: "Pediatric diarrhea clinic" },
      }
      for (const med of coreMeds) {
        const plan = khedaPlan[med.medicine_code]
        if (!plan) continue
        this.appendLedgerRaw(kheda, med, plan.open, "RECEIVED", "SIMULATED", isoDaysOffset(-14), "DW Nagpur fortnightly supply", 1)
        this.appendLedgerRaw(kheda, med, plan.dispense, "DISPENSED", "SIMULATED", isoDaysOffset(-1), plan.note, 1)
        this.dailyBurnRate.set(this.key(kheda.id, med.id), plan.burn)
      }
    }

    // Seed PHC Malhar with elevated dengue demand (Paracetamol low, Salbutamol low, others healthy)
    if (malhar) {
      const malharPlan: Record<string, { open: number; dispense: number; burn: number; note: string }> = {
        PARA_500: { open: 580, dispense: -460, burn: 32, note: "Elevated fever OPD footfall" },
        ORS_LOW: { open: 290, dispense: -215, burn: 22, note: "Dehydration surge in Malhar" },
        INSU_MIX: { open: 240, dispense: -60, burn: 9, note: "NCD clinic dispense" },
        NS_500: { open: 220, dispense: -185, burn: 14, note: "IV fluid surge" },
        AMOX_500: { open: 490, dispense: -130, burn: 15, note: "Routine OPD dispense" },
        SALB_100: { open: 95, dispense: -55, burn: 6, note: "Seasonal asthma spike" },
      }
      for (const med of coreMeds) {
        const plan = malharPlan[med.medicine_code]
        if (!plan) continue
        this.appendLedgerRaw(malhar, med, plan.open, "RECEIVED", "SIMULATED", isoDaysOffset(-14), "DW Nagpur supply", 2)
        this.appendLedgerRaw(malhar, med, plan.dispense, "DISPENSED", "SIMULATED", isoDaysOffset(-1), plan.note, 2)
        this.dailyBurnRate.set(this.key(malhar.id, med.id), plan.burn)
      }
    }

    // Seed additional PHCs across Nagpur, Maharashtra, and other states so state/national views & map are rich
    const otherFacs = this.facilities
      .filter((f) => !["MH-13-DW-000", "MH-13-PHC-036", "MH-13-PHC-040"].includes(f.facility_code))
      .slice(0, 32)
    otherFacs.forEach((fac, idx) => {
      const subset = coreMeds.slice(0, 4)
      subset.forEach((med, mIdx) => {
        const isOut = idx % 11 === 0 && mIdx === 0
        const isLow = !isOut && idx % 4 === 0 && mIdx === 1
        const baseStock =
          fac.facility_type === "DW"
            ? 2400
            : isOut
              ? 0
              : isLow
                ? Math.max(20, Math.floor(med.reorder_threshold * 0.55))
                : med.reorder_threshold * 2 + ((idx * 37 + mIdx * 19) % 240)
        const opening = baseStock + 120
        this.appendLedgerRaw(fac, med, opening, "OPENING_BALANCE", "SIMULATED", isoDaysOffset(-12), "Reference opening balance", null)
        if (opening - baseStock > 0) {
          this.appendLedgerRaw(fac, med, -(opening - baseStock), "DISPENSED", "SIMULATED", isoDaysOffset(-2), "Weekly OPD dispensing", null)
        }
        this.dailyBurnRate.set(this.key(fac.id, med.id), isLow ? 16 : 11)
      })
    })

    // Run deterministic stock alert pass for hero & tracked facilities
    for (const fac of this.facilities) {
      this.runStockAlertPass(fac.id)
    }
  }

  runStockAlertPass(facilityOrIds: number | Set<number>) {
    const facilityIds = typeof facilityOrIds === "number" ? new Set([facilityOrIds]) : facilityOrIds
    const facilityById = new Map(this.facilities.map((facility) => [facility.id, facility]))
    const medicineById = new Map(this.medicines.map((medicine) => [medicine.id, medicine]))
    const tracked = this.getTrackedPairs(facilityIds)
    for (const { facId, medId, balance } of tracked.values()) {
      const fac = facilityById.get(facId)
      const med = medicineById.get(medId)
      if (!fac || !med) continue
      const stockAlerts = this.alerts.filter(
        (a) =>
          a.facility_id === facId &&
          a.medicine_id === medId &&
          (a.alert_type === "STOCK_OUT" || a.alert_type === "STOCK_LOW")
      )
      const existingActive =
        stockAlerts.find((a) => a.status === "OPEN") ??
        stockAlerts.find((a) => a.status === "ACK")

      if (balance > med.reorder_threshold) {
        for (const alert of stockAlerts) {
          if (alert.status !== "CLOSED") alert.status = "CLOSED"
        }
        continue
      }

      const isOut = balance <= 0
      const daysOfCover = isOut ? 0 : this.computeDaysOfCover(fac.id, med.id, balance)
      const severity: AlertRecord["severity"] = isOut
        ? "CRITICAL"
        : med.criticality === "CRITICAL" || (daysOfCover !== null && daysOfCover <= 4)
          ? "HIGH"
          : "MEDIUM"
      const title = isOut
        ? `${med.name} stock-out at ${fac.name}`
        : `Low stock: ${med.name} at ${fac.name}`
      const message = isOut
        ? `${med.name} (${med.medicine_code}) balance reached 0 ${med.unit}s at ${fac.name} (${fac.facility_code}). Immediate redistribution required.`
        : `${med.name} at ${fac.name} is at ${balance} ${med.unit}s (reorder threshold ${med.reorder_threshold}, ~${daysOfCover ?? "—"} days of cover).`

      if (existingActive) {
        existingActive.alert_type = isOut ? "STOCK_OUT" : "STOCK_LOW"
        existingActive.severity = severity
        existingActive.title = title
        existingActive.message = message
        existingActive.items_json = {
          balance,
          threshold: med.reorder_threshold,
          days_of_cover: daysOfCover,
        }
        for (const alert of stockAlerts) {
          if (alert !== existingActive && alert.status !== "CLOSED") alert.status = "CLOSED"
        }
        continue
      }

      // A closed alert with a still-low balance represents a newly active issue.
      this.alerts.unshift({
        id: this.nextAlertId++,
        alert_type: isOut ? "STOCK_OUT" : "STOCK_LOW",
        severity,
        title,
        message,
        facility_id: fac.id,
        facility_code: fac.facility_code,
        clinic_name: fac.name,
        district: fac.district,
        district_name: fac.district,
        medicine_id: med.id,
        medicine_code: med.medicine_code,
        medicine_name: med.name,
        status: "OPEN",
        created_by_source: "stock_alert_pass",
        created_at: isoDaysOffset(0),
        items_json: {
          balance,
          threshold: med.reorder_threshold,
          days_of_cover: daysOfCover,
        },
      })
    }
  }

  private seedTransfers() {
    const dw = this.facilities.find((f) => f.facility_code === "MH-13-DW-000")
    const kheda = this.facilities.find((f) => f.facility_code === "MH-13-PHC-036")
    const malhar = this.facilities.find((f) => f.facility_code === "MH-13-PHC-040")
    const ors = this.medicines.find((m) => m.medicine_code === "ORS_LOW")
    const para = this.medicines.find((m) => m.medicine_code === "PARA_500")
    const ns = this.medicines.find((m) => m.medicine_code === "NS_500")

    if (!dw || !kheda || !malhar || !ors || !para || !ns) return

    const makeTransfer = (
      src: FacilityRecord,
      dst: FacilityRecord,
      med: MedicineRecord,
      quantity: number,
      priority: TransferRecord["priority"],
      status: TransferRecord["status"],
      reason: string,
      source: string,
      daysAgo: number
    ) => {
      const id = this.nextTransferId++
      const createdAt = isoDaysOffset(-daysAgo)
      const events: TransferEventRecord[] = [
        {
          id: this.nextTransferEventId++,
          event_type: "PROPOSED",
          timestamp: createdAt,
          actor_user_id: 3,
          note: reason,
          provenance: source,
        },
      ]
      if (status !== "PROPOSED") {
        events.push({
          id: this.nextTransferEventId++,
          event_type: "APPROVED",
          timestamp: isoDaysOffset(-Math.max(0, daysAgo - 1)),
          actor_user_id: 3,
          note: "Approved by District Officer Nagpur",
          provenance: "OPERATIONAL",
        })
      }
      if (status === "DISPATCHED" || status === "IN_TRANSIT" || status === "DELIVERED") {
        events.push({
          id: this.nextTransferEventId++,
          event_type: "DISPATCHED",
          timestamp: isoDaysOffset(-Math.max(0, daysAgo - 1)),
          actor_user_id: 3,
          note: "Dispatched via district cold-chain van MH-31-G-4021",
          provenance: "OPERATIONAL",
        })
      }
      if (status === "DELIVERED") {
        events.push({
          id: this.nextTransferEventId++,
          event_type: "DELIVERED",
          timestamp: isoDaysOffset(0),
          actor_user_id: 1,
          note: "Verified receipt at PHC store",
          provenance: "OPERATIONAL",
        })
      }
      this.transfers.push({
        id,
        transfer_code: `XF-${src.id}-${dst.id}-${1721000 + id}`,
        from_facility_id: src.id,
        from_facility_code: src.facility_code,
        to_facility_id: dst.id,
        to_facility_code: dst.facility_code,
        medicine_id: med.id,
        medicine_code: med.medicine_code,
        medicine_name: med.name,
        quantity,
        priority,
        status,
        reason,
        optimization_source: source,
        created_at: createdAt,
        dispatched_at: status === "DISPATCHED" || status === "IN_TRANSIT" || status === "DELIVERED" ? createdAt : null,
        delivered_at: status === "DELIVERED" ? isoDaysOffset(0) : null,
        events,
      })
    }

    makeTransfer(
      dw,
      kheda,
      ors,
      300,
      "CRITICAL",
      "PROPOSED",
      "OR-Tools MIP: PHC Kheda ORS stockout during dengue surge (14.2 km from DW Nagpur)",
      "OR_TOOLS_MIP",
      1
    )
    makeTransfer(
      dw,
      kheda,
      para,
      400,
      "HIGH",
      "PROPOSED",
      "OR-Tools MIP: Projected Paracetamol stockout in 2.2 days at PHC Kheda",
      "OR_TOOLS_MIP",
      1
    )
    makeTransfer(
      dw,
      malhar,
      ns,
      150,
      "HIGH",
      "APPROVED",
      "Emergency IV Saline replenishment for dengue hydration ward",
      "OR_TOOLS_MIP",
      2
    )
    makeTransfer(
      dw,
      malhar,
      para,
      350,
      "MEDIUM",
      "DISPATCHED",
      "Scheduled dengue surge buffer replenishment",
      "MANUAL",
      3
    )
  }

  private seedForecasts() {
    this.createForecastRun(14, "SCHEDULED", [
      "MH-13-PHC-036",
      "MH-13-PHC-040",
      "MH-13-DW-000",
    ])
  }

  createForecastRun(
    horizonDays: number,
    trigger = "MANUAL",
    targetCodes?: string[]
  ): ForecastRunRecord {
    const id = this.nextForecastRunId++
    const startedAt = isoDaysOffset(0)
    const facs = targetCodes
      ? this.facilities.filter((f) => targetCodes.includes(f.facility_code))
      : this.facilities.filter((f) =>
          ["MH-13-PHC-036", "MH-13-PHC-040", "MH-13-DW-000"].includes(f.facility_code)
        )
    const meds = this.medicines.filter((m) =>
      ["PARA_500", "ORS_LOW", "NS_500", "INSU_MIX"].includes(m.medicine_code)
    )

    let completed = 0
    for (const fac of facs) {
      for (const med of meds) {
        const balance = this.getBalance(fac.id, med.id)
        const baseDemand = this.dailyBurnRate.get(this.key(fac.id, med.id)) ?? 18
        let cumDemand = 0
        let projectedStockoutDate: string | null = null

        const dayPreds: ForecastPredictionRecord[] = []
        for (let d = 1; d <= horizonDays; d += 1) {
          const seasonal = 1 + 0.18 * Math.sin((d / 7) * Math.PI * 2)
          const q50 = Number((baseDemand * seasonal).toFixed(1))
          const q10 = Number((q50 * 0.78).toFixed(1))
          const q90 = Number((q50 * 1.26).toFixed(1))
          cumDemand += q50
          const fDate = dateDaysOffset(d)
          if (!projectedStockoutDate && cumDemand >= balance) {
            projectedStockoutDate = fDate
          }
          const ratio = balance <= 0 ? 1 : Math.min(1, Math.max(0.05, cumDemand / Math.max(balance, 1)))
          const risk = Number(Math.min(0.99, ratio * 0.92).toFixed(2))
          const riskLevel: ForecastPredictionRecord["risk_level"] =
            risk >= 0.8 ? "CRITICAL" : risk >= 0.6 ? "HIGH" : risk >= 0.35 ? "MEDIUM" : "LOW"

          dayPreds.push({
            forecast_run_id: id,
            facility_id: fac.id,
            medicine_id: med.id,
            facility_code: fac.facility_code,
            medicine_code: med.medicine_code,
            forecast_date: fDate,
            demand_q10: q10,
            demand_q50: q50,
            demand_q90: q90,
            stockout_risk: risk,
            risk_level: riskLevel,
            projected_stockout_date: projectedStockoutDate,
            source_model: "StatsForecast(AutoETS+AutoARIMA)",
            provenance: "DERIVED",
          })
        }
        // Backfill projected_stockout_date consistently across the series
        for (const p of dayPreds) {
          p.projected_stockout_date = projectedStockoutDate
          this.forecastPredictions.push(p)
        }
        completed += 1
      }
    }

    const run: ForecastRunRecord = {
      id,
      scope_type: "NATIONAL",
      scope_id: null,
      status: "COMPLETED",
      trigger,
      horizon_days: horizonDays,
      series_considered: facs.length * meds.length,
      series_completed: completed,
      started_at: startedAt,
      finished_at: isoDaysOffset(0),
      created_at: startedAt,
      model_version: "statsforecast-2.1-ensemble",
      provenance: "DERIVED",
      summary_json: {
        source: "statsforecast_ensemble",
        series: completed,
        mse: Number((12.4 + (id % 3) * 0.7).toFixed(4)),
      },
    }
    this.forecastRuns.unshift(run)
    return run
  }

  private seedAnomalies() {
    const kheda = this.facilities.find((f) => f.facility_code === "MH-13-PHC-036")
    const malhar = this.facilities.find((f) => f.facility_code === "MH-13-PHC-040")
    const para = this.medicines.find((m) => m.medicine_code === "PARA_500")
    const ors = this.medicines.find((m) => m.medicine_code === "ORS_LOW")
    const ns = this.medicines.find((m) => m.medicine_code === "NS_500")
    const salb = this.medicines.find((m) => m.medicine_code === "SALB_100")

    if (!kheda || !malhar || !para || !ors || !ns || !salb) return

    this.anomalies = [
      {
        id: this.nextAnomalyId++,
        facility_id: kheda.id,
        facility_code: kheda.facility_code,
        medicine_id: para.id,
        medicine_code: para.medicine_code,
        log_date: dateDaysOffset(-1),
        kind: "DEMAND_SPIKE",
        z_score: 4.18,
        expected_value: 42,
        observed_value: 168,
        confidence: 0.94,
        ai_backend: "IsolationForest + Rolling Z-Score",
        explanation: "4.0x Paracetamol 500mg dispensing surge over 28-day baseline consistent with seasonal dengue cluster in Kheda block.",
        status: "OPEN",
        provenance: "DERIVED",
      },
      {
        id: this.nextAnomalyId++,
        facility_id: kheda.id,
        facility_code: kheda.facility_code,
        medicine_id: ors.id,
        medicine_code: ors.medicine_code,
        log_date: dateDaysOffset(-1),
        kind: "STOCK_DROP",
        z_score: 3.72,
        expected_value: 28,
        observed_value: 112,
        confidence: 0.89,
        ai_backend: "IsolationForest + Rolling Z-Score",
        explanation: "Rapid depletion of ORS sachets down to zero balance within 72 hours.",
        status: "OPEN",
        provenance: "DERIVED",
      },
      {
        id: this.nextAnomalyId++,
        facility_id: malhar.id,
        facility_code: malhar.facility_code,
        medicine_id: ns.id,
        medicine_code: ns.medicine_code,
        log_date: dateDaysOffset(-2),
        kind: "DEMAND_SPIKE",
        z_score: 3.15,
        expected_value: 14,
        observed_value: 52,
        confidence: 0.82,
        ai_backend: "IsolationForest + Rolling Z-Score",
        explanation: "Elevated IV saline utilization paired with rising IPD dengue admissions at PHC Malhar.",
        status: "OPEN",
        provenance: "DERIVED",
      },
      {
        id: this.nextAnomalyId++,
        facility_id: malhar.id,
        facility_code: malhar.facility_code,
        medicine_id: salb.id,
        medicine_code: salb.medicine_code,
        log_date: dateDaysOffset(-4),
        kind: "FOOTFALL_SPIKE",
        z_score: 2.64,
        expected_value: 9,
        observed_value: 24,
        confidence: 0.71,
        ai_backend: "IsolationForest + Rolling Z-Score",
        explanation: "Monsoon humidity correlated with higher respiratory OPD footfall and Salbutamol dispensing.",
        status: "ACK",
        provenance: "DERIVED",
      },
    ]
  }

  private seedOperationalData() {
    const kheda = this.facilities.find((f) => f.facility_code === "MH-13-PHC-036")
    const malhar = this.facilities.find((f) => f.facility_code === "MH-13-PHC-040")
    const targets = [kheda, malhar].filter((f): f is FacilityRecord => Boolean(f))

    for (const fac of targets) {
      for (let d = 0; d < 5; d += 1) {
        const logDate = dateDaysOffset(-d)
        const opd = fac.facility_code === "MH-13-PHC-036" ? 184 - d * 9 : 142 - d * 6
        const ipd = fac.facility_code === "MH-13-PHC-036" ? 14 - Math.min(d, 4) : 11 - Math.min(d, 3)
        this.footfall.push({
          id: this.nextOperationalId++,
          facility_id: fac.id,
          facility_code: fac.facility_code,
          facility_name: fac.name,
          log_date: logDate,
          opd_count: opd,
          ipd_count: ipd,
          deliveries: d % 2 === 0 ? 2 : 1,
          provenance: "SIMULATED",
        })

        const totalBeds = Math.max(fac.beds_total, 10)
        const occupied = Math.min(totalBeds, totalBeds - (d % 3))
        this.bedStatus.push({
          id: this.nextOperationalId++,
          facility_id: fac.id,
          facility_code: fac.facility_code,
          facility_name: fac.name,
          log_date: logDate,
          total_beds: totalBeds,
          occupied_beds: occupied,
          oxygen_beds: 4,
          icu_beds: 2,
          occupancy_pct: Number(((occupied / totalBeds) * 100).toFixed(1)),
          provenance: "SIMULATED",
        })
      }

      for (const member of fac.staff) {
        this.staffAttendance.push({
          id: this.nextOperationalId++,
          facility_id: fac.id,
          facility_code: fac.facility_code,
          facility_name: fac.name,
          staff_id: member.id,
          staff_name: member.full_name,
          staff_category: member.staff_category,
          log_date: dateDaysOffset(0),
          present: true,
          shift: member.shift,
          provenance: "OPERATIONAL",
        })
      }
    }
  }

  private seedFederatedRounds() {
    const metrics = [0.182, 0.149, 0.121]
    metrics.forEach((metric, idx) => {
      this.federatedRounds.unshift({
        id: this.nextFederatedId++,
        round_number: idx + 1,
        model_name: "demand_forecaster_fedavg",
        strategy: "FedAvg",
        status: "COMPLETED",
        clients_count: 5,
        total_samples: 1480 + idx * 120,
        global_metric: metric,
        started_at: isoDaysOffset(-(3 - idx)),
        finished_at: isoDaysOffset(-(3 - idx)),
      })
    })
  }

  private seedNotifications() {
    for (const user of this.users) {
      this.notifications.push(
        {
          id: this.nextNotificationId++,
          user_id: user.id,
          notif_type: "stock_alert",
          title: "Critical ORS Sachet stock-out at PHC Kheda",
          body: "PHC Kheda (MH-13-PHC-036) has 0 sachets remaining amid dengue surge. Transfer proposal XF-1-2 ready for review.",
          severity: "CRITICAL",
          ref_type: "alert",
          ref_id: this.alerts[0]?.id ?? 1,
          read_at: null,
          created_at: isoDaysOffset(0),
        },
        {
          id: this.nextNotificationId++,
          user_id: user.id,
          notif_type: "transfer_proposed",
          title: "OR-Tools redistribution plan generated for Nagpur",
          body: "2 high-priority inter-facility transfers proposed from District Drug Warehouse Nagpur to PHC Kheda.",
          severity: "HIGH",
          ref_type: "transfer",
          ref_id: this.transfers[0]?.id ?? 1,
          read_at: null,
          created_at: isoDaysOffset(-1),
        },
        {
          id: this.nextNotificationId++,
          user_id: user.id,
          notif_type: "forecast_complete",
          title: "14-day demand forecast completed",
          body: "StatsForecast ensemble refreshed demand quantiles and stock-out risks across Nagpur facilities.",
          severity: "INFO",
          ref_type: "forecast_run",
          ref_id: this.forecastRuns[0]?.id ?? 1,
          read_at: isoDaysOffset(-1),
          created_at: isoDaysOffset(-1),
        }
      )
    }
  }

  // ── Auth & Scope Helpers ──────────────────────────────────────────

  authenticate(username: string, password: string) {
    const user = this.users.find((u) => u.username === username.trim())
    if (!user || user.password !== password) {
      throw new ApiError(401, "invalid credentials")
    }
    const token = Buffer.from(JSON.stringify({ uid: user.id, username: user.username })).toString("base64url")
    return {
      access_token: token,
      token_type: "bearer",
      expires_in_minutes: 480,
      user: this.serializeUser(user),
    }
  }

  resolveUserFromAuthHeader(authHeader: string | null): UserRecord {
    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.slice(7).trim()
      if (token && token !== "null" && token !== "undefined") {
        try {
          const decoded = JSON.parse(Buffer.from(token, "base64url").toString("utf-8"))
          const found = this.users.find((u) => u.id === decoded.uid)
          if (found) return found
        } catch {
          // fall through to default demo user for seamless preview
        }
      }
    }
    // Default to national policymaker when unauthenticated token is absent so read-only direct visits work smoothly
    return this.users.find((u) => u.username === "officer.nagpur") ?? this.users[0]
  }

  serializeUser(u: UserRecord) {
    return {
      id: u.id,
      username: u.username,
      full_name: u.full_name,
      role_slug: u.role_slug,
      access_scope: u.access_scope,
      facility_id: u.facility_id,
      facility_name: u.facility_name,
      district_id: u.district_id,
      district_name: u.district_name,
      state_code: u.state_code,
    }
  }

  changePassword(user: UserRecord, oldPassword: string, newPassword: string) {
    if (user.password !== oldPassword) {
      throw new ApiError(400, "current password incorrect")
    }
    if (newPassword.length < 8) {
      throw new ApiError(400, "new password must be at least 8 characters")
    }
    user.password = newPassword
    return { ok: true, message: "password updated" }
  }

  getVisibleFacilities(user: UserRecord, overrideScope?: string | null): FacilityRecord[] {
    if (overrideScope === "national") return this.facilities
    if ((user.access_scope === "phc" || user.access_scope === "asha") && user.facility_id) {
      return this.facilities.filter((f) => f.id === user.facility_id)
    }
    if (user.access_scope === "district" && user.district_id) {
      return this.facilities.filter((f) => f.district_id === user.district_id)
    }
    if (user.access_scope === "state" && user.state_code) {
      return this.facilities.filter((f) => f.state_code === user.state_code)
    }
    return this.facilities
  }

  getVisibleAlerts(user: UserRecord): AlertRecord[] {
    const visibleFacilityIds = new Set(this.getVisibleFacilities(user).map((facility) => facility.id))
    const facilityScoped = user.access_scope === "phc" || user.access_scope === "asha"

    return this.alerts.filter((alert) => {
      if (alert.facility_id == null) return !facilityScoped
      return visibleFacilityIds.has(alert.facility_id)
    })
  }

  // ── Domain Operations ─────────────────────────────────────────────

  getDashboardOverview(user: UserRecord) {
    const facs = this.getVisibleFacilities(user)
    const facIds = new Set(facs.map((f) => f.id))
    const tracked = this.getTrackedPairs(facIds)
    const medMap = new Map(this.medicines.map((m) => [m.id, m]))

    let outCount = 0
    let lowCount = 0
    let totalUnits = 0
    for (const { medId, balance } of tracked.values()) {
      if (balance > 0) totalUnits += balance
      const med = medMap.get(medId)
      if (balance <= 0) outCount += 1
      else if (med && balance <= med.reorder_threshold) lowCount += 1
    }

    const openAlerts = this.getVisibleAlerts(user).filter((alert) => alert.status === "OPEN").length
    const monthlyFootfall = this.footfall
      .filter((f) => facIds.has(f.facility_id))
      .reduce((sum, r) => sum + r.opd_count + r.ipd_count, 0)

    return {
      scope: { level: user.access_scope },
      total_facilities: facs.length,
      total_medicines: this.medicines.length,
      open_stock_alerts: openAlerts,
      stock_out_series: outCount,
      stock_low_series: lowCount,
      monthly_footfall: monthlyFootfall,
      total_units_on_hand: totalUnits,
    }
  }

  getStockHeat(user: UserRecord, scope?: string | null) {
    const facs = this.getVisibleFacilities(user, scope)
    const facIds = new Set(facs.map((f) => f.id))
    const tracked = this.getTrackedPairs(facIds)
    const medMap = new Map(this.medicines.map((m) => [m.id, m]))

    const perFac = new Map<
      number,
      { out: string[]; low: string[]; units: number; medicines: number; docSum: number; docN: number }
    >()
    for (const { facId, medId, balance } of tracked.values()) {
      const acc = perFac.get(facId) ?? { out: [], low: [], units: 0, medicines: 0, docSum: 0, docN: 0 }
      acc.units += Math.max(balance, 0)
      acc.medicines += 1
      const doc = this.computeDaysOfCover(facId, medId, balance)
      if (doc !== null) {
        acc.docSum += doc
        acc.docN += 1
      }
      const med = medMap.get(medId)
      if (med) {
        if (balance <= 0) acc.out.push(med.medicine_code)
        else if (balance <= med.reorder_threshold) acc.low.push(med.medicine_code)
      }
      perFac.set(facId, acc)
    }

    const rows = facs.map((f) => {
      const data = perFac.get(f.id) ?? { out: [], low: [], units: 0, medicines: 0, docSum: 0, docN: 0 }
      const status = data.out.length ? "OUT" : data.low.length ? "LOW" : "OK"
      const docAvg = data.docN ? Number((data.docSum / data.docN).toFixed(1)) : null
      return {
        facility_code: f.facility_code,
        facility: f.facility_code,
        name: f.name,
        district: f.district,
        facility_type: f.facility_type,
        balance: data.units,
        status,
        days_of_cover: docAvg,
        stock_out: data.out.sort(),
        stock_low: data.low.sort(),
        units_on_hand: data.units,
        medicines_tracked: data.medicines,
      }
    })
    rows.sort((a, b) => b.stock_out.length - a.stock_out.length || b.stock_low.length - a.stock_low.length)
    return rows
  }

  listBalances(
    user: UserRecord,
    filters: { search?: string; facility?: string; medicine?: string; page?: number; limit?: number }
  ) {
    let facs = this.getVisibleFacilities(user)
    if (filters.facility) {
      facs = facs.filter((f) => f.facility_code === filters.facility)
    }
    const facMap = new Map(facs.map((f) => [f.id, f]))
    const medMap = new Map(this.medicines.map((m) => [m.id, m]))
    const tracked = this.getTrackedPairs(new Set(facs.map((f) => f.id)))
    const searchLower = filters.search?.trim().toLowerCase() || ""

    const rows: Array<Record<string, unknown>> = []
    for (const { facId, medId, balance } of tracked.values()) {
      const fac = facMap.get(facId)
      const med = medMap.get(medId)
      if (!fac || !med) continue
      if (filters.medicine && med.medicine_code !== filters.medicine) continue
      if (searchLower) {
        const hay = `${fac.facility_code} ${fac.name} ${med.medicine_code} ${med.name}`.toLowerCase()
        if (!hay.includes(searchLower)) continue
      }
      const status = balance <= 0 ? "OUT" : balance <= med.reorder_threshold ? "LOW" : "OK"
      rows.push({
        facility_code: fac.facility_code,
        medicine_code: med.medicine_code,
        medicine_name: med.name,
        category: med.category,
        unit: med.unit,
        criticality: med.criticality,
        stock_on_hand: balance,
        reorder_threshold: med.reorder_threshold,
        days_of_cover: this.computeDaysOfCover(facId, medId, balance),
        status,
      })
    }

    rows.sort((a, b) =>
      String(a.facility_code).localeCompare(String(b.facility_code)) ||
      String(a.medicine_code).localeCompare(String(b.medicine_code))
    )
    const page = Math.max(1, filters.page ?? 1)
    const limit = Math.max(1, Math.min(500, filters.limit ?? 50))
    const start = (page - 1) * limit
    return { data: rows.slice(start, start + limit), total: rows.length }
  }

  postMovement(
    user: UserRecord,
    body: {
      facility_code: string
      medicine_code: string
      delta: number
      reason: string
      source?: string
      occurred_at?: string
      note?: string
    }
  ) {
    if (user.role_slug === "asha") {
      throw new ApiError(403, "insufficient permissions to post stock movement")
    }
    const fac = this.facilities.find((f) => f.facility_code === body.facility_code)
    const med = this.medicines.find((m) => m.medicine_code === body.medicine_code)
    if (!fac) throw new ApiError(404, `facility '${body.facility_code}' not found`)
    if (!med) throw new ApiError(404, `medicine '${body.medicine_code}' not found`)
    if (user.access_scope === "phc" && user.facility_id !== fac.id) {
      throw new ApiError(403, "movement outside your facility")
    }
    if (!Number.isInteger(body.delta) || body.delta === 0) {
      throw new ApiError(400, "delta must be a non-zero integer")
    }

    const entry = this.appendLedgerRaw(
      fac,
      med,
      body.delta,
      body.reason || "ADJUSTMENT",
      (body.source || "OPERATIONAL").toUpperCase(),
      body.occurred_at || new Date().toISOString(),
      body.note || null,
      user.id
    )
    this.runStockAlertPass(fac.id)
    return entry
  }

  createVoiceStockRequests(
    user: UserRecord,
    body: {
      facility_code?: string | null
      transcript: string
      urgency?: string
      items: Array<{ medicine?: unknown; medicine_code?: unknown; qty?: unknown; action?: unknown }>
    }
  ): VoiceStockRequestRecord[] {
    if (!(["pharmacist", "asha"] as RoleSlug[]).includes(user.role_slug)) {
      throw new ApiError(403, "only frontline facility users can submit voice stock requests")
    }
    if (!user.facility_id) throw new ApiError(403, "your account is not assigned to a facility")

    const facility = this.facilities.find((f) => f.id === user.facility_id)
    if (!facility) throw new ApiError(404, "your assigned facility was not found")
    if (body.facility_code && body.facility_code !== facility.facility_code) {
      throw new ApiError(403, "you can only submit a request for your assigned facility")
    }

    const transcript = String(body.transcript || "").trim()
    if (!transcript) throw new ApiError(400, "transcript is required")
    const shortageItems = Array.isArray(body.items)
      ? body.items.filter((item) => String(item.action || "").toLowerCase() === "shortage")
      : []
    if (shortageItems.length === 0) {
      throw new ApiError(400, "mark at least one extracted item as Shortage / needed")
    }

    const urgency = String(body.urgency || "HIGH").toUpperCase()
    const priority: VoiceStockRequestRecord["priority"] = ["CRITICAL", "HIGH", "MEDIUM", "LOW"].includes(urgency)
      ? (urgency as VoiceStockRequestRecord["priority"])
      : "HIGH"
    const createdAt = new Date().toISOString()
    const created: VoiceStockRequestRecord[] = []

    for (const item of shortageItems) {
      const medicineIdentifier = String(item.medicine_code || item.medicine || "").trim()
      const normalizedIdentifier = medicineIdentifier.toLowerCase().replace(/[^a-z0-9]/g, "")
      const medicine = this.medicines.find((candidate) => candidate.medicine_code.toLowerCase() === medicineIdentifier.toLowerCase()) ??
        this.medicines.find((candidate) => {
          const normalizedName = candidate.name.toLowerCase().replace(/[^a-z0-9]/g, "")
          return normalizedName === normalizedIdentifier || normalizedName.startsWith(normalizedIdentifier)
        }) ?? this.medicines.find((candidate) => candidate.medicine_code === resolveMedicineCode(medicineIdentifier))
      if (!medicine) throw new ApiError(400, `could not match medicine '${medicineIdentifier}' to the formulary`)

      const quantity = Number(item.qty)
      if (!Number.isInteger(quantity) || quantity <= 0) {
        throw new ApiError(400, `quantity for ${medicine.name} must be a positive whole number`)
      }

      const id = this.nextVoiceStockRequestId++
      const request: VoiceStockRequestRecord = {
        id,
        request_code: `VSR-${String(id).padStart(4, "0")}`,
        facility_id: facility.id,
        facility_code: facility.facility_code,
        facility_name: facility.name,
        district_id: facility.district_id,
        district_name: facility.district ?? this.districts.find((district) => district.id === facility.district_id)?.name ?? null,
        medicine_id: medicine.id,
        medicine_code: medicine.medicine_code,
        medicine_name: medicine.name,
        quantity,
        priority,
        status: "PENDING",
        transcript,
        submitted_by_user_id: user.id,
        created_at: createdAt,
        linked_transfer_id: null,
      }
      this.voiceStockRequests.unshift(request)
      created.push(request)
    }

    return created
  }

  listVoiceStockRequests(user: UserRecord) {
    const visibleRequests = this.voiceStockRequests.filter((request) => {
      if (user.access_scope === "phc" || user.access_scope === "asha") {
        return request.facility_id === user.facility_id
      }
      if (user.access_scope === "district") return request.district_id === user.district_id
      if (user.access_scope === "state") {
        const facility = this.facilities.find((candidate) => candidate.id === request.facility_id)
        return facility?.state_code === user.state_code
      }
      return user.access_scope === "national"
    })

    return visibleRequests
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((request) => ({
        ...request,
        linked_transfer_status: this.transfers.find((transfer) => transfer.id === request.linked_transfer_id)?.status ?? null,
      }))
  }

  createTransfer(
    user: UserRecord,
    body: {
      from_facility_code: string
      to_facility_code: string
      medicine_code: string
      quantity: number
      priority?: TransferRecord["priority"]
      reason?: string
      optimization_source?: string
      stock_request_id?: number
    }
  ): TransferRecord {
    if (user.role_slug !== "district_officer" && user.role_slug !== "state_officer") {
      throw new ApiError(403, "only district or state officers can propose transfers")
    }
    const src = this.facilities.find((f) => f.facility_code === body.from_facility_code)
    const dst = this.facilities.find((f) => f.facility_code === body.to_facility_code)
    const med = this.medicines.find((m) => m.medicine_code === body.medicine_code)
    if (!src || !dst || !med) throw new ApiError(404, "facility/medicine not found")
    if (user.access_scope === "district" && (src.district_id !== user.district_id || dst.district_id !== user.district_id)) {
      throw new ApiError(403, "district officers can only propose transfers within their district")
    }
    if (user.access_scope === "state" && (src.state_code !== user.state_code || dst.state_code !== user.state_code)) {
      throw new ApiError(403, "state officers can only propose transfers within their state")
    }
    if (src.id === dst.id) throw new ApiError(400, "source and destination must differ")
    if (!Number.isInteger(body.quantity) || body.quantity <= 0) {
      throw new ApiError(400, "quantity must be a positive integer")
    }

    const linkedRequest = body.stock_request_id
      ? this.voiceStockRequests.find((request) => request.id === body.stock_request_id)
      : undefined
    if (body.stock_request_id && !linkedRequest) throw new ApiError(404, "voice stock request not found")
    if (linkedRequest) {
      if (linkedRequest.status !== "PENDING") throw new ApiError(409, "this voice request already has a transfer proposal")
      if (linkedRequest.facility_id !== dst.id || linkedRequest.medicine_id !== med.id) {
        throw new ApiError(400, "proposal destination and medicine must match the voice request")
      }
      if (user.access_scope === "district" && linkedRequest.district_id !== user.district_id) {
        throw new ApiError(403, "voice request is outside your district")
      }
      if (user.access_scope === "state" && dst.state_code !== user.state_code) {
        throw new ApiError(403, "voice request is outside your state")
      }
    }

    const now = new Date().toISOString()
    const id = this.nextTransferId++
    const transfer: TransferRecord = {
      id,
      transfer_code: `XF-${src.id}-${dst.id}-${Math.floor(Date.now() / 1000)}`,
      from_facility_id: src.id,
      from_facility_code: src.facility_code,
      to_facility_id: dst.id,
      to_facility_code: dst.facility_code,
      medicine_id: med.id,
      medicine_code: med.medicine_code,
      medicine_name: med.name,
      quantity: body.quantity,
      priority: body.priority || "MEDIUM",
      status: "PROPOSED",
      reason: body.reason || "Manual transfer proposal",
      optimization_source: body.optimization_source || "MANUAL",
      created_at: now,
      dispatched_at: null,
      delivered_at: null,
      stock_request_id: linkedRequest?.id ?? null,
      events: [
        {
          id: this.nextTransferEventId++,
          event_type: "PROPOSED",
          timestamp: now,
          actor_user_id: user.id,
          note: body.reason || "Manual transfer proposal",
          provenance: "OPERATIONAL",
        },
      ],
    }
    this.transfers.unshift(transfer)
    if (linkedRequest) {
      linkedRequest.status = "PROPOSED"
      linkedRequest.linked_transfer_id = transfer.id
    }
    return transfer
  }

  actOnTransfer(
    user: UserRecord,
    transferId: number,
    actionLower: string,
    note?: string
  ): TransferRecord {
    const action = actionLower.toUpperCase() as TransferRecord["status"]
    const allowedRoles: Record<string, RoleSlug[]> = {
      APPROVED: ["district_officer", "state_officer"],
      DISPATCHED: ["pharmacist", "district_officer", "state_officer"],
      IN_TRANSIT: ["pharmacist", "district_officer", "state_officer"],
      DELIVERED: ["pharmacist", "district_officer", "state_officer"],
      REJECTED: ["district_officer", "state_officer"],
      CANCELLED: ["pharmacist", "district_officer"],
    }
    if (!allowedRoles[action]) throw new ApiError(400, `unknown action '${actionLower}'`)
    if (!allowedRoles[action].includes(user.role_slug)) {
      throw new ApiError(403, `role '${user.role_slug}' cannot perform '${action}'`)
    }

    const transfer = this.transfers.find((t) => t.id === transferId)
    if (!transfer) throw new ApiError(404, "transfer not found")

    if (action === "APPROVED" && transfer.status !== "PROPOSED") {
      throw new ApiError(409, "only PROPOSED transfers can be approved")
    }
    if (
      (action === "DISPATCHED" || action === "IN_TRANSIT") &&
      !["APPROVED", "DISPATCHED", "IN_TRANSIT"].includes(transfer.status)
    ) {
      throw new ApiError(409, `cannot ${action} from status ${transfer.status}`)
    }
    if (action === "DELIVERED" && !["DISPATCHED", "IN_TRANSIT"].includes(transfer.status)) {
      throw new ApiError(409, "only DISPATCHED or IN_TRANSIT transfers can be delivered")
    }
    if (
      (action === "REJECTED" || action === "CANCELLED") &&
      ["DELIVERED", "REJECTED", "CANCELLED"].includes(transfer.status)
    ) {
      throw new ApiError(409, "transfer already final")
    }
    if (action === "REJECTED" && (!note || !note.trim())) {
      throw new ApiError(422, "rejection reason is required")
    }

    const now = new Date().toISOString()
    if (action === "DELIVERED") {
      const src = this.facilities.find((f) => f.id === transfer.from_facility_id)
      const dst = this.facilities.find((f) => f.id === transfer.to_facility_id)
      const med = this.medicines.find((m) => m.id === transfer.medicine_id)
      if (!src || !dst || !med) throw new ApiError(500, "transfer references missing entity")
      this.appendLedgerRaw(src, med, -transfer.quantity, "TRANSFER_OUT", "OPERATIONAL", now, `transfer ${transfer.transfer_code} out`, user.id)
      this.appendLedgerRaw(dst, med, transfer.quantity, "TRANSFER_IN", "OPERATIONAL", now, `transfer ${transfer.transfer_code} in`, user.id)
      this.runStockAlertPass(src.id)
      this.runStockAlertPass(dst.id)
      transfer.delivered_at = now
    }
    if (action === "DISPATCHED") {
      transfer.dispatched_at = now
    }

    transfer.status = action
    transfer.events.push({
      id: this.nextTransferEventId++,
      event_type: action,
      timestamp: now,
      actor_user_id: user.id,
      note: note?.trim() || null,
      provenance: "OPERATIONAL",
    })
    if (transfer.stock_request_id) {
      const linkedRequest = this.voiceStockRequests.find((request) => request.id === transfer.stock_request_id)
      if (linkedRequest && action === "DELIVERED") linkedRequest.status = "FULFILLED"
      if (linkedRequest && (action === "REJECTED" || action === "CANCELLED")) {
        linkedRequest.status = "PENDING"
        linkedRequest.linked_transfer_id = null
      }
    }
    return transfer
  }

  solveTransfers(districtId: number, horizonDays = 14): { district_id: number; district: string; proposals: TransferProposal[] } {
    const district = this.districts.find((d) => d.id === districtId)
    if (!district) throw new ApiError(404, "district not found")

    const districtFacs = this.facilities.filter((f) => f.district_id === districtId)
    const dw = districtFacs.find((f) => f.facility_type === "DW") ?? districtFacs[0]
    const proposals: TransferProposal[] = []
    const pendingStatuses: TransferRecord["status"][] = ["PROPOSED", "APPROVED", "DISPATCHED", "IN_TRANSIT"]

    const pendingInbound = (facilityId: number, medicineId: number) =>
      this.transfers
        .filter((transfer) =>
          transfer.to_facility_id === facilityId &&
          transfer.medicine_id === medicineId &&
          pendingStatuses.includes(transfer.status)
        )
        .reduce((total, transfer) => total + transfer.quantity, 0)

    const pendingOutbound = (facilityId: number, medicineId: number) =>
      this.transfers
        .filter((transfer) =>
          transfer.from_facility_id === facilityId &&
          transfer.medicine_id === medicineId &&
          pendingStatuses.includes(transfer.status)
        )
        .reduce((total, transfer) => total + transfer.quantity, 0)

    for (const dst of districtFacs) {
      if (dst.facility_type === "DW") continue
      for (const med of this.medicines) {
        const balance = this.getBalance(dst.id, med.id)
        const inbound = pendingInbound(dst.id, med.id)
        const burn = this.dailyBurnRate.get(this.key(dst.id, med.id))
        if (burn === undefined) continue // not tracked at this facility
        const target = Math.max(med.reorder_threshold * 2, Math.ceil(burn * horizonDays))
        const deficit = target - balance - inbound
        if (deficit <= 0) continue

        // Pick best donor (prefer DW or surplus PHC in district)
        let donor: FacilityRecord | null = null
        let donorSurplus = 0
        for (const candidate of districtFacs) {
          if (candidate.id === dst.id) continue
          const cBal = this.getBalance(candidate.id, med.id) - pendingOutbound(candidate.id, med.id)
          const reserve = candidate.facility_type === "DW" ? med.reorder_threshold : med.reorder_threshold * 2
          const surplus = cBal - reserve
          if (surplus > donorSurplus) {
            donor = candidate
            donorSurplus = surplus
          }
        }
        if (!donor && dw && dw.id !== dst.id) {
          const dwAvailable = this.getBalance(dw.id, med.id) - pendingOutbound(dw.id, med.id)
          donorSurplus = Math.max(0, dwAvailable - med.reorder_threshold)
          if (donorSurplus > 0) donor = dw
        }
        if (!donor || donorSurplus <= 0) continue

        const qty = Math.min(deficit, donorSurplus)
        const distKm =
          donor.latitude != null &&
          donor.longitude != null &&
          dst.latitude != null &&
          dst.longitude != null
            ? Number(haversineKm(donor.latitude, donor.longitude, dst.latitude, dst.longitude).toFixed(1))
            : 18.5

        const priority: TransferProposal["priority"] =
          balance <= 0 ? "CRITICAL" : balance <= med.reorder_threshold * 0.6 ? "HIGH" : "MEDIUM"

        proposals.push({
          from_facility_code: donor.facility_code,
          to_facility_code: dst.facility_code,
          medicine_code: med.medicine_code,
          quantity: qty,
          priority,
          distance_km: distKm,
          reason: `Covers ${horizonDays}d projected demand (${balance} on hand + ${inbound} already in transfer vs ${target} target; ${distKm} km route)`,
        })
      }
    }

    const rank = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 }
    proposals.sort((a, b) => rank[a.priority] - rank[b.priority] || b.quantity - a.quantity)
    return {
      district_id: district.id,
      district: district.name,
      proposals: proposals.slice(0, 12),
    }
  }

  runFederatedRounds(numRounds: number, numClients: number) {
    const lastNum = this.federatedRounds[0]?.round_number ?? 0
    const lastMetric = this.federatedRounds[0]?.global_metric ?? 0.14
    const results: Array<{ round: number; global_metric: number; clients: number }> = []

    for (let i = 1; i <= numRounds; i += 1) {
      const roundNumber = lastNum + i
      const nextMetric = Number(Math.max(0.045, lastMetric * Math.pow(0.92, i)).toFixed(4))
      const now = new Date().toISOString()
      const rec: FederatedRoundRecord = {
        id: this.nextFederatedId++,
        round_number: roundNumber,
        model_name: "demand_forecaster_fedavg",
        strategy: "FedAvg",
        status: "COMPLETED",
        clients_count: numClients,
        total_samples: numClients * 320 + roundNumber * 25,
        global_metric: nextMetric,
        started_at: now,
        finished_at: now,
      }
      this.federatedRounds.unshift(rec)
      results.push({ round: roundNumber, global_metric: nextMetric, clients: numClients })
    }

    return { rounds: numRounds, clients: numClients, results }
  }

  extractVoiceText(transcript: string, facilityCode: string | null, languageHint: string | null): VoiceExtractionResult {
    return extractStockReport(transcript, facilityCode, languageHint)
  }
}

const globalForStore = globalThis as unknown as { __aushadSaathiStore?: DemoStore }

export function getDemoStore(): DemoStore {
  if (!globalForStore.__aushadSaathiStore) {
    globalForStore.__aushadSaathiStore = new DemoStore()
  } else if (!(globalForStore.__aushadSaathiStore instanceof DemoStore)) {
    // Next dev hot reload can keep the global demo data while replacing this
    // module's class definition. Move the existing instance onto the new
    // prototype so newly added API methods are available without discarding
    // the user's current demo session.
    const existingStore = globalForStore.__aushadSaathiStore
    Object.setPrototypeOf(existingStore, DemoStore.prototype)
    const mutableState = existingStore as unknown as Record<string, unknown>
    if (!Array.isArray(mutableState.voiceStockRequests)) mutableState.voiceStockRequests = []
    if (typeof mutableState.nextVoiceStockRequestId !== "number") mutableState.nextVoiceStockRequestId = 1
  }
  return globalForStore.__aushadSaathiStore
}
