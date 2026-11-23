"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import { AppShell } from "@/components/layout/app-shell"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { EmptyState } from "@/components/ui/empty-state"
import { SourceBadge } from "@/components/ui/source-badge"
import { Mic, MicOff, Volume2, RotateCcw, AlertCircle, CheckCircle } from "lucide-react"

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "/api/v1"

async function fetchJson<T>(url: string, options?: RequestInit): Promise<T> {
  const token = localStorage.getItem("access_token")
  const response = await fetch(`${API_BASE}${url}`, {
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...options?.headers },
    ...options,
  })
  if (!response.ok) {
    const err = await response.json().catch(() => ({ detail: "Request failed" }))
    throw new Error(err.detail || `Request failed: ${response.status}`)
  }
  return response.json()
}

export default function VoicePage() {
  const [isRecording, setIsRecording] = React.useState(false)
  const [transcript, setTranscript] = React.useState("")
  const [extracted, setExtracted] = React.useState<any>(null)
  const [ttsAudio, setTtsAudio] = React.useState<string | null>(null)
  const [processing, setProcessing] = React.useState(false)
  const [error, setError] = React.useState("")
  const [success, setSuccess] = React.useState("")
  const [facilityCode, setFacilityCode] = React.useState("")
  const mediaRecorderRef = React.useRef<MediaRecorder | null>(null)
  const audioChunksRef = React.useRef<Blob[]>([])
  const audioRef = React.useRef<HTMLAudioElement>(null)

  const facilitiesQuery = useQuery({
    queryKey: ["facilities"],
    queryFn: () => fetchJson<{ data: any[] }>("/facilities").then((result) => result.data ?? []),
  })

  const blobToBase64 = (blob: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onloadend = () => resolve((reader.result as string).split(",")[1])
      reader.onerror = reject
      reader.readAsDataURL(blob)
    })

  const processAudio = async (audioBase64: string) => {
    setProcessing(true)
    setError("")
    setSuccess("")
    try {
      const response = await fetch(`${API_BASE}/voice/submit`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${localStorage.getItem("access_token")}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ audio_base64: audioBase64, facility_code: facilityCode || null, language_hint: "hi" }),
      })
      if (!response.ok) throw new Error("Voice processing failed")
      const envelope = await response.json()
      const data = envelope.data || envelope
      setTranscript(data.transcript || data.stt_transcript || "")
      setExtracted(data.extracted || data.extraction_json || null)
      if (data.tts_audio) setTtsAudio(`${API_BASE}${data.tts_audio}`)
      if (data.fallback_used) setError("Voice engine offline; the report used fallback extraction.")
      else setSuccess("Recording processed successfully.")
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
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Microphone recording is not supported in this browser")
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const recorder = new MediaRecorder(stream, { mimeType: "audio/webm" })
      mediaRecorderRef.current = recorder
      audioChunksRef.current = []
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunksRef.current.push(event.data)
      }
      recorder.onstop = async () => {
        const blob = new Blob(audioChunksRef.current, { type: "audio/webm" })
        const base64 = await blobToBase64(blob)
        await processAudio(base64)
        stream.getTracks().forEach((track) => track.stop())
      }
      recorder.start(100)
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
    setError("")
    setSuccess("")
    try {
      const response = await fetch(`${API_BASE}/ai/extract`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${localStorage.getItem("access_token")}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ transcript, facility_code: facilityCode || null, language_hint: "hi" }),
      })
      if (!response.ok) throw new Error("Extraction failed")
      const envelope = await response.json()
      setExtracted(envelope.data?.extracted || envelope.extracted || null)
      setSuccess("Text extracted. Review and confirm items below.")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Extraction failed")
    } finally {
      setProcessing(false)
    }
  }

  const updateItem = (index: number, field: "medicine" | "qty" | "action", value: string) => {
    setExtracted((current: any) => ({
      ...current,
      items: (current?.items || []).map((item: any, itemIndex: number) =>
        itemIndex === index ? { ...item, [field]: field === "qty" ? Number(value) : value } : item
      ),
    }))
  }

  const confirmItems = () => {
    setSuccess("Extracted items confirmed. Correct any remaining details before saving stock.")
  }

  const clearAll = () => {
    setTranscript("")
    setExtracted(null)
    setTtsAudio(null)
    setError("")
    setSuccess("")
  }

  const items = extracted?.items ?? []

  return (
    <AppShell>
      <div className="mx-auto max-w-[760px] space-y-4 pb-24 sm:space-y-6">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h1 className="carbon-display-md text-[32px]">Voice Reports / आवाज़ रिपोर्ट</h1>
            <p className="text-[14px] text-ink-muted">Hindi / English stock reporting</p>
          </div>
          <Badge variant={isRecording ? "destructive" : "success"}>{isRecording ? "Recording" : "Ready"}</Badge>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Facility / सुविधा</CardTitle>
          </CardHeader>
          <CardContent>
            <Label htmlFor="voice-facility">Facility (optional) / सुविधा</Label>
            <Select value={facilityCode} onValueChange={setFacilityCode}>
              <SelectTrigger id="voice-facility" className="mt-2"><SelectValue placeholder="Auto-detect / अपने आप पहचानें" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="">Auto-detect</SelectItem>
                {(facilitiesQuery.data ?? []).map((facility: any) => (
                  <SelectItem key={facility.facility_code} value={facility.facility_code}>{facility.facility_code} - {facility.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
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
          <div role="status" className="border-l-2 border-primary bg-surface-1 p-4 text-[14px] text-ink">
            Processing / प्रसंस्करण हो रहा है...
          </div>
        )}
        {error && (
          <div role="alert" className="flex items-start gap-2 border-l-2 border-error bg-surface-1 p-4 text-[14px] text-ink">
            <AlertCircle className="h-5 w-5 shrink-0 text-error" /><span>{error}</span>
          </div>
        )}
        {success && (
          <div role="status" className="flex items-start gap-2 border-l-2 border-success bg-surface-1 p-4 text-[14px] text-ink">
            <CheckCircle className="h-5 w-5 shrink-0 text-success" /><span>{success}</span>
          </div>
        )}

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Transcript / लेख</CardTitle>
            {transcript && <Badge variant="secondary">{transcript.length} chars</Badge>}
          </CardHeader>
          <CardContent>
            <textarea
              className="min-h-32 w-full resize-y rounded-none border-0 border-b border-hairline-strong bg-surface-1 p-4 text-[16px] text-ink focus-visible:border-b-2 focus-visible:border-primary focus-visible:outline-none"
              placeholder="Speak or enter Hindi / English text / बोलें या लिखें"
              value={transcript}
              onChange={(event) => setTranscript(event.target.value)}
            />
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="outline" onClick={extractText} disabled={processing || !transcript.trim()}>
                Extract / निकालन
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
                            </SelectContent>
                          </Select>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                  <Button className="w-full sm:w-auto" onClick={confirmItems}>
                    <CheckCircle className="mr-2 h-4 w-4" />Confirm items / पुष्टि करें
                  </Button>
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
            {items.length > 0 && (
              <Button type="button" variant="outline" className="flex-1" onClick={confirmItems}>
                Confirm / पुष्टि
              </Button>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  )
}
