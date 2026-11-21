"use client"

import * as React from "react"
import { useState, useRef, useCallback } from "react"
import { useQuery } from "@tanstack/react-query"
import { AppShell } from "@/components/layout/app-shell"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select"
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table"
import { Mic, MicOff, Volume2, VolumeX, Send, RotateCcw, CheckCircle, AlertCircle, XCircle } from "lucide-react"
import { cn } from "@/lib/utils"

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "/api/v1"

async function fetchJson<T>(url: string, options?: RequestInit): Promise<T> {
  const token = localStorage.getItem("access_token")
  const res = await fetch(`${API_BASE}${url}`, {
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...options?.headers },
    ...options,
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Request failed" }))
    throw new Error(err.detail || `Failed: ${res.status}`)
  }
  return res.json()
}

export default function VoicePage() {
  const [isRecording, setIsRecording] = useState(false)
  const [transcript, setTranscript] = useState("")
  const [extracted, setExtracted] = useState<any>(null)
  const [ttsAudio, setTtsAudio] = useState<string | null>(null)
  const [processing, setProcessing] = useState(false)
  const [error, setError] = useState("")
  const [facilityCode, setFacilityCode] = useState("")
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const audioChunksRef = useRef<Blob[]>([])
  const audioRef = useRef<HTMLAudioElement>(null)

  const { data: facilities } = useQuery({
    queryKey: ["facilities"],
    queryFn: () => fetchJson<{ data: any[] }>("/facilities").then(r => r.data ?? []),
  })

  const startRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      mediaRecorderRef.current = new MediaRecorder(stream, { mimeType: "audio/webm" })
      audioChunksRef.current = []

      mediaRecorderRef.current.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data)
      }

      mediaRecorderRef.current.onstop = async () => {
        const blob = new Blob(audioChunksRef.current, { type: "audio/webm" })
        const base64 = await blobToBase64(blob)
        await processAudio(base64)
        stream.getTracks().forEach(t => t.stop())
      }

      mediaRecorderRef.current.start(100)
      setIsRecording(true)
      setError("")
    } catch (err) {
      setError("Microphone access denied or not available")
      console.error(err)
    }
  }, [])

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop()
      setIsRecording(false)
    }
  }, [isRecording])

  const blobToBase64 = (blob: Blob): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onloadend = () => resolve((reader.result as string).split(",")[1])
      reader.onerror = reject
      reader.readAsDataURL(blob)
    })
  }

  const processAudio = async (audioBase64: string) => {
    setProcessing(true)
    setError("")
    try {
      const res = await fetch(`${API_BASE}/voice/submit`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${localStorage.getItem("access_token")}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          audio_base64: audioBase64,
          facility_code: facilityCode,
        }),
      })
      if (!res.ok) throw new Error("Voice processing failed")
      const env = await res.json()
      const data = env.data || env
      setTranscript(data.transcript || data.stt_transcript || "")
      setExtracted(data.extracted || data.extraction_json || null)
      if (data.tts_audio) {
        setTtsAudio(`${API_BASE}${data.tts_audio}`)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Processing failed")
    } finally {
      setProcessing(false)
    }
  }

  const playTTS = () => {
    if (ttsAudio && audioRef.current) {
      audioRef.current.src = ttsAudio
      audioRef.current.play()
    }
  }

  const extractText = async () => {
    if (!transcript.trim()) return
    setProcessing(true)
    try {
      const res = await fetch(`${API_BASE}/ai/extract`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${localStorage.getItem("access_token")}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ transcript, facility_code: facilityCode }),
      })
      if (!res.ok) throw new Error("Extraction failed")
      const env = await res.json()
      setExtracted(env.data?.extracted || env.extracted || null)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Extraction failed")
    } finally {
      setProcessing(false)
    }
  }

  const clearAll = () => {
    setTranscript("")
    setExtracted(null)
    setTtsAudio(null)
    setError("")
  }

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold">Voice Reports</h1>
            <p className="text-sm text-muted-foreground">Log stock movements hands-free with STT + AI extraction</p>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant={isRecording ? "destructive" : "success"}>{isRecording ? "Recording" : "Ready"}</Badge>
            <Badge variant="info">Gemini + Whisper</Badge>
          </div>
        </div>

        {/* Recording Card */}
        <Card className={cn(isRecording && "ring-2 ring-destructive")}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Mic className={cn("h-5 w-5", isRecording ? "text-destructive animate-pulse" : "text-primary")} />
              Voice Recording
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="facility">Facility (optional)</Label>
              <Select value={facilityCode} onValueChange={setFacilityCode}>
                <SelectTrigger><SelectValue placeholder="Auto-detect from your login" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="">Auto-detect</SelectItem>
                  {facilities?.map(f => <SelectItem key={f.facility_code} value={f.facility_code}>{f.facility_code} - {f.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col sm:flex-row gap-4 items-center">
              <Button
                size="lg"
                variant={isRecording ? "destructive" : "default"}
                onClick={isRecording ? stopRecording : startRecording}
                disabled={processing}
                className="w-full sm:w-auto min-w-[160px]"
              >
                {isRecording ? (
                  <> <MicOff className="h-4 w-4 mr-2" /> Stop Recording </>)
                : (
                  <> <Mic className="h-4 w-4 mr-2" /> Start Recording </>)
                }
              </Button>
              <Button
                variant="outline"
                onClick={clearAll}
                disabled={!transcript && !extracted}
              >
                <RotateCcw className="h-4 w-4 mr-2" /> Clear
              </Button>
            </div>

            {isRecording && (
              <div className="flex items-center gap-3 p-3 bg-destructive/10 rounded-md border border-destructive/20">
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-full bg-destructive animate-pulse" />
                  <span className="text-sm font-medium text-destructive">Recording...</span>
                </div>
                <span className="text-xs text-muted-foreground">Speak clearly about stock movements</span>
              </div>
            )}

            {processing && (
              <div className="flex items-center gap-3 p-3 bg-blue-50 dark:bg-blue-900/20 rounded-md border border-blue-200 dark:border-blue-800">
                <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                <span className="text-sm">Processing with AI...</span>
              </div>
            )}

            {error && (
              <div className="flex items-center gap-2 p-3 bg-destructive/10 border border-destructive/20 rounded-md text-destructive text-sm">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Transcript */}
        {transcript && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Transcript</CardTitle>
              <Badge variant="secondary">{transcript.length} chars</Badge>
            </CardHeader>
            <CardContent>
              <div className="p-4 bg-muted/30 rounded-md border border-border font-mono text-sm whitespace-pre-wrap">
                {transcript}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Extracted Items */}
        {extracted && (
          <Card className={cn(extracted._meta?.extractor === "GEMINI" && "border-primary/30")}>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Extracted Stock Items</CardTitle>
              <div className="flex items-center gap-2">
                <Badge variant={extracted._meta?.extractor === "GEMINI" ? "info" : "warning"}>
                  {extracted._meta?.extractor || "RULE"}
                </Badge>
                <Badge variant="secondary">Confidence: {Math.round((extracted._meta?.confidence || 0) * 100)}%</Badge>
              </div>
            </CardHeader>
            <CardContent>
              {extracted.items && extracted.items.length > 0 ? (
                <>
                  <div className="overflow-auto mb-4">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Medicine</TableHead>
                          <TableHead className="text-right">Quantity</TableHead>
                          <TableHead>Action</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {extracted.items.map((item: any, i: number) => (
                          <TableRow key={i} className={i % 2 === 0 ? "bg-muted/30" : ""}>
                            <TableCell className="font-medium">{item.medicine}</TableCell>
                            <TableCell className="text-right font-mono tabular-nums">{item.qty}</TableCell>
                            <TableCell>
                              <Badge variant={
                                item.action === "received" ? "success" :
                                item.action === "dispensed" ? "warning" : "destructive"
                              }>{item.action}</Badge>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                  <div className="flex gap-2">
                    <Badge variant="secondary">Urgency: {extracted.urgency}</Badge>
                    {extracted._meta?.note && <Badge variant="outline">{extracted._meta.note}</Badge>}
                  </div>
                </>
              ) : (
                <p className="text-muted-foreground">No stock items detected in transcript</p>
              )}
            </CardContent>
          </Card>
        )}

        {/* TTS Playback */}
        {ttsAudio && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Volume2 className="h-5 w-5" />
                AI Confirmation Audio
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-4">
                <audio ref={audioRef} controls className="flex-1" />
                <Button variant="outline" onClick={playTTS}>
                  <Volume2 className="h-4 w-4 mr-2" /> Play
                </Button>
              </div>
              <p className="text-xs text-muted-foreground mt-2">Generated via edge-tts (Microsoft Neural) with gTTS fallback</p>
            </CardContent>
          </Card>
        )}

        {/* Manual Text Extraction */}
        <Card>
          <CardHeader>
            <CardTitle>Manual Text Extraction</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="manual_transcript">Enter text to extract stock items</Label>
              <textarea
                id="manual_transcript"
                className="w-full min-h-[100px] p-3 border border-border rounded-md bg-background text-sm resize-y"
                placeholder="e.g., 'Received 100 PARA_500 and 50 ORS_LOW at PHC Kheda. Dispensed 20 AZT_250.'"
                value={transcript}
                onChange={e => setTranscript(e.target.value)}
              />
            </div>
            <Button onClick={extractText} disabled={processing || !transcript.trim()}>
              <Brain className="h-4 w-4 mr-2" /> Extract with AI
            </Button>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  )
}

// Icons
function Brain({ className, ...props }: React.SVGProps<SVGSVGElement>) {
  return <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} {...props}><path d="M12 5a3 3 0 1 0-3 3c0 1.5 1.5 3 3 3s3-1.5 3-3a3 3 0 0 0-3-3z"/><path d="M12 2v3"/><path d="M12 19v3"/><path d="M4.93 4.93l2.12 2.12"/><path d="M16.95 16.95l2.12 2.12"/><path d="M2 12h3"/><path d="M19 12h3"/><path d="M4.93 19.07l2.12-2.12"/><path d="M16.95 7.05l2.12-2.12"/></svg>
}