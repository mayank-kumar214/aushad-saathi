import { NextRequest, NextResponse } from "next/server"
import { ApiError, getDemoStore } from "@/lib/demo-store"

export const dynamic = "force-dynamic"

function ok(data: unknown) {
  return NextResponse.json({ ok: true, data })
}

function okList(data: unknown[], total?: number, meta?: Record<string, unknown>) {
  const count = total ?? data.length
  return NextResponse.json({
    data,
    total: count,
    meta: { total: count, ...(meta ?? {}) },
  })
}

function handleError(err: unknown) {
  if (err instanceof ApiError) {
    return NextResponse.json({ detail: err.message }, { status: err.status })
  }
  const message = err instanceof Error ? err.message : "Internal server error"
  return NextResponse.json({ detail: message }, { status: 500 })
}

async function readJsonBody(req: NextRequest): Promise<Record<string, any>> {
  try {
    return (await req.json()) ?? {}
  } catch {
    return {}
  }
}

async function dispatch(req: NextRequest, slug: string[]) {
  const store = getDemoStore()
  const method = req.method.toUpperCase()
  const url = new URL(req.url)
  const sp = url.searchParams
  const route = slug.join("/")

  try {
    // ── Public endpoints ────────────────────────────────────────────
    if (method === "GET" && route === "system/health") {
      return NextResponse.json({
        status: "ok",
        database: "up",
        redis: "up",
        demo_mode: true,
        storage: "in-memory-demo",
      })
    }

    if (method === "GET" && route === "system/info") {
      return NextResponse.json({
        name: "Aushad Saathi",
        version: "0.1.0",
        ai_engine_url: "embedded",
        voice_engine_url: "embedded",
        public_backend_url: null,
      })
    }

    if (method === "POST" && route === "auth/login") {
      const body = await readJsonBody(req)
      const result = store.authenticate(String(body.username || ""), String(body.password || ""))
      return NextResponse.json(result)
    }

    // ── Authenticated endpoints ─────────────────────────────────────
    const user = store.resolveUserFromAuthHeader(req.headers.get("authorization"))

    if (method === "GET" && route === "auth/me") {
      return NextResponse.json({ user: store.serializeUser(user) })
    }

    if (method === "POST" && route === "auth/change-password") {
      const body = await readJsonBody(req)
      return NextResponse.json(
        store.changePassword(user, String(body.old_password || ""), String(body.new_password || ""))
      )
    }

    // ── Dashboards ──────────────────────────────────────────────────
    if (method === "GET" && route === "dashboards/overview") {
      return ok(store.getDashboardOverview(user))
    }

    if (method === "GET" && route === "dashboards/stock-heat") {
      const rows = store.getStockHeat(user, sp.get("scope"))
      return okList(rows, rows.length)
    }

    // ── Facilities ──────────────────────────────────────────────────
    if (method === "GET" && route === "facilities") {
      let facs = store.getVisibleFacilities(user)
      const districtId = sp.get("district_id")
      const stateCode = sp.get("state_code")
      const facType = sp.get("facility_type")
      if (districtId) facs = facs.filter((f) => f.district_id === Number(districtId))
      if (stateCode) facs = facs.filter((f) => f.state_code === stateCode)
      if (facType) facs = facs.filter((f) => f.facility_type === facType)

      const heat = new Map(store.getStockHeat(user, "national").map((r) => [r.facility_code, r]))
      const data = [...facs]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((f) => ({
          ...f,
          medicines_tracked: heat.get(f.facility_code)?.medicines_tracked ?? 0,
        }))
      return okList(data, data.length)
    }

    if (method === "GET" && slug[0] === "facilities" && slug.length === 2) {
      const id = Number(slug[1])
      const fac = store.facilities.find((f) => f.id === id)
      if (!fac) throw new ApiError(404, "facility not found")
      return ok(fac)
    }

    // ── Districts ───────────────────────────────────────────────────
    if (method === "GET" && route === "districts") {
      let rows = [...store.districts]
      if (user.access_scope === "district" && user.district_id) {
        rows = rows.filter((d) => d.id === user.district_id)
      } else if (user.access_scope === "state" && user.state_code) {
        rows = rows.filter((d) => d.state_code === user.state_code)
      }
      const data = rows.map((d) => ({
        ...d,
        facility_count: store.facilities.filter((f) => f.district_id === d.id).length,
      }))
      return okList(data, data.length)
    }

    // ── Medicines ───────────────────────────────────────────────────
    if (method === "GET" && route === "medicines") {
      let rows = [...store.medicines]
      const cat = sp.get("category")
      const crit = sp.get("criticality")
      const search = sp.get("search")?.trim().toLowerCase()
      if (cat) rows = rows.filter((m) => m.category === cat)
      if (crit) rows = rows.filter((m) => m.criticality === crit)
      if (search) {
        rows = rows.filter(
          (m) =>
            m.name.toLowerCase().includes(search) || m.medicine_code.toLowerCase().includes(search)
        )
      }
      rows.sort((a, b) => a.name.localeCompare(b.name))
      return okList(rows, rows.length)
    }

    // ── Inventory ───────────────────────────────────────────────────
    if (method === "GET" && route === "inventory/balances") {
      const res = store.listBalances(user, {
        search: sp.get("search") || undefined,
        facility: sp.get("facility_code") || sp.get("facility") || undefined,
        medicine: sp.get("medicine_code") || sp.get("medicine") || undefined,
        page: Number(sp.get("page") || 1),
        limit: Number(sp.get("limit") || 50),
      })
      return okList(res.data, res.total)
    }

    if (method === "GET" && route === "inventory/history") {
      const facCode = sp.get("facility_code")
      const medCode = sp.get("medicine_code")
      const rows = store.ledger.filter(
        (e) => (!facCode || e.facility_code === facCode) && (!medCode || e.medicine_code === medCode)
      )
      return okList(rows, rows.length)
    }

    if (method === "POST" && route === "inventory/movement") {
      const body = await readJsonBody(req)
      const entry = store.postMovement(user, {
        facility_code: String(body.facility_code || ""),
        medicine_code: String(body.medicine_code || ""),
        delta: Number(body.delta),
        reason: String(body.reason || "ADJUSTMENT"),
        source: body.source ? String(body.source) : "OPERATIONAL",
        occurred_at: body.occurred_at ? String(body.occurred_at) : undefined,
        note: body.note ? String(body.note) : undefined,
      })
      return ok(entry)
    }

    // ── Alerts ──────────────────────────────────────────────────────
    if (method === "GET" && route === "alerts") {
      const visibleIds = new Set(store.getVisibleFacilities(user).map((f) => f.id))
      // Reconcile alerts from the current ledger before listing them so the
      // Alerts page cannot drift from the balances shown in Inventory.
      store.runStockAlertPass(visibleIds)
      const visibleAlerts = store.getVisibleAlerts(user)
      const status = sp.get("status")?.trim().toUpperCase()
      const severity = sp.get("severity")?.trim().toUpperCase()
      const type = sp.get("type")?.trim().toUpperCase()
      const search = sp.get("search")?.trim().toLowerCase()
      const page = Math.max(1, Number(sp.get("page") || 1))
      const limit = Math.max(1, Math.min(200, Number(sp.get("limit") || 50)))

      let rows = [...visibleAlerts]
      if (status) rows = rows.filter((a) => a.status === status)
      if (severity) rows = rows.filter((a) => a.severity === severity)
      if (type) rows = rows.filter((a) => a.alert_type === type)
      if (search) {
        rows = rows.filter((a) =>
          `${a.title} ${a.message} ${a.facility_code || ""} ${a.medicine_code || ""} ${a.district || ""}`
            .toLowerCase()
            .includes(search)
        )
      }
      const sevRank: Record<string, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3, INFO: 4 }
      rows.sort(
        (a, b) =>
          (sevRank[a.severity] ?? 9) - (sevRank[b.severity] ?? 9) ||
          b.created_at.localeCompare(a.created_at)
      )
      const start = (page - 1) * limit
      return okList(rows.slice(start, start + limit), rows.length)
    }

    if (method === "PATCH" && slug[0] === "alerts" && slug[2] === "status" && slug.length === 3) {
      const id = Number(slug[1])
      const body = await readJsonBody(req)
      const alert = store.alerts.find((a) => a.id === id)
      if (!alert) throw new ApiError(404, "alert not found")
      const nextStatus = String(body.status || "").toUpperCase()
      if (!["OPEN", "ACK", "CLOSED"].includes(nextStatus)) {
        throw new ApiError(400, "invalid alert status")
      }
      alert.status = nextStatus as "OPEN" | "ACK" | "CLOSED"
      return ok({ alert_id: alert.id, status: alert.status })
    }

    // ── Transfers ───────────────────────────────────────────────────
    if (method === "GET" && route === "transfers") {
      const status = sp.get("status")?.trim().toUpperCase()
      const facCode = sp.get("facility_code")?.trim()
      const page = Math.max(1, Number(sp.get("page") || 1))
      const limit = Math.max(1, Math.min(200, Number(sp.get("limit") || 50)))

      let rows = [...store.transfers]
      if (status) rows = rows.filter((t) => t.status === status)
      if (facCode) {
        rows = rows.filter((t) => t.from_facility_code === facCode || t.to_facility_code === facCode)
      }
      const start = (page - 1) * limit
      return okList(rows.slice(start, start + limit), rows.length)
    }

    if (method === "POST" && route === "transfers") {
      const body = await readJsonBody(req)
      const created = store.createTransfer(user, {
        from_facility_code: String(body.from_facility_code || ""),
        to_facility_code: String(body.to_facility_code || ""),
        medicine_code: String(body.medicine_code || ""),
        quantity: Number(body.quantity),
        priority: body.priority,
        reason: body.reason ? String(body.reason) : undefined,
        optimization_source: body.optimization_source ? String(body.optimization_source) : undefined,
        stock_request_id: body.stock_request_id ? Number(body.stock_request_id) : undefined,
      })
      return ok(created)
    }

    if (method === "POST" && slug[0] === "transfers" && slug.length === 3) {
      const id = Number(slug[1])
      const action = slug[2]
      const body = await readJsonBody(req)
      const updated = store.actOnTransfer(user, id, action, body.note ? String(body.note) : undefined)
      return ok(updated)
    }

    // ── Forecasts ───────────────────────────────────────────────────
    if (method === "GET" && route === "forecasts/runs") {
      return okList(store.forecastRuns, store.forecastRuns.length)
    }

    if (method === "POST" && route === "forecasts/runs") {
      const body = await readJsonBody(req)
      const horizon = Math.max(1, Math.min(90, Number(body.horizon_days || 14)))
      const run = store.createForecastRun(horizon, "MANUAL")
      return ok(run)
    }

    if (
      method === "GET" &&
      slug[0] === "forecasts" &&
      slug[1] === "runs" &&
      slug[3] === "predictions" &&
      slug.length === 4
    ) {
      const runId = Number(slug[2])
      const facCode = sp.get("facility_code")
      const medCode = sp.get("medicine_code")
      const limit = Math.max(1, Math.min(500, Number(sp.get("limit") || 500)))
      let rows = store.forecastPredictions.filter((p) => p.forecast_run_id === runId)
      if (facCode) rows = rows.filter((p) => p.facility_code === facCode)
      if (medCode) rows = rows.filter((p) => p.medicine_code === medCode)
      return okList(rows.slice(0, limit), rows.length)
    }

    // ── Anomalies ───────────────────────────────────────────────────
    if (method === "GET" && route === "anomalies") {
      const visibleIds = new Set(store.getVisibleFacilities(user).map((f) => f.id))
      const search = sp.get("search")?.trim().toLowerCase()
      const kind = sp.get("kind")?.trim().toUpperCase()
      const facility = sp.get("facility")?.trim()

      let rows = store.anomalies.filter((a) => visibleIds.has(a.facility_id))
      if (kind) rows = rows.filter((a) => a.kind === kind)
      if (facility) rows = rows.filter((a) => a.facility_code === facility)
      if (search) {
        rows = rows.filter((a) =>
          `${a.facility_code} ${a.medicine_code} ${a.explanation}`.toLowerCase().includes(search)
        )
      }
      return okList(rows, rows.length)
    }

    // ── Operational (Footfall / Staff / Beds) ───────────────────────
    if (method === "GET" && route === "operational/footfall") {
      const visibleIds = new Set(store.getVisibleFacilities(user).map((f) => f.id))
      const rows = store.footfall.filter((r) => visibleIds.has(r.facility_id))
      return okList(rows, rows.length)
    }

    if (method === "POST" && route === "operational/footfall") {
      const body = await readJsonBody(req)
      const fac = store.facilities.find((f) => f.facility_code === body.facility_code)
      if (!fac) throw new ApiError(404, "facility not found")
      const row = {
        id: Date.now(),
        facility_id: fac.id,
        facility_code: fac.facility_code,
        facility_name: fac.name,
        log_date: String(body.log_date || new Date().toISOString().slice(0, 10)),
        opd_count: Number(body.opd_count || 0),
        ipd_count: Number(body.ipd_count || 0),
        deliveries: Number(body.deliveries || 0),
        provenance: "OPERATIONAL",
      }
      store.footfall.unshift(row)
      return ok(row)
    }

    if (method === "GET" && route === "operational/staff") {
      const visibleIds = new Set(store.getVisibleFacilities(user).map((f) => f.id))
      const rows = store.staffAttendance.filter((r) => visibleIds.has(r.facility_id))
      return okList(rows, rows.length)
    }

    if (method === "POST" && route === "operational/staff") {
      const body = await readJsonBody(req)
      const staffId = Number(body.staff_id)
      const fac = store.facilities.find((f) => f.staff.some((s) => s.id === staffId))
      const member = fac?.staff.find((s) => s.id === staffId)
      if (!fac || !member) throw new ApiError(404, "staff member not found")
      const row = {
        id: Date.now(),
        facility_id: fac.id,
        facility_code: fac.facility_code,
        facility_name: fac.name,
        staff_id: member.id,
        staff_name: member.full_name,
        staff_category: member.staff_category,
        log_date: String(body.log_date || new Date().toISOString().slice(0, 10)),
        present: Boolean(body.present),
        shift: String(body.shift || member.shift),
        provenance: "OPERATIONAL",
      }
      store.staffAttendance.unshift(row)
      return ok(row)
    }

    if (method === "GET" && route === "operational/beds") {
      const visibleIds = new Set(store.getVisibleFacilities(user).map((f) => f.id))
      const rows = store.bedStatus.filter((r) => visibleIds.has(r.facility_id))
      return okList(rows, rows.length)
    }

    if (method === "POST" && route === "operational/beds") {
      const body = await readJsonBody(req)
      const fac = store.facilities.find((f) => f.facility_code === body.facility_code)
      if (!fac) throw new ApiError(404, "facility not found")
      const total = Number(body.total_beds || 0)
      const occupied = Number(body.occupied_beds || 0)
      if (occupied > total) throw new ApiError(400, "occupied_beds cannot exceed total_beds")
      const row = {
        id: Date.now(),
        facility_id: fac.id,
        facility_code: fac.facility_code,
        facility_name: fac.name,
        log_date: String(body.log_date || new Date().toISOString().slice(0, 10)),
        total_beds: total,
        occupied_beds: occupied,
        oxygen_beds: Number(body.oxygen_beds || 0),
        icu_beds: Number(body.icu_beds || 0),
        occupancy_pct: total > 0 ? Number(((occupied / total) * 100).toFixed(1)) : null,
        provenance: "OPERATIONAL",
      }
      store.bedStatus.unshift(row)
      return ok(row)
    }

    // ── Notifications ───────────────────────────────────────────────
    if (method === "GET" && route === "notifications") {
      const rows = store.notifications.filter((n) => n.user_id === user.id)
      const unread = rows.filter((n) => !n.read_at).length
      return okList(rows, rows.length, { unread })
    }

    if (method === "POST" && slug[0] === "notifications" && slug[2] === "read" && slug.length === 3) {
      const id = Number(slug[1])
      const notif = store.notifications.find((n) => n.id === id && n.user_id === user.id)
      if (!notif) throw new ApiError(404, "notification not found")
      notif.read_at = new Date().toISOString()
      return ok({ notif_id: id, read: true })
    }

    // ── Federated Learning ──────────────────────────────────────────
    if (method === "GET" && route === "federated/rounds") {
      return okList(store.federatedRounds, store.federatedRounds.length)
    }

    if (method === "POST" && route === "federated/run") {
      const body = await readJsonBody(req)
      const numRounds = Math.max(1, Math.min(20, Number(body.num_rounds || 3)))
      const numClients = Math.max(2, Math.min(50, Number(body.num_clients || 5)))
      return ok(store.runFederatedRounds(numRounds, numClients))
    }

    // ── AI & Voice ──────────────────────────────────────────────────
    if (method === "POST" && route === "ai/optimize/transfers") {
      const body = await readJsonBody(req)
      const districtId = Number(body.district_id)
      const horizon = Number(body.horizon_days || 14)
      return ok(store.solveTransfers(districtId, horizon))
    }

    if (method === "POST" && route === "ai/extract") {
      const body = await readJsonBody(req)
      const transcript = String(body.transcript || "").trim()
      if (!transcript) throw new ApiError(400, "transcript is required")
      const extracted = store.extractVoiceText(
        transcript,
        body.facility_code ? String(body.facility_code) : null,
        body.language_hint ? String(body.language_hint) : null
      )
      return ok({ extracted })
    }

    if (method === "GET" && route === "voice/health") {
      const voiceEngineUrl = (
        process.env.VOICE_ENGINE_URL ||
        process.env.NEXT_PUBLIC_VOICE_ENGINE_URL ||
        "https://aushad-voice-engine.onrender.com"
      ).replace(/\/+$/, "")
      try {
        const res = await fetch(`${voiceEngineUrl}/health`, { signal: AbortSignal.timeout(12_000) })
        if (res.ok) {
          const data = await res.json().catch(() => ({}))
          return ok({ voice_engine: "online", gemini_configured: Boolean(data?.gemini_configured ?? true) })
        }
      } catch {
        // waking or unreachable
      }
      return ok({ voice_engine: "waking", gemini_configured: false })
    }

    if (method === "GET" && slug[0] === "voice" && slug[1] === "tts" && slug[2] === "file" && slug.length === 4) {
      const voiceEngineUrl = (
        process.env.VOICE_ENGINE_URL ||
        process.env.NEXT_PUBLIC_VOICE_ENGINE_URL ||
        "https://aushad-voice-engine.onrender.com"
      ).replace(/\/+$/, "")
      const safeFile = slug[3].replace(/[^a-zA-Z0-9._-]/g, "")
      const audioRes = await fetch(`${voiceEngineUrl}/v1/tts/file/${safeFile}`, {
        signal: AbortSignal.timeout(15_000),
      }).catch(() => null)
      if (!audioRes || !audioRes.ok) {
        throw new ApiError(404, "Audio file not found")
      }
      return new NextResponse(await audioRes.arrayBuffer(), {
        status: 200,
        headers: { "Content-Type": "audio/mpeg" },
      })
    }

    if (method === "GET" && route === "voice/requests") {
      const rows = store.listVoiceStockRequests(user)
      return okList(rows, rows.length)
    }

    if (method === "POST" && route === "voice/requests") {
      const body = await readJsonBody(req)
      const requests = store.createVoiceStockRequests(user, {
        facility_code: body.facility_code ? String(body.facility_code) : null,
        transcript: String(body.transcript || ""),
        urgency: body.urgency ? String(body.urgency) : undefined,
        items: Array.isArray(body.items) ? body.items : [],
      })
      return ok({ requests, count: requests.length })
    }

    if (method === "POST" && route === "voice/submit") {
      const body = await readJsonBody(req)
      const audioBase64 = String(body.audio_base64 || "")
      if (!audioBase64) throw new ApiError(400, "Audio recording is required.")

      const voiceEngineUrl = (
        process.env.VOICE_ENGINE_URL ||
        process.env.NEXT_PUBLIC_VOICE_ENGINE_URL ||
        "https://aushad-voice-engine.onrender.com"
      ).replace(/\/+$/, "")

      let voiceResult: any = null
      let fallbackUsed = false
      try {
        const voiceResponse = await fetch(`${voiceEngineUrl}/v1/process`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            audio_base64: audioBase64,
            facility_code: body.facility_code ? String(body.facility_code) : null,
            language_hint: body.language_hint ? String(body.language_hint) : null,
            mime_type: body.mime_type ? String(body.mime_type) : null,
            synthesize_speech: true,
          }),
          signal: AbortSignal.timeout(75_000),
        })
        if (voiceResponse.status === 422) {
          const errBody = await voiceResponse.json().catch(() => ({}))
          throw new ApiError(422, errBody.detail || "No speech was recognized. Record a longer, clearer update and try again.")
        }
        if (voiceResponse.ok) {
          voiceResult = await voiceResponse.json().catch(() => null)
        } else {
          fallbackUsed = true
        }
      } catch (err) {
        if (err instanceof ApiError) throw err
        fallbackUsed = true
      }

      if (!voiceResult?.transcript) {
        fallbackUsed = true
      }

      const rawTts = voiceResult?.tts_audio ? String(voiceResult.tts_audio) : null
      const ttsAudio = rawTts && rawTts.startsWith("/v1/tts/file/")
        ? `/voice/tts/file/${rawTts.split("/").pop()}`
        : rawTts

      const transcript = voiceResult?.transcript ? String(voiceResult.transcript).trim() : ""
      const extracted =
        voiceResult?.extracted ||
        (transcript
          ? store.extractVoiceText(
              transcript,
              body.facility_code ? String(body.facility_code) : null,
              body.language_hint ? String(body.language_hint) : null
            )
          : null)

      return ok({
        id: Date.now(),
        submission_code: `VS-${Math.floor(Date.now() / 1000)}`,
        stt_status: transcript ? "COMPLETED" : "OFFLINE",
        extraction_status: extracted ? "COMPLETED" : "PENDING",
        stt_transcript: transcript,
        transcript,
        extraction_json: extracted,
        extracted,
        urgency: extracted?.urgency || "MEDIUM",
        fallback_used: fallbackUsed,
        tts_audio: ttsAudio,
        created_at: new Date().toISOString(),
      })
    }

    return NextResponse.json({ detail: `Route not found: ${method} /api/v1/${route}` }, { status: 404 })
  } catch (err) {
    return handleError(err)
  }
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await ctx.params
  return dispatch(req, slug)
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await ctx.params
  return dispatch(req, slug)
}

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await ctx.params
  return dispatch(req, slug)
}

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await ctx.params
  return dispatch(req, slug)
}
