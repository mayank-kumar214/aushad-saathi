"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import { AppShell } from "@/components/layout/app-shell"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { SourceBadge } from "@/components/ui/source-badge"
import { EmptyState } from "@/components/ui/empty-state"
import { Skeleton } from "@/components/ui/skeleton"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Search, Zap } from "lucide-react"

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "/api/v1"

async function fetchJson<T>(url: string): Promise<T> {
  const token = localStorage.getItem("access_token")
  const response = await fetch(`${API_BASE}${url}`, { headers: { Authorization: `Bearer ${token}` } })
  if (!response.ok) throw new Error(`Request failed: ${response.status}`)
  return response.json()
}

export default function AnomaliesPage() {
  const [search, setSearch] = React.useState("")
  const [kind, setKind] = React.useState("")
  const [facility, setFacility] = React.useState("")
  const [selected, setSelected] = React.useState<any>(null)

  const anomaliesQuery = useQuery({
    queryKey: ["anomalies", search, kind, facility],
    queryFn: () => fetchJson<{ data: any[]; total: number }>(
      `/anomalies?search=${encodeURIComponent(search)}&kind=${encodeURIComponent(kind)}&facility=${encodeURIComponent(facility)}&limit=100`
    ).then((result) => result ?? { data: [], total: 0 }),
  })
  const facilitiesQuery = useQuery({
    queryKey: ["facilities"],
    queryFn: () => fetchJson<{ data: any[] }>("/facilities").then((result) => result.data ?? []),
  })

  const anomalies = anomaliesQuery.data?.data ?? []
  const sorted = [...anomalies].sort((a, b) => (b.confidence || 0) - (a.confidence || 0))

  const confidenceLabel = (value: number) => value >= 0.8 ? "High confidence" : value >= 0.6 ? "Medium confidence" : "Low confidence"

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div><h1 className="carbon-display-md text-[32px]">Anomalies</h1><p className="text-[14px] text-ink-muted">Demand and stock pattern investigation</p></div>
          <div className="flex flex-wrap gap-2"><Badge variant="secondary">IsolationForest</Badge><SourceBadge source="DERIVED" /></div>
        </div>

        <Card>
          <CardContent className="flex flex-col gap-3 pt-6 sm:flex-row">
            <div className="relative flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" /><Input className="pl-10" placeholder="Search facility, medicine, or notes" value={search} onChange={(event) => setSearch(event.target.value)} /></div>
            <Select value={kind} onValueChange={setKind}><SelectTrigger className="w-full sm:w-44"><SelectValue placeholder="All kinds" /></SelectTrigger><SelectContent><SelectItem value="">All kinds</SelectItem>{["DEMAND_SPIKE", "STOCK_DROP", "FOOTFALL_SPIKE"].map((value) => <SelectItem key={value} value={value}>{value.replace("_", " ")}</SelectItem>)}</SelectContent></Select>
            <Select value={facility} onValueChange={setFacility}><SelectTrigger className="w-full sm:w-48"><SelectValue placeholder="All facilities" /></SelectTrigger><SelectContent><SelectItem value="">All facilities</SelectItem>{(facilitiesQuery.data ?? []).map((item: any) => <SelectItem key={item.facility_code} value={item.facility_code}>{item.facility_code}</SelectItem>)}</SelectContent></Select>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between"><CardTitle>High-confidence anomalies</CardTitle><SourceBadge source="DERIVED" /></CardHeader>
          <CardContent>
            {anomaliesQuery.isLoading ? <div className="space-y-3"><Skeleton className="h-20 w-full" /><Skeleton className="h-20 w-full" /></div> :
              anomaliesQuery.isError ? <EmptyState title="Could not load anomalies" description="The anomaly service returned an error." /> :
              sorted.length ? (
                <div className="divide-y divide-hairline border-y border-hairline">
                  {sorted.map((anomaly: any) => {
                    const confidence = anomaly.confidence || 0
                    return (
                      <button key={anomaly.id} type="button" onClick={() => setSelected(anomaly)} className="flex w-full items-start justify-between gap-3 px-3 py-4 text-left hover:bg-surface-1">
                        <div className="flex gap-3">
                          <Zap className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                          <div>
                            <p className="text-[14px] font-semibold">{anomaly.kind.replace("_", " ")}</p>
                            <p className="text-[12px] text-ink-muted">{anomaly.facility_code} · {anomaly.medicine_code || "No medicine"} · Z {anomaly.z_score?.toFixed(2) || "—"}</p>
                            <p className="mt-1 max-w-[620px] text-[14px] text-ink-muted">{anomaly.explanation || "No explanation provided."}</p>
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <Badge variant="outline">{confidenceLabel(confidence)}</Badge>
                          <p className="mt-1 text-[14px] font-semibold tabular-nums">{Math.round(confidence * 100)}%</p>
                        </div>
                      </button>
                    )
                  })}
                </div>
              ) : <EmptyState title="No anomalies detected" description="No anomalies match the current filters." />}
          </CardContent>
        </Card>

        <Dialog open={Boolean(selected)} onOpenChange={(open) => { if (!open) setSelected(null) }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{selected?.kind?.replace("_", " ")}</DialogTitle>
              <DialogDescription>{selected?.facility_code} · {selected?.medicine_code || "No medicine"}</DialogDescription>
            </DialogHeader>
            {selected && (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2"><Badge variant="outline">{confidenceLabel(selected.confidence || 0)}</Badge><SourceBadge source="DERIVED" /></div>
                <dl className="grid grid-cols-2 gap-3 border-y border-hairline py-4 text-[14px]">
                  <div><dt className="text-ink-muted">Confidence</dt><dd className="font-semibold">{Math.round((selected.confidence || 0) * 100)}%</dd></div>
                  <div><dt className="text-ink-muted">Z-score</dt><dd className="font-semibold">{selected.z_score?.toFixed(2) || "—"}</dd></div>
                  <div><dt className="text-ink-muted">Observed</dt><dd>{selected.observed_value ?? "—"}</dd></div>
                  <div><dt className="text-ink-muted">Expected</dt><dd>{selected.expected_value ?? "—"}</dd></div>
                  <div className="col-span-2"><dt className="text-ink-muted">AI backend</dt><dd>{selected.ai_backend || "IsolationForest"}</dd></div>
                  <div className="col-span-2"><dt className="text-ink-muted">Explanation</dt><dd>{selected.explanation || "No explanation provided."}</dd></div>
                </dl>
              </div>
            )}
            <DialogFooter><Button variant="outline" onClick={() => setSelected(null)}>Close</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </AppShell>
  )
}
