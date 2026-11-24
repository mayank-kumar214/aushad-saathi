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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Plus } from "lucide-react"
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

export default function OperationalPage() {
  const queryClient = useQueryClient()
  const [currentRole, setCurrentRole] = React.useState("")
  const [activeTab, setActiveTab] = React.useState("footfall")
  const [dialogOpen, setDialogOpen] = React.useState(false)
  const [formError, setFormError] = React.useState("")
  const [success, setSuccess] = React.useState("")
  const [footfall, setFootfall] = React.useState({ facility_code: "", log_date: new Date().toISOString().slice(0, 10), opd_count: "0", ipd_count: "0", deliveries: "0" })
  const [staff, setStaff] = React.useState({ staff_id: "", log_date: new Date().toISOString().slice(0, 10), present: "true", shift: "MORNING" })
  const [beds, setBeds] = React.useState({ facility_code: "", log_date: new Date().toISOString().slice(0, 10), total_beds: "0", occupied_beds: "0", oxygen_beds: "0", icu_beds: "0" })

  React.useEffect(() => {
    try {
      const raw = localStorage.getItem("user")
      if (raw) setCurrentRole(JSON.parse(raw)?.role_slug || "")
    } catch {}
  }, [])

  const canLogOperational = getRoleCapabilities(currentRole).canLogOperational

  const facilitiesQuery = useQuery({
    queryKey: ["facilities"],
    queryFn: () => fetchJson<{ data: any[] }>("/facilities").then((result) => result.data ?? []),
  })
  const footfallQuery = useQuery({
    queryKey: ["footfall"],
    queryFn: () => fetchJson<{ data: any[]; total: number }>("/operational/footfall?limit=20").then((result) => result ?? { data: [], total: 0 }),
  })
  const staffQuery = useQuery({
    queryKey: ["staff-attendance"],
    queryFn: () => fetchJson<{ data: any[]; total: number }>("/operational/staff?limit=20").then((result) => result ?? { data: [], total: 0 }),
  })
  const bedsQuery = useQuery({
    queryKey: ["bed-status"],
    queryFn: () => fetchJson<{ data: any[]; total: number }>("/operational/beds?limit=20").then((result) => result ?? { data: [], total: 0 }),
  })

  const footfallMutation = useMutation({
    mutationFn: (body: any) => fetchJson("/operational/footfall", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["footfall"] }); closeDialog("Footfall entry saved.") },
  })
  const staffMutation = useMutation({
    mutationFn: (body: any) => fetchJson("/operational/staff", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["staff-attendance"] }); closeDialog("Staff attendance saved.") },
  })
  const bedsMutation = useMutation({
    mutationFn: (body: any) => fetchJson("/operational/beds", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["bed-status"] }); closeDialog("Bed status saved.") },
  })

  function closeDialog(message: string) {
    setDialogOpen(false)
    setFormError("")
    setSuccess(message)
  }

  const submitFootfall = (event: React.FormEvent) => {
    event.preventDefault()
    if (!footfall.facility_code) { setFormError("Select a facility."); return }
    if ([footfall.opd_count, footfall.ipd_count, footfall.deliveries].some((value) => !/^\d+$/.test(value))) {
      setFormError("Counts must be zero or a positive whole number."); return
    }
    setFormError("")
    footfallMutation.mutate({ facility_code: footfall.facility_code, log_date: footfall.log_date, opd_count: Number(footfall.opd_count), ipd_count: Number(footfall.ipd_count), deliveries: Number(footfall.deliveries) })
  }

  const submitStaff = (event: React.FormEvent) => {
    event.preventDefault()
    if (!staff.staff_id) { setFormError("Select a staff member."); return }
    setFormError("")
    staffMutation.mutate({ staff_id: Number(staff.staff_id), log_date: staff.log_date, present: staff.present === "true", shift: staff.shift })
  }

  const submitBeds = (event: React.FormEvent) => {
    event.preventDefault()
    if (!beds.facility_code) { setFormError("Select a facility."); return }
    const values = [beds.total_beds, beds.occupied_beds, beds.oxygen_beds, beds.icu_beds].map(Number)
    if (values.some((value) => !Number.isInteger(value) || value < 0)) { setFormError("Bed counts must be zero or positive whole numbers."); return }
    if (values[1] > values[0]) { setFormError("Occupied beds cannot exceed total beds."); return }
    setFormError("")
    bedsMutation.mutate({ facility_code: beds.facility_code, log_date: beds.log_date, total_beds: values[0], occupied_beds: values[1], oxygen_beds: values[2], icu_beds: values[3] })
  }

  const facilities = facilitiesQuery.data ?? []
  const staffOptions = facilities.flatMap((facility: any) => (facility.staff || []).map((member: any) => ({ ...member, facility_code: facility.facility_code })))

  const activeMutation = activeTab === "footfall" ? footfallMutation : activeTab === "staff" ? staffMutation : bedsMutation

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="carbon-display-md text-[32px]">Operational Data</h1>
            <p className="text-[14px] text-ink-muted">Footfall, staff attendance, and bed occupancy</p>
          </div>
          {canLogOperational && (
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger asChild><Button><Plus className="h-4 w-4" />Log entry</Button></DialogTrigger>
              <DialogContent className="max-w-lg">
                <DialogHeader>
                  <DialogTitle>{activeTab === "footfall" ? "Log footfall" : activeTab === "staff" ? "Log staff attendance" : "Log bed status"}</DialogTitle>
                  <DialogDescription>Record operational data for the current scope.</DialogDescription>
                </DialogHeader>
                {formError && <div role="alert" className="rounded-xl border border-error/25 bg-error/8 px-3.5 py-2.5 text-[13px] text-error">{formError}</div>}
                {activeMutation.isError && <div role="alert" className="rounded-xl border border-error/25 bg-error/8 px-3.5 py-2.5 text-[13px] text-error">{activeMutation.error instanceof Error ? activeMutation.error.message : "Save failed"}</div>}
              {activeTab === "footfall" && (
                <form onSubmit={submitFootfall} className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2"><Label>Facility</Label><Select value={footfall.facility_code} onValueChange={(value) => setFootfall((current) => ({ ...current, facility_code: value }))}><SelectTrigger><SelectValue placeholder="Select facility" /></SelectTrigger><SelectContent>{facilities.map((facility: any) => <SelectItem key={facility.facility_code} value={facility.facility_code}>{facility.facility_code} - {facility.name}</SelectItem>)}</SelectContent></Select></div>
                    <div className="space-y-2"><Label>Date</Label><Input type="date" value={footfall.log_date} onChange={(event) => setFootfall((current) => ({ ...current, log_date: event.target.value }))} required /></div>
                    <div className="space-y-2"><Label>OPD count</Label><Input type="number" min="0" step="1" value={footfall.opd_count} onChange={(event) => setFootfall((current) => ({ ...current, opd_count: event.target.value }))} /></div>
                    <div className="space-y-2"><Label>IPD count</Label><Input type="number" min="0" step="1" value={footfall.ipd_count} onChange={(event) => setFootfall((current) => ({ ...current, ipd_count: event.target.value }))} /></div>
                    <div className="space-y-2"><Label>Deliveries</Label><Input type="number" min="0" step="1" value={footfall.deliveries} onChange={(event) => setFootfall((current) => ({ ...current, deliveries: event.target.value }))} /></div>
                  </div>
                  <DialogFooter><Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button><Button type="submit" disabled={footfallMutation.isPending}>{footfallMutation.isPending ? "Saving..." : "Save"}</Button></DialogFooter>
                </form>
              )}
              {activeTab === "staff" && (
                <form onSubmit={submitStaff} className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2"><Label>Staff member</Label><Select value={staff.staff_id} onValueChange={(value) => setStaff((current) => ({ ...current, staff_id: value }))}><SelectTrigger><SelectValue placeholder="Select staff" /></SelectTrigger><SelectContent>{staffOptions.map((member: any) => <SelectItem key={member.id} value={String(member.id)}>{member.full_name} · {member.facility_code}</SelectItem>)}</SelectContent></Select></div>
                    <div className="space-y-2"><Label>Date</Label><Input type="date" value={staff.log_date} onChange={(event) => setStaff((current) => ({ ...current, log_date: event.target.value }))} required /></div>
                    <div className="space-y-2"><Label>Attendance</Label><Select value={staff.present} onValueChange={(value) => setStaff((current) => ({ ...current, present: value }))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="true">Present</SelectItem><SelectItem value="false">Absent</SelectItem></SelectContent></Select></div>
                    <div className="space-y-2"><Label>Shift</Label><Select value={staff.shift} onValueChange={(value) => setStaff((current) => ({ ...current, shift: value }))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="MORNING">Morning</SelectItem><SelectItem value="AFTERNOON">Afternoon</SelectItem><SelectItem value="NIGHT">Night</SelectItem></SelectContent></Select></div>
                  </div>
                  <DialogFooter><Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button><Button type="submit" disabled={staffMutation.isPending}>{staffMutation.isPending ? "Saving..." : "Save"}</Button></DialogFooter>
                </form>
              )}
              {activeTab === "beds" && (
                <form onSubmit={submitBeds} className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2"><Label>Facility</Label><Select value={beds.facility_code} onValueChange={(value) => setBeds((current) => ({ ...current, facility_code: value }))}><SelectTrigger><SelectValue placeholder="Select facility" /></SelectTrigger><SelectContent>{facilities.map((facility: any) => <SelectItem key={facility.facility_code} value={facility.facility_code}>{facility.facility_code} - {facility.name}</SelectItem>)}</SelectContent></Select></div>
                    <div className="space-y-2"><Label>Date</Label><Input type="date" value={beds.log_date} onChange={(event) => setBeds((current) => ({ ...current, log_date: event.target.value }))} required /></div>
                    <div className="space-y-2"><Label>Total beds</Label><Input type="number" min="0" value={beds.total_beds} onChange={(event) => setBeds((current) => ({ ...current, total_beds: event.target.value }))} /></div>
                    <div className="space-y-2"><Label>Occupied beds</Label><Input type="number" min="0" value={beds.occupied_beds} onChange={(event) => setBeds((current) => ({ ...current, occupied_beds: event.target.value }))} /></div>
                    <div className="space-y-2"><Label>Oxygen beds</Label><Input type="number" min="0" value={beds.oxygen_beds} onChange={(event) => setBeds((current) => ({ ...current, oxygen_beds: event.target.value }))} /></div>
                    <div className="space-y-2"><Label>ICU beds</Label><Input type="number" min="0" value={beds.icu_beds} onChange={(event) => setBeds((current) => ({ ...current, icu_beds: event.target.value }))} /></div>
                  </div>
                  <DialogFooter><Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button><Button type="submit" disabled={bedsMutation.isPending}>{bedsMutation.isPending ? "Saving..." : "Save"}</Button></DialogFooter>
                </form>
              )}
            </DialogContent>
          </Dialog>
          )}
        </div>

        {success && <div role="status" className="rounded-xl border border-success/25 bg-success/8 px-4 py-3 text-[13px] text-success">{success}</div>}

        <Tabs value={activeTab} onValueChange={(value) => { setActiveTab(value); setSuccess(""); setFormError("") }}>
          <TabsList className="grid w-full grid-cols-3"><TabsTrigger value="footfall">Footfall</TabsTrigger><TabsTrigger value="staff">Staff</TabsTrigger><TabsTrigger value="beds">Beds</TabsTrigger></TabsList>
        </Tabs>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>{activeTab === "footfall" ? "Footfall records" : activeTab === "staff" ? "Staff attendance" : "Bed status"}</CardTitle>
            <SourceBadge source="OPERATIONAL" />
          </CardHeader>
          <CardContent>
            {activeTab === "footfall" && (footfallQuery.isLoading ? <Skeleton className="h-32 w-full" /> : footfallQuery.isError ? <EmptyState title="Could not load footfall" description="The operational service returned an error." /> : (footfallQuery.data?.data ?? []).length ? <OperationalCards rows={footfallQuery.data?.data ?? []} type="footfall" /> : <EmptyState title="No footfall records" description="No entries are available for this scope." />)}
            {activeTab === "staff" && (staffQuery.isLoading ? <Skeleton className="h-32 w-full" /> : staffQuery.isError ? <EmptyState title="Could not load attendance" description="The operational service returned an error." /> : (staffQuery.data?.data ?? []).length ? <OperationalCards rows={staffQuery.data?.data ?? []} type="staff" /> : <EmptyState title="No staff attendance records" description="No entries are available for this scope." />)}
            {activeTab === "beds" && (bedsQuery.isLoading ? <Skeleton className="h-32 w-full" /> : bedsQuery.isError ? <EmptyState title="Could not load bed status" description="The operational service returned an error." /> : (bedsQuery.data?.data ?? []).length ? <OperationalCards rows={bedsQuery.data?.data ?? []} type="beds" /> : <EmptyState title="No bed status records" description="No entries are available for this scope." />)}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  )
}

function OperationalCards({ rows, type }: { rows: any[]; type: "footfall" | "staff" | "beds" }) {
  return (
    <div className="divide-y divide-hairline border-y border-hairline">
      {rows.map((row: any) => (
        <div key={row.id} className="grid gap-2 py-3 sm:grid-cols-[1fr_1fr_auto] sm:items-center">
          <div>
            <p className="text-[14px] font-semibold">{type === "staff" ? row.staff_name : row.facility_code}</p>
            <p className="text-[12px] text-ink-muted">{type === "staff" ? row.facility_code : new Date(row.log_date).toLocaleDateString()}</p>
          </div>
          <div className="flex flex-wrap gap-2 text-[12px] text-ink-muted">
            {type === "footfall" && <><span>OPD {row.opd_count}</span><span>IPD {row.ipd_count}</span><span>Deliveries {row.deliveries}</span></>}
            {type === "staff" && <><Badge variant={row.present ? "success" : "destructive"}>{row.present ? "Present" : "Absent"}</Badge><span>{row.shift}</span></>}
            {type === "beds" && <><span>{row.occupied_beds}/{row.total_beds} occupied</span><span>O₂ {row.oxygen_beds}</span><span>ICU {row.icu_beds}</span></>}
          </div>
          <SourceBadge source={row.provenance || "OPERATIONAL"} />
        </div>
      ))}
    </div>
  )
}
