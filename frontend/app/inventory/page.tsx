"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { AppShell } from "@/components/layout/app-shell"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { SourceBadge } from "@/components/ui/source-badge"
import { EmptyState } from "@/components/ui/empty-state"
import { Skeleton } from "@/components/ui/skeleton"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Search, Plus, AlertTriangle, Clock } from "lucide-react"
import { getRoleCapabilities } from "@/lib/rbac"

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

export default function InventoryPage() {
  const queryClient = useQueryClient()
  const [currentRole, setCurrentRole] = React.useState("")
  const [search, setSearch] = React.useState("")
  const [facilityFilter, setFacilityFilter] = React.useState("")
  const [medicineFilter, setMedicineFilter] = React.useState("")
  const [page, setPage] = React.useState(1)
  const [dialogOpen, setDialogOpen] = React.useState(false)
  const [selectedRecord, setSelectedRecord] = React.useState<any>(null)
  const [formError, setFormError] = React.useState("")

  React.useEffect(() => {
    try {
      const raw = localStorage.getItem("user")
      if (raw) setCurrentRole(JSON.parse(raw)?.role_slug || "")
    } catch {}
  }, [])

  const canLogMovement = getRoleCapabilities(currentRole).canLogMovement
  const [movementForm, setMovementForm] = React.useState({
    facility_code: "",
    medicine_code: "",
    delta: "",
    reason: "RECEIVED",
    note: "",
  })

  const balancesQuery = useQuery({
    queryKey: ["balances", search, facilityFilter, medicineFilter, page],
    queryFn: () => fetchJson<{ data: any[]; total: number }>(
      `/inventory/balances?search=${encodeURIComponent(search)}&facility=${encodeURIComponent(facilityFilter)}&medicine=${encodeURIComponent(medicineFilter)}&page=${page}&limit=20`
    ).then((result) => result ?? { data: [], total: 0 }),
  })
  const facilitiesQuery = useQuery({
    queryKey: ["facilities"],
    queryFn: () => fetchJson<{ data: any[] }>("/facilities").then((result) => result.data ?? []),
  })
  const medicinesQuery = useQuery({
    queryKey: ["medicines"],
    queryFn: () => fetchJson<{ data: any[] }>("/medicines").then((result) => result.data ?? []),
  })

  const movementMutation = useMutation({
    mutationFn: (body: any) => fetchJson("/inventory/movement", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["balances"] })
      queryClient.invalidateQueries({ queryKey: ["overview"] })
      setDialogOpen(false)
      setFormError("")
      setMovementForm({ facility_code: "", medicine_code: "", delta: "", reason: "RECEIVED", note: "" })
    },
  })

  const historyQuery = useQuery({
    queryKey: ["inventory-history", selectedRecord?.facility_code, selectedRecord?.medicine_code],
    enabled: Boolean(selectedRecord),
    queryFn: () => fetchJson<{ data: any[] }>(
      `/inventory/history?facility_code=${encodeURIComponent(selectedRecord.facility_code)}&medicine_code=${encodeURIComponent(selectedRecord.medicine_code)}`
    ).then((result) => result.data ?? []),
  })

  const balances = balancesQuery.data?.data ?? []
  const sortedBalances = [...balances].sort((a, b) => {
    const rank = (row: any) => row.status === "OUT" ? 0 : row.status === "LOW" ? 1 : 2
    return rank(a) - rank(b)
  })
  const urgent = sortedBalances.filter((row) => row.status === "OUT" || row.status === "LOW")
  const facilities = facilitiesQuery.data ?? []
  const medicines = medicinesQuery.data ?? []

  const submitMovement = (event: React.FormEvent) => {
    event.preventDefault()
    if (!movementForm.facility_code || !movementForm.medicine_code) {
      setFormError("Select a facility and medicine.")
      return
    }
    const delta = Number(movementForm.delta)
    if (!Number.isInteger(delta) || delta === 0) {
      setFormError("Enter a whole quantity that is not zero.")
      return
    }
    setFormError("")
    movementMutation.mutate({
      facility_code: movementForm.facility_code,
      medicine_code: movementForm.medicine_code,
      delta,
      reason: movementForm.reason,
      occurred_at: new Date().toISOString(),
      note: movementForm.note.trim() || undefined,
      source: "operational",
    })
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="carbon-display-md text-[32px]">Inventory</h1>
            <p className="text-[14px] text-ink-muted">Stock balances and append-only movements</p>
          </div>
          {canLogMovement && (
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger asChild>
                <Button><Plus className="h-4 w-4" />Log movement</Button>
              </DialogTrigger>
              <DialogContent className="max-w-lg">
                <DialogHeader>
                  <DialogTitle>Log stock movement</DialogTitle>
                  <DialogDescription>Record an operational stock receipt or issue.</DialogDescription>
                </DialogHeader>
                <form onSubmit={submitMovement} className="space-y-4">
                  {formError && <div role="alert" className="rounded-xl border border-error/25 bg-error/8 px-3.5 py-2.5 text-[13px] text-error">{formError}</div>}
                  {movementMutation.isError && (
                    <div role="alert" className="rounded-xl border border-error/25 bg-error/8 px-3.5 py-2.5 text-[13px] text-error">
                      {movementMutation.error instanceof Error ? movementMutation.error.message : "Movement could not be saved"}
                    </div>
                  )}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Facility</Label>
                    <Select value={movementForm.facility_code} onValueChange={(value) => setMovementForm((current) => ({ ...current, facility_code: value }))}>
                      <SelectTrigger><SelectValue placeholder="Select facility" /></SelectTrigger>
                      <SelectContent>{facilities.map((facility: any) => <SelectItem key={facility.facility_code} value={facility.facility_code}>{facility.facility_code} - {facility.name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Medicine</Label>
                    <Select value={movementForm.medicine_code} onValueChange={(value) => setMovementForm((current) => ({ ...current, medicine_code: value }))}>
                      <SelectTrigger><SelectValue placeholder="Select medicine" /></SelectTrigger>
                      <SelectContent>{medicines.map((medicine: any) => <SelectItem key={medicine.medicine_code} value={medicine.medicine_code}>{medicine.medicine_code} - {medicine.name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="delta">Quantity (+/-)</Label>
                    <Input id="delta" type="number" step="1" placeholder="+100 or -50" value={movementForm.delta} onChange={(event) => setMovementForm((current) => ({ ...current, delta: event.target.value }))} required />
                  </div>
                  <div className="space-y-2">
                    <Label>Reason</Label>
                    <Select value={movementForm.reason} onValueChange={(value) => setMovementForm((current) => ({ ...current, reason: value }))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="RECEIVED">Received</SelectItem>
                        <SelectItem value="DISPENSED">Dispense</SelectItem>
                        <SelectItem value="TRANSFER_IN">Transfer in</SelectItem>
                        <SelectItem value="TRANSFER_OUT">Transfer out</SelectItem>
                        <SelectItem value="ADJUSTMENT">Adjustment</SelectItem>
                        <SelectItem value="WASTAGE">Wastage / expiry</SelectItem>
                        <SelectItem value="OPENING_BALANCE">Opening balance</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor="movement-note">Note</Label>
                    <Input id="movement-note" maxLength={400} placeholder="Optional note" value={movementForm.note} onChange={(event) => setMovementForm((current) => ({ ...current, note: event.target.value }))} />
                  </div>
                </div>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
                  <Button type="submit" disabled={movementMutation.isPending}>{movementMutation.isPending ? "Saving..." : "Save movement"}</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
          )}
        </div>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Needs attention</CardTitle>
            <SourceBadge source="DERIVED" />
          </CardHeader>
          <CardContent>
            {balancesQuery.isLoading ? <Skeleton className="h-20 w-full" /> :
              balancesQuery.isError ? <EmptyState title="Could not load inventory" description="The inventory service returned an error." /> :
              urgent.length > 0 ? (
                <div className="divide-y divide-hairline border-y border-hairline">
                  {urgent.slice(0, 8).map((row: any) => (
                    <div key={`${row.facility_code}-${row.medicine_code}`} className="flex items-start justify-between gap-3 py-3">
                      <div className="flex gap-3">
                        <AlertTriangle className={`mt-0.5 h-5 w-5 ${row.status === "OUT" ? "text-error" : "text-warning"}`} />
                        <div>
                          <p className="text-[14px] font-semibold">{row.medicine_name || row.medicine_code}</p>
                          <p className="text-[12px] text-ink-muted">{row.facility_code} · {row.stock_on_hand} {row.unit}</p>
                        </div>
                      </div>
                      <Badge variant={row.status === "OUT" ? "destructive" : "warning"}>{row.status === "OUT" ? "Stock out" : "Low"}</Badge>
                    </div>
                  ))}
                </div>
              ) : <EmptyState title="No low or stock-out items" description="Current balances are within their reorder thresholds." />}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-4 pt-6">
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
                <Input placeholder="Search facility or medicine" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} className="pl-10" />
              </div>
              <Select value={facilityFilter} onValueChange={(value) => { setFacilityFilter(value); setPage(1) }}>
                <SelectTrigger className="w-full sm:w-48"><SelectValue placeholder="All facilities" /></SelectTrigger>
                <SelectContent><SelectItem value="">All facilities</SelectItem>{facilities.map((facility: any) => <SelectItem key={facility.facility_code} value={facility.facility_code}>{facility.facility_code}</SelectItem>)}</SelectContent>
              </Select>
              <Select value={medicineFilter} onValueChange={(value) => { setMedicineFilter(value); setPage(1) }}>
                <SelectTrigger className="w-full sm:w-48"><SelectValue placeholder="All medicines" /></SelectTrigger>
                <SelectContent><SelectItem value="">All medicines</SelectItem>{medicines.map((medicine: any) => <SelectItem key={medicine.medicine_code} value={medicine.medicine_code}>{medicine.medicine_code}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Current balances</CardTitle>
            <div className="flex items-center gap-2"><Badge variant="secondary">Ledger-derived</Badge><SourceBadge source="OPERATIONAL" /></div>
          </CardHeader>
          <CardContent>
            {balancesQuery.isLoading ? <div className="space-y-3"><Skeleton className="h-16 w-full" /><Skeleton className="h-16 w-full" /></div> :
              balancesQuery.isError ? <EmptyState title="Could not load balances" description="The inventory service returned an error." /> :
              sortedBalances.length > 0 ? (
                <>
                  <div className="hidden md:block">
                    <div className="divide-y divide-hairline border-y border-hairline">
                      {sortedBalances.map((row: any) => (
                        <div key={`${row.facility_code}-${row.medicine_code}`} className="grid grid-cols-[1fr_1fr_100px_100px_140px] items-center gap-3 px-3 py-3">
                          <div><p className="text-[14px] font-semibold">{row.facility_code}</p><p className="text-[12px] text-ink-muted">{row.facility_code}</p></div>
                          <div><p className="text-[14px] font-semibold">{row.medicine_name || row.medicine_code}</p><p className="text-[12px] text-ink-muted">{row.medicine_code}</p></div>
                          <p className="text-right text-[14px] font-semibold tabular-nums">{row.stock_on_hand} {row.unit}</p>
                          <p className="text-right text-[12px] text-ink-muted">{row.reorder_threshold}</p>
                          <div className="flex items-center justify-end gap-2">
                            <Badge variant={row.status === "OUT" ? "destructive" : row.status === "LOW" ? "warning" : "success"}>{row.status === "OUT" ? "Stock out" : row.status === "LOW" ? "Low" : "Healthy"}</Badge>
                            <Button variant="ghost" size="sm" onClick={() => setSelectedRecord(row)}>History</Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-3 md:hidden">
                    {sortedBalances.map((row: any) => (
                      <Card key={`${row.facility_code}-${row.medicine_code}`} className="bg-canvas">
                        <CardContent className="space-y-3 p-4">
                          <div className="flex items-start justify-between gap-3">
                            <div><p className="text-[14px] font-semibold">{row.medicine_name || row.medicine_code}</p><p className="text-[12px] text-ink-muted">{row.facility_code} · {row.medicine_code}</p></div>
                            <Badge variant={row.status === "OUT" ? "destructive" : row.status === "LOW" ? "warning" : "success"}>{row.status === "OUT" ? "Stock out" : row.status === "LOW" ? "Low" : "Healthy"}</Badge>
                          </div>
                          <div className="flex items-end justify-between">
                            <div><p className="text-[12px] text-ink-muted">Balance</p><p className="text-[24px] tabular-nums">{row.stock_on_hand} <span className="text-[12px]">{row.unit}</span></p></div>
                            <Button variant="outline" size="sm" onClick={() => setSelectedRecord(row)}><Clock className="mr-2 h-4 w-4" />History</Button>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </>
              ) : <EmptyState title="No inventory records" description="No balances match the current filters." />}
          </CardContent>
        </Card>

        <Dialog open={Boolean(selectedRecord)} onOpenChange={(open) => { if (!open) setSelectedRecord(null) }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Movement history</DialogTitle>
              <DialogDescription>{selectedRecord?.facility_code} · {selectedRecord?.medicine_name || selectedRecord?.medicine_code}</DialogDescription>
            </DialogHeader>
            {historyQuery.isLoading ? <Skeleton className="h-32 w-full" /> :
              historyQuery.isError ? <EmptyState title="Could not load history" description="Movement history returned an error." /> :
              (historyQuery.data ?? []).length > 0 ? (
                <div className="divide-y divide-hairline border-y border-hairline">
                  {(historyQuery.data ?? []).slice(-10).reverse().map((record: any) => (
                    <div key={record.id} className="flex items-start justify-between gap-3 py-3">
                      <div>
                        <p className="text-[14px] font-semibold">{record.reason.replace("_", " ")}</p>
                        <p className="text-[12px] text-ink-muted">{record.note || "No note"} · {new Date(record.occurred_at).toLocaleString()}</p>
                      </div>
                      <div className="text-right">
                        <p className={`text-[14px] font-semibold tabular-nums ${record.delta < 0 ? "text-error" : "text-success"}`}>{record.delta > 0 ? "+" : ""}{record.delta}</p>
                        <SourceBadge source={record.source} />
                      </div>
                    </div>
                  ))}
                </div>
              ) : <EmptyState title="No movement records" description="This balance has no recorded movements." />}
          </DialogContent>
        </Dialog>
      </div>
    </AppShell>
  )
}
