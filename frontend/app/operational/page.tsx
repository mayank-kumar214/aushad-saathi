"use client"

import * as React from "react"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { AppShell } from "@/components/layout/app-shell"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select"
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table"
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import { Users, Building2, Bed, Plus, Search, Filter, Calendar, TrendingUp } from "lucide-react"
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

export default function OperationalPage() {
  const queryClient = useQueryClient()
  const [activeTab, setActiveTab] = React.useState("footfall")
  const [page, setPage] = React.useState(1)
  const [dialogOpen, setDialogOpen] = React.useState(false)

  const [footfallForm, setFootfallForm] = React.useState({
    facility_code: "",
    log_date: new Date().toISOString().split("T")[0],
    opd_count: "0",
    ipd_count: "0",
    deliveries: "0",
  })

  const [staffForm, setStaffForm] = React.useState({
    staff_id: "",
    log_date: new Date().toISOString().split("T")[0],
    present: "true",
    shift: "MORNING",
  })

  const [bedsForm, setBedsForm] = React.useState({
    facility_code: "",
    log_date: new Date().toISOString().split("T")[0],
    total_beds: "0",
    occupied_beds: "0",
    oxygen_beds: "0",
    icu_beds: "0",
  })

  const { data: facilities = [] } = useQuery({
    queryKey: ["facilities"],
    queryFn: () => fetchJson<{ data: any[] }>("/facilities").then(r => r.data ?? []),
  })

  const { data: footfall, isLoading: footfallLoading } = useQuery({
    queryKey: ["footfall", page],
    queryFn: () => fetchJson<{ data: any[]; total: number }>(`/operational/footfall?page=${page}&limit=20`)
      .then(r => r ?? { data: [], total: 0 }),
  })

  const { data: staff, isLoading: staffLoading } = useQuery({
    queryKey: ["staff", page],
    queryFn: () => fetchJson<{ data: any[]; total: number }>(`/operational/staff?page=${page}&limit=20`)
      .then(r => r ?? { data: [], total: 0 }),
  })

  const { data: beds, isLoading: bedsLoading } = useQuery({
    queryKey: ["beds", page],
    queryFn: () => fetchJson<{ data: any[]; total: number }>(`/operational/beds?page=${page}&limit=20`)
      .then(r => r ?? { data: [], total: 0 }),
  })

  const postFootfall = useMutation({
    mutationFn: (body: any) => fetchJson("/operational/footfall", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["footfall"] }); setDialogOpen(false); },
  })
  const postStaff = useMutation({
    mutationFn: (body: any) => fetchJson("/operational/staff", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["staff"] }); setDialogOpen(false); },
  })
  const postBeds = useMutation({
    mutationFn: (body: any) => fetchJson("/operational/beds", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["beds"] }); setDialogOpen(false); },
  })

  const renderDialog = () => {
    switch (activeTab) {
      case "footfall":
        return (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (!footfallForm.facility_code) return
              postFootfall.mutate({
                facility_code: footfallForm.facility_code,
                log_date: footfallForm.log_date,
                opd_count: parseInt(footfallForm.opd_count || "0", 10),
                ipd_count: parseInt(footfallForm.ipd_count || "0", 10),
                deliveries: parseInt(footfallForm.deliveries || "0", 10),
              })
            }}
            className="space-y-4"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Facility</Label>
                <Select
                  value={footfallForm.facility_code}
                  onValueChange={(val) => setFootfallForm((prev) => ({ ...prev, facility_code: val }))}
                >
                  <SelectTrigger><SelectValue placeholder="Select facility" /></SelectTrigger>
                  <SelectContent>
                    {facilities?.map((f: any) => (
                      <SelectItem key={f.facility_code} value={f.facility_code}>
                        {f.facility_code} - {f.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Date</Label>
                <Input
                  type="date"
                  value={footfallForm.log_date}
                  onChange={(e) => setFootfallForm((prev) => ({ ...prev, log_date: e.target.value }))}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label>OPD Count</Label>
                <Input
                  type="number"
                  min="0"
                  value={footfallForm.opd_count}
                  onChange={(e) => setFootfallForm((prev) => ({ ...prev, opd_count: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label>IPD Count</Label>
                <Input
                  type="number"
                  min="0"
                  value={footfallForm.ipd_count}
                  onChange={(e) => setFootfallForm((prev) => ({ ...prev, ipd_count: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label>Deliveries</Label>
                <Input
                  type="number"
                  min="0"
                  value={footfallForm.deliveries}
                  onChange={(e) => setFootfallForm((prev) => ({ ...prev, deliveries: e.target.value }))}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={postFootfall.isPending || !footfallForm.facility_code}>
                {postFootfall.isPending ? "Saving..." : "Save"}
              </Button>
            </DialogFooter>
          </form>
        )
      case "staff":
        return (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (!staffForm.staff_id) return
              postStaff.mutate({
                staff_id: parseInt(staffForm.staff_id, 10),
                log_date: staffForm.log_date,
                present: staffForm.present === "true",
                shift: staffForm.shift,
              })
            }}
            className="space-y-4"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Staff Member</Label>
                <Select
                  value={staffForm.staff_id}
                  onValueChange={(val) => setStaffForm((prev) => ({ ...prev, staff_id: val }))}
                >
                  <SelectTrigger><SelectValue placeholder="Select staff" /></SelectTrigger>
                  <SelectContent>
                    {facilities?.flatMap((f: any) =>
                      (f.staff || []).map((s: any) => (
                        <SelectItem key={s.id} value={s.id.toString()}>
                          {s.full_name} ({s.staff_category})
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Date</Label>
                <Input
                  type="date"
                  value={staffForm.log_date}
                  onChange={(e) => setStaffForm((prev) => ({ ...prev, log_date: e.target.value }))}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label>Present</Label>
                <Select
                  value={staffForm.present}
                  onValueChange={(val) => setStaffForm((prev) => ({ ...prev, present: val }))}
                >
                  <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="true">Present</SelectItem>
                    <SelectItem value="false">Absent</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Shift</Label>
                <Select
                  value={staffForm.shift}
                  onValueChange={(val) => setStaffForm((prev) => ({ ...prev, shift: val }))}
                >
                  <SelectTrigger><SelectValue placeholder="Select shift" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="MORNING">Morning</SelectItem>
                    <SelectItem value="AFTERNOON">Afternoon</SelectItem>
                    <SelectItem value="NIGHT">Night</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={postStaff.isPending || !staffForm.staff_id}>
                {postStaff.isPending ? "Saving..." : "Save"}
              </Button>
            </DialogFooter>
          </form>
        )
      case "beds":
        return (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (!bedsForm.facility_code) return
              postBeds.mutate({
                facility_code: bedsForm.facility_code,
                log_date: bedsForm.log_date,
                total_beds: parseInt(bedsForm.total_beds || "0", 10),
                occupied_beds: parseInt(bedsForm.occupied_beds || "0", 10),
                oxygen_beds: parseInt(bedsForm.oxygen_beds || "0", 10),
                icu_beds: parseInt(bedsForm.icu_beds || "0", 10),
              })
            }}
            className="space-y-4"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Facility</Label>
                <Select
                  value={bedsForm.facility_code}
                  onValueChange={(val) => setBedsForm((prev) => ({ ...prev, facility_code: val }))}
                >
                  <SelectTrigger><SelectValue placeholder="Select facility" /></SelectTrigger>
                  <SelectContent>
                    {facilities
                      ?.filter((f: any) => ["PHC", "CHC", "SDH", "DH"].includes(f.facility_type))
                      .map((f: any) => (
                        <SelectItem key={f.facility_code} value={f.facility_code}>
                          {f.facility_code} - {f.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Date</Label>
                <Input
                  type="date"
                  value={bedsForm.log_date}
                  onChange={(e) => setBedsForm((prev) => ({ ...prev, log_date: e.target.value }))}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label>Total Beds</Label>
                <Input
                  type="number"
                  min="0"
                  value={bedsForm.total_beds}
                  onChange={(e) => setBedsForm((prev) => ({ ...prev, total_beds: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label>Occupied Beds</Label>
                <Input
                  type="number"
                  min="0"
                  value={bedsForm.occupied_beds}
                  onChange={(e) => setBedsForm((prev) => ({ ...prev, occupied_beds: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label>Oxygen Beds</Label>
                <Input
                  type="number"
                  min="0"
                  value={bedsForm.oxygen_beds}
                  onChange={(e) => setBedsForm((prev) => ({ ...prev, oxygen_beds: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label>ICU Beds</Label>
                <Input
                  type="number"
                  min="0"
                  value={bedsForm.icu_beds}
                  onChange={(e) => setBedsForm((prev) => ({ ...prev, icu_beds: e.target.value }))}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={postBeds.isPending || !bedsForm.facility_code}>
                {postBeds.isPending ? "Saving..." : "Save"}
              </Button>
            </DialogFooter>
          </form>
        )
    }
  }

  const renderTable = () => {
    switch (activeTab) {
      case "footfall":
        return footfall && footfall.data.length > 0 ? (
          <>
            <div className="overflow-auto">
              <Table>
                <TableHeader><TableRow><TableHead>Facility</TableHead><TableHead>Date</TableHead><TableHead className="text-right">OPD</TableHead><TableHead className="text-right">IPD</TableHead><TableHead className="text-right">Deliveries</TableHead><TableHead>Source</TableHead></TableRow></TableHeader>
                <TableBody>{footfall.data.map((r: any, i: number) => <TableRow key={r.id} className={i % 2 === 0 ? "bg-muted/30" : ""}><TableCell>{r.facility_code}</TableCell><TableCell>{new Date(r.log_date).toLocaleDateString()}</TableCell><TableCell className="text-right font-mono tabular-nums">{r.opd_count}</TableCell><TableCell className="text-right font-mono tabular-nums">{r.ipd_count}</TableCell><TableCell className="text-right font-mono tabular-nums">{r.deliveries}</TableCell><TableCell><Badge variant="secondary">{r.provenance}</Badge></TableCell></TableRow>)}</TableBody>
              </Table>
            </div>
            <Pagination page={page} total={footfall.total} onPageChange={setPage} />
          </>
        ) : <div className="text-center py-12 text-muted-foreground">No footfall records</div>
      case "staff":
        return staff && staff.data.length > 0 ? (
          <>
            <div className="overflow-auto">
              <Table>
                <TableHeader><TableRow><TableHead>Staff</TableHead><TableHead>Facility</TableHead><TableHead>Date</TableHead><TableHead>Present</TableHead><TableHead>Shift</TableHead><TableHead>Source</TableHead></TableRow></TableHeader>
                <TableBody>{staff.data.map((r: any, i: number) => <TableRow key={r.id} className={i % 2 === 0 ? "bg-muted/30" : ""}><TableCell>{r.staff_name}</TableCell><TableCell>{r.facility_code}</TableCell><TableCell>{new Date(r.log_date).toLocaleDateString()}</TableCell><TableCell><Badge variant={r.present ? "success" : "destructive"}>{r.present ? "Present" : "Absent"}</Badge></TableCell><TableCell>{r.shift}</TableCell><TableCell><Badge variant="secondary">{r.provenance}</Badge></TableCell></TableRow>)}</TableBody>
              </Table>
            </div>
            <Pagination page={page} total={staff.total} onPageChange={setPage} />
          </>
        ) : <div className="text-center py-12 text-muted-foreground">No staff attendance records</div>
      case "beds":
        return beds && beds.data.length > 0 ? (
          <>
            <div className="overflow-auto">
              <Table>
                <TableHeader><TableRow><TableHead>Facility</TableHead><TableHead>Date</TableHead><TableHead className="text-right">Total</TableHead><TableHead className="text-right">Occupied</TableHead><TableHead className="text-right">Occupancy %</TableHead><TableHead className="text-right">O₂ Beds</TableHead><TableHead className="text-right">ICU</TableHead><TableHead>Source</TableHead></TableRow></TableHeader>
                <TableBody>{beds.data.map((r: any, i: number) => <TableRow key={r.id} className={i % 2 === 0 ? "bg-muted/30" : ""}><TableCell>{r.facility_code}</TableCell><TableCell>{new Date(r.log_date).toLocaleDateString()}</TableCell><TableCell className="text-right font-mono tabular-nums">{r.total_beds}</TableCell><TableCell className="text-right font-mono tabular-nums">{r.occupied_beds}</TableCell><TableCell className="text-right font-mono tabular-nums">{r.total_beds > 0 ? ((r.occupied_beds / r.total_beds) * 100).toFixed(1) : 0}%</TableCell><TableCell className="text-right font-mono tabular-nums">{r.oxygen_beds}</TableCell><TableCell className="text-right font-mono tabular-nums">{r.icu_beds}</TableCell><TableCell><Badge variant="secondary">{r.provenance}</Badge></TableCell></TableRow>)}</TableBody>
              </Table>
            </div>
            <Pagination page={page} total={beds.total} onPageChange={setPage} />
          </>
        ) : <div className="text-center py-12 text-muted-foreground">No bed status records</div>
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold">Operational Data</h1>
            <p className="text-sm text-muted-foreground">Footfall, staff attendance & bed occupancy</p>
          </div>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button><Plus className="h-4 w-4 mr-2" /> Log Entry</Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle>{activeTab === "footfall" ? "Log Footfall" : activeTab === "staff" ? "Log Staff Attendance" : "Log Bed Status"}</DialogTitle>
                <DialogDescription>Record operational data for a facility.</DialogDescription>
              </DialogHeader>
              {renderDialog()}
            </DialogContent>
          </Dialog>
        </div>

        {/* Tabs */}
        <Card>
          <CardHeader>
            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="footfall"><Users className="h-4 w-4 mr-2" /> Footfall</TabsTrigger>
                <TabsTrigger value="staff"><Building2 className="h-4 w-4 mr-2" /> Staff</TabsTrigger>
                <TabsTrigger value="beds"><Bed className="h-4 w-4 mr-2" /> Beds</TabsTrigger>
              </TabsList>
            </Tabs>
          </CardHeader>
          <CardContent>
            {activeTab === "footfall" && footfallLoading && <div className="h-64 flex items-center justify-center text-muted-foreground">Loading...</div>}
            {activeTab === "staff" && staffLoading && <div className="h-64 flex items-center justify-center text-muted-foreground">Loading...</div>}
            {activeTab === "beds" && bedsLoading && <div className="h-64 flex items-center justify-center text-muted-foreground">Loading...</div>}
            {renderTable()}
          </CardContent>
        </Card>

        {/* Summary Cards */}
        <div className="grid gap-4 sm:grid-cols-3">
          <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Total Facilities</p><p className="text-3xl font-bold data-num">{facilities?.length || 0}</p></div><Users className="h-10 w-10 text-muted-foreground/30" /></div></CardContent></Card>
          <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Today's OPD (est.)</p><p className="text-3xl font-bold data-num">{footfall?.data.filter((r: any) => r.log_date === new Date().toISOString().split("T")[0]).reduce((s: number, r: any) => s + r.opd_count, 0) || 0}</p></div><TrendingUp className="h-10 w-10 text-muted-foreground/30" /></div></CardContent></Card>
          <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Bed Occupancy (avg)</p><p className="text-3xl font-bold data-num">{beds?.data.length ? (beds.data.reduce((s: number, r: any) => s + (r.total_beds > 0 ? r.occupied_beds / r.total_beds : 0), 0) / beds.data.length * 100).toFixed(1) : 0}%</p></div><Bed className="h-10 w-10 text-muted-foreground/30" /></div></CardContent></Card>
        </div>
      </div>
    </AppShell>
  )
}

function Pagination({ page, total, onPageChange }: { page: number; total: number; onPageChange: (p: number) => void }) {
  return (
    <div className="flex items-center justify-between mt-4">
      <p className="text-sm text-muted-foreground">Showing {((page - 1) * 20) + 1} to {Math.min(page * 20, total)} of {total}</p>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" onClick={() => onPageChange(Math.max(1, page - 1))} disabled={page === 1}>Previous</Button>
        <Button variant="outline" size="sm" onClick={() => onPageChange(page + 1)} disabled={page * 20 >= total}>Next</Button>
      </div>
    </div>
  )
}