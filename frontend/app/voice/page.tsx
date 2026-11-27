"use client"

import * as React from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { AppShell } from "@/components/layout/app-shell"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { EmptyState } from "@/components/ui/empty-state"
import { SourceBadge } from "@/components/ui/source-badge"
import { resolveMedicineCode } from "@/lib/voice-extractor"
import { Mic, MicOff, Volume2, RotateCcw, AlertCircle, CheckCircle, Package } from "lucide-react"

const RAW_API_BASE = (process.env.NEXT_PUBLIC_API_BASE || "/api/v1").replace(/\/+$/, "")
const API_BASE =
  RAW_API_BASE.startsWith("http") && !RAW_API_BASE.endsWith("/api/v1")
    ? `${RAW_API_BASE}/api/v1`
    : RAW_API_BASE

function authHeaders(extra?: HeadersInit): HeadersInit {
  const token = typeof window !== "undefined" ? localStorage.getItem("access_token") : null
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extra,
  }
}

async function fetchJson<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${url}`, {
    ...options,
    headers: authHeaders(options?.headers),
  })
  if (!response.ok) {
    const err = await response.json().catch(() => null)
    throw new Error(err?.detail || `Request failed: ${response.status}`)
  }
  return response.json()
}

function asArrayData(value: unknown): any[] {
  if (Array.isArray(value)) return value
  if (value && typeof value === "object") {
    const data = (value as { data?: unknown }).data
    if (Array.isArray(data)) return data
  }
  return []
}

function pickSupportedAudioMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
    return undefined
  }
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus", "audio/ogg"]
  return candidates.find((type) => MediaRecorder.isTypeSupported(type))
}

export default function VoicePage() {
  const queryClient = useQueryClient()
  const [isRecording, setIsRecording] = React.useState(false)
  const [transcript, setTranscript] = React.useState("")
  const [extracted, setExtracted] = React.useState<any>(null)
  const [ttsAudio, setTtsAudio] = React.useState<string | null>(null)
  const [processing, setProcessing] = React.useState(false)
  const [engineStatus, setEngineStatus] = React.useState<"checking" | "online" | "waking">("checking")
  const [submittingRequest, setSubmittingRequest] = React.useState(false)
  const [requestSubmitted, setRequestSubmitted] = React.useState(false)
  const [submittingStock, setSubmittingStock] = React.useState(false)
  const [stockSubmitted, setStockSubmitted] = React.useState(false)
  const [error, setError] = React.useState("")
  const [success, setSuccess] = React.useState("")
  const [facilityCode, setFacilityCode] = React.useState("")
  const [languageHint, setLanguageHint] = React.useState("auto")
  const mediaRecorderRef = React.useRef<MediaRecorder | null>(null)
  const mimeTypeRef = React.useRef<string>("audio/webm")
  const audioChunksRef = React.useRef<Blob[]>([])
  const audioRef = React.useRef<HTMLAudioElement>(null)

  const facilitiesQuery = useQuery<unknown, Error, any[]>({
    queryKey: ["facilities"],
    queryFn: async () => asArrayData(await fetchJson<unknown>("/facilities")),
    select: asArrayData,
  })

  // Gently wake Render voice-engine on mount so it is ready before recording finishes.
  React.useEffect(() => {
    let active = true
    const wakeEngine = async () => {
      try {
        const res = await fetch(`${API_BASE}/voice/health`, { headers: authHeaders() })
        const env = await res.json().catch(() => null)
        const state = env?.data?.voice_engine
        if (!active) return
        if (state === "online") {
          setEngineStatus("online")
        } else {
          setEngineStatus("waking")
          window.setTimeout(async () => {
            if (!active) return
            const retry = await fetch(`${API_BASE}/voice/health`, { headers: authHeaders() }).catch(() => null)
            const retryEnv = retry ? await retry.json().catch(() => null) : null
            if (active && retryEnv?.data?.voice_engine === "online") {
              setEngineStatus("online")
            }
          }, 12_000)
        }
      } catch {
        if (active) setEngineStatus("waking")
      }
    }
    wakeEngine()
    return () => {
      active = false
    }
  }, [])

  const blobToBase64 = (blob: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onloadend = () => {
        const result = String(reader.result || "")
        const comma = result.indexOf(",")
        resolve(comma >= 0 ? result.slice(comma + 1) : result)
      }
      reader.onerror = reject
      reader.readAsDataURL(blob)
    })

  const processAudio = async (audioBase64: string, mimeType: string) => {
    setProcessing(true)
    setRequestSubmitted(false)
    setStockSubmitted(false)
    setError("")
    setSuccess("")
    try {
      const response = await fetch(`${API_BASE}/voice/submit`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          audio_base64: audioBase64,
          mime_type: mimeType,
          facility_code: facilityCode || null,
          language_hint: languageHint === "auto" ? null : languageHint,
        }),
      })
      const envelope = await response.json().catch(() => null)
      if (!response.ok) {
        if (response.status === 502 || response.status === 504) {
          throw new Error(
            "Voice engine is waking up on Render free tier (~50s). Wait a few seconds and try recording again, or type your report below and click Extract."
          )
        }
        throw new Error(envelope?.detail || `Voice processing failed (${response.status})`)
      }
      const data = envelope?.data || envelope || {}
      const transcriptText = data.transcript || data.stt_transcript || ""
      const extractedData = data.extracted || data.extraction_json || null
      setTranscript(transcriptText)
      setExtracted(extractedData)
      setEngineStatus(data.fallback_used ? "waking" : "online")
      if (data.tts_audio) {
        setTtsAudio(
          String(data.tts_audio).startsWith("http") ? data.tts_audio : `${API_BASE}${data.tts_audio}`
        )
      }
      if (data.fallback_used) {
        if (!transcriptText && (!extractedData?.items || extractedData.items.length === 0)) {
          setError(
            extractedData?.notes && !String(extractedData.notes).includes("offline")
              ? String(extractedData.notes)
              : "Voice engine is waking up on Render free tier (~50s). Try recording once more, or type your report in the transcript box below and click Extract."
          )
        } else {
          setSuccess("Recording processed with local fallback extraction. Review and edit items below.")
        }
      } else {
        setSuccess("Recording processed successfully.")
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Processing failed")
    } finally {
      setProcessing(false)
    }
  }

  const startRecording = async () => {
    setError("")
    setSuccess("")
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
        throw new Error("Microphone recording is not supported in this browser")
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const preferredMime = pickSupportedAudioMimeType()
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream)
      mimeTypeRef.current = recorder.mimeType || preferredMime || "audio/webm"
      mediaRecorderRef.current = recorder
      audioChunksRef.current = []
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunksRef.current.push(event.data)
      }
      recorder.onstop = async () => {
        try {
          const actualMime = mimeTypeRef.current || "audio/webm"
          const blob = new Blob(audioChunksRef.current, { type: actualMime })
          if (blob.size < 100) {
            setError("Recording was too short or empty. Speak clearly for at least 1–2 seconds and try again.")
            return
          }
          const base64 = await blobToBase64(blob)
          await processAudio(base64, actualMime)
        } finally {
          stream.getTracks().forEach((track) => track.stop())
        }
      }
      recorder.start(250)
      setIsRecording(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Microphone access denied")
    }
  }

  const stopRecording = () => {
    if (mediaRecorderRef.current?.state !== "inactive") mediaRecorderRef.current?.stop()
    setIsRecording(false)
  }

  const extractText = async () => {
    if (!transcript.trim()) {
      setError("Enter Hindi or English text to extract.")
      return
    }
    setProcessing(true)
    setRequestSubmitted(false)
    setStockSubmitted(false)
    setError("")
    setSuccess("")
    try {
      const response = await fetch(`${API_BASE}/ai/extract`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          transcript,
          facility_code: facilityCode || null,
          language_hint: languageHint === "auto" ? null : languageHint,
        }),
      })
      const envelope = await response.json().catch(() => null)
      if (!response.ok) throw new Error(envelope?.detail || "Extraction failed")
      setExtracted(envelope?.data?.extracted || envelope?.extracted || null)
      setSuccess("Text extracted. Review and confirm items below.")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Extraction failed")
    } finally {
      setProcessing(false)
    }
  }

  const items = extracted?.items ?? []
  const shortageItems = items.filter((item: any) => item.action === "shortage")
  const stockUpdateItems = items.filter((item: any) => item.action !== "shortage")

  const updateItem = (index: number, field: "medicine" | "qty" | "action", value: string) => {
    setRequestSubmitted(false)
    setStockSubmitted(false)
    setExtracted((current: any) => ({
      ...current,
      items: (current?.items || []).map((item: any, itemIndex: number) =>
        itemIndex === index
          ? {
              ...item,
              ...(field === "medicine" ? { medicine_code: undefined } : {}),
              [field]: field === "qty" ? Number(value) : value,
            }
          : item
      ),
    }))
  }

  const submitShortageRequests = async () => {
    if (shortageItems.length === 0) {
      setError("Mark at least one item as Shortage / needed before sending it to the district.")
      return
    }

    setSubmittingRequest(true)
    setError("")
    setSuccess("")
    try {
      const activeFacility = facilityCode || extracted?.facility_code || "MH-13-PHC-036"
      const response = await fetch(`${API_BASE}/voice/requests`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          facility_code: activeFacility,
          transcript: transcript || "Frontline voice shortage request",
          urgency: extracted?.urgency || "HIGH",
          items: shortageItems,
        }),
      })
      const envelope = await response.json().catch(() => null)
      if (!response.ok) throw new Error(envelope?.detail || "Could not send the request to the district")
      const requests = envelope?.data?.requests || envelope?.requests || []
      const requestCodes = requests.map((request: any) => request.request_code).filter(Boolean).join(", ")
      const districtLabel =
        typeof requests[0]?.district_name === "string"
          ? requests[0].district_name
          : requests[0]?.district_name?.name || "the district"
      await queryClient.invalidateQueries({ queryKey: ["voice-requests"] })
      setRequestSubmitted(true)
      setSuccess(
        `${requests.length} shortage request${requests.length === 1 ? "" : "s"} sent to ${districtLabel}${requestCodes ? ` (${requestCodes})` : ""}. No stock changed.`
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the request to the district")
    } finally {
      setSubmittingRequest(false)
    }
  }

  const submitStockUpdates = async () => {
    if (stockUpdateItems.length === 0) {
      setError("No received, dispensed, or adjustment items to apply.")
      return
    }

    setSubmittingStock(true)
    setError("")
    setSuccess("")
    try {
      const activeFacility = facilityCode || extracted?.facility_code || "MH-13-PHC-036"
      let appliedCount = 0
      for (const item of stockUpdateItems) {
        const qty = Math.round(Number(item.qty) || 0)
        if (qty <= 0) continue
        const delta = item.action === "dispensed" ? -qty : qty
        const reason = item.action === "dispensed" ? "DISPENSED" : item.action === "received" ? "RECEIVED" : "ADJUSTMENT"
        const medName = String(item.medicine || "").trim()
        const medCode = item.medicine_code || resolveMedicineCode(medName) || medName
        const response = await fetch(`${API_BASE}/inventory/movement`, {
          method: "POST",
          headers: authHeaders(),
          body: JSON.stringify({
            facility_code: activeFacility,
            medicine_code: medCode,
            delta,
            reason,
            note: `Voice stock report update (${item.action})`,
          }),
        })
        if (!response.ok) {
          const env = await response.json().catch(() => null)
          throw new Error(env?.detail || `Failed to update inventory for ${item.medicine}`)
        }
        appliedCount++
      }
      await queryClient.invalidateQueries({ queryKey: ["inventory-balances"] })
      setStockSubmitted(true)
      setSuccess(`Successfully posted ${appliedCount} stock movement(s) to inventory.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update stock in inventory")
    } finally {
      setSubmittingStock(false)
    }
  }

  const clearAll = () => {
    setTranscript("")
    setExtracted(null)
    setTtsAudio(null)
    setError("")
    setSuccess("")
    setRequestSubmitted(false)
    setStockSubmitted(false)
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-[760px] space-y-4 pb-24 sm:space-y-6">
        <div className="flex flex-col gap-2 border-b border-hairline pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[12px] font-medium uppercase tracking-[0.1em] text-primary">
              Frontline Capture · Hindi / English
            </p>
            <h1 className="mt-1.5 font-display text-[28px] font-semibold tracking-[-0.025em] text-ink">
              Voice Reports / आवाज़ रिपोर्ट
            </h1>
            <p className="mt-1 text-[14px] text-ink-muted">
              Speak or type stock updates to extract structured medicine quantities automatically.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={engineStatus === "online" ? "info" : "secondary"}>
              {engineStatus === "online"
                ? "Voice AI ready"
                : engineStatus === "waking"
                  ? "Waking Voice AI…"
                  : "Checking Voice AI…"}
            </Badge>
            <Badge variant={isRecording ? "destructive" : "success"}>{isRecording ? "Recording" : "Ready"}</Badge>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Facility / सुविधा</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="voice-facility">Facility (optional) / सुविधा</Label>
              <Select value={facilityCode || "auto"} onValueChange={(value) => setFacilityCode(value === "auto" ? "" : value)}>
                <SelectTrigger id="voice-facility" className="mt-2"><SelectValue placeholder="Auto-detect / अपने आप पहचानें" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">Auto-detect</SelectItem>
                  {asArrayData(facilitiesQuery.data).map((facility: any) => (
                    <SelectItem key={facility.facility_code} value={facility.facility_code}>{facility.facility_code} - {facility.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="voice-language">Speech language</Label>
              <Select value={languageHint} onValueChange={setLanguageHint}>
                <SelectTrigger id="voice-language" className="mt-2"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">Auto-detect (Hindi / English mixed)</SelectItem>
                  <SelectItem value="hi">Hindi</SelectItem>
                  <SelectItem value="en">English</SelectItem>
                </SelectContent>
              </Select>
              <p className="mt-1.5 text-[12px] text-ink-muted">Choose Hindi or English if auto-detect keeps getting the language wrong.</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex flex-col items-center p-6">
            <Button
              type="button"
              variant={isRecording ? "destructive" : "default"}
              onClick={isRecording ? stopRecording : startRecording}
              disabled={processing}
              className="h-28 w-28 rounded-full p-0"
              aria-label={isRecording ? "Stop recording" : "Start recording"}
            >
              {isRecording ? <MicOff className="h-10 w-10" /> : <Mic className="h-10 w-10" />}
            </Button>
            <p className="mt-3 text-[16px] font-semibold">
              {isRecording ? "Recording / रिकॉर्ड हो रहा है" : "Start / शुरू करें"}
            </p>
            {isRecording && <p className="mt-1 text-[14px] text-error">Tap to stop / रोकने के लिए दबाएं</p>}
          </CardContent>
        </Card>

        {processing && (
          <div role="status" className="rounded-xl border border-primary/25 bg-primary/8 px-4 py-3 text-[13px] text-primary">
            Processing / प्रसंस्करण हो रहा है...
          </div>
        )}
        {error && (
          <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-error/25 bg-error/8 px-4 py-3 text-[13px] text-error">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><span>{error}</span>
          </div>
        )}
        {success && (
          <div role="status" className="flex items-start gap-2.5 rounded-xl border border-success/25 bg-success/8 px-4 py-3 text-[13px] text-success">
            <CheckCircle className="mt-0.5 h-4 w-4 shrink-0" /><span>{success}</span>
          </div>
        )}

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Transcript / लेख</CardTitle>
            {transcript && <span className="font-mono text-[12px] text-ink-subtle tabular-nums">{transcript.length} chars</span>}
          </CardHeader>
          <CardContent>
            <p className="mb-3 text-[13px] text-ink-muted">
              Check the transcript after recording. Correct misspelled words here and click Extract, or correct the Medicine field below before sending a shortage request.
            </p>
            <textarea
              className="min-h-32 w-full resize-y rounded-xl border border-hairline-strong bg-canvas p-4 text-[15px] text-ink placeholder:text-ink-subtle transition-colors focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20"
              placeholder="Speak or enter Hindi / English text / बोलें या लिखें (e.g., PHC Kheda mein 500 Paracetamol aaye)"
              value={transcript}
              onChange={(event) => {
                setTranscript(event.target.value)
                setExtracted(null)
                setRequestSubmitted(false)
                setStockSubmitted(false)
              }}
            />
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="outline" onClick={extractText} disabled={processing || !transcript.trim()}>
                Extract / निकालें
              </Button>
              <Button variant="ghost" onClick={clearAll} disabled={!transcript && !extracted}>
                <RotateCcw className="mr-2 h-4 w-4" />Clear
              </Button>
              {ttsAudio && (
                <Button variant="ghost" onClick={() => audioRef.current?.play()}>
                  <Volume2 className="mr-2 h-4 w-4" />Play confirmation
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {extracted && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Extracted items / निकाली गई वस्तुएँ</CardTitle>
              <SourceBadge source={extracted._meta?.extractor === "GEMINI" ? "DERIVED" : "REFERENCE"} />
            </CardHeader>
            <CardContent>
              {items.length > 0 ? (
                <div className="space-y-3">
                  {items.map((item: any, index: number) => (
                    <Card key={index} className="bg-canvas">
                      <CardContent className="grid gap-3 p-4 sm:grid-cols-[1fr_120px_140px]">
                        <div>
                          <Label>Medicine / दवा</Label>
                          <Input value={item.medicine || ""} onChange={(event) => updateItem(index, "medicine", event.target.value)} className="mt-2" />
                        </div>
                        <div>
                          <Label>Quantity / मात्रा</Label>
                          <Input type="number" min="1" value={item.qty ?? ""} onChange={(event) => updateItem(index, "qty", event.target.value)} className="mt-2" />
                        </div>
                        <div>
                          <Label>Action / कार्रवाई</Label>
                          <Select value={item.action || ""} onValueChange={(value) => updateItem(index, "action", value)}>
                            <SelectTrigger className="mt-2"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="received">Received</SelectItem>
                              <SelectItem value="dispensed">Dispensed</SelectItem>
                              <SelectItem value="adjustment">Adjustment</SelectItem>
                              <SelectItem value="shortage">Shortage / needed</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                  <div className="flex flex-wrap gap-3">
                    {shortageItems.length > 0 && (
                      <Button
                        className="w-full sm:w-auto"
                        onClick={submitShortageRequests}
                        disabled={submittingRequest || requestSubmitted}
                      >
                        <CheckCircle className="mr-2 h-4 w-4" />
                        {submittingRequest
                          ? "Sending to district..."
                          : requestSubmitted
                            ? "Request sent"
                            : "Send shortage request to district"}
                      </Button>
                    )}
                    {stockUpdateItems.length > 0 && (
                      <Button
                        variant={shortageItems.length > 0 ? "outline" : "default"}
                        className="w-full sm:w-auto"
                        onClick={submitStockUpdates}
                        disabled={submittingStock || stockSubmitted}
                      >
                        <Package className="mr-2 h-4 w-4" />
                        {submittingStock
                          ? "Updating stock..."
                          : stockSubmitted
                            ? "Stock updated"
                            : "Apply stock updates to inventory"}
                      </Button>
                    )}
                  </div>
                  <p className="text-[13px] text-ink-muted">
                    {shortageItems.length > 0 && stockUpdateItems.length > 0
                      ? "Shortage items will be sent to the District Officer. Received/dispensed items will update inventory."
                      : shortageItems.length > 0
                        ? "The District Officer will review this request and decide whether to propose a transfer. Sending it does not change stock."
                        : "Received, dispensed, or adjusted items will directly update local facility inventory balances."}
                  </p>
                </div>
              ) : (
                <EmptyState title="No stock items detected" description="Correct the transcript or try extraction again." />
              )}
            </CardContent>
          </Card>
        )}

        {ttsAudio && <audio ref={audioRef} src={ttsAudio} className="hidden" />}
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-hairline bg-canvas p-3 sm:hidden">
          <div className="mx-auto flex max-w-[760px] gap-2">
            <Button
              type="button"
              variant={isRecording ? "destructive" : "default"}
              className="flex-1"
              onClick={isRecording ? stopRecording : startRecording}
              disabled={processing}
            >
              {isRecording ? <MicOff className="mr-2 h-5 w-5" /> : <Mic className="mr-2 h-5 w-5" />}
              {isRecording ? "Stop / रोकें" : "Start / शुरू"}
            </Button>
            {shortageItems.length > 0 && (
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={submitShortageRequests}
                disabled={submittingRequest || requestSubmitted}
              >
                {submittingRequest ? "Sending..." : requestSubmitted ? "Sent" : "Send request"}
              </Button>
            )}
            {stockUpdateItems.length > 0 && (
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={submitStockUpdates}
                disabled={submittingStock || stockSubmitted}
              >
                {submittingStock ? "Updating..." : stockSubmitted ? "Updated" : "Apply stock"}
              </Button>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  )
}
