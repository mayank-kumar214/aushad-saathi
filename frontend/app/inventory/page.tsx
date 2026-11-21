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
import { Package, Plus, Search, Filter, Download, AlertTriangle, TrendingUp } from "lucide-react"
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

export default function InventoryPage() {
  const queryClient = useQueryClient()
  const [search, setSearch] = React.useState("")
  const [facilityFilter, setFacilityFilter] = React.useState("")
  const [medicineFilter, setMedicineFilter] = React.useState("")
  const [page, setPage] = React.useState(1)
  const [dialogOpen, setDialogOpen] = React.useState(false)
  const [editItem, setEditItem] = React.useState<any>(null)
  const [movementForm, setMovementForm] = React.useState({
    facility_code: "",
    medicine_code: "",
    delta: "",
    reason: "RECEIVED",
    note: "",
  })

  const { data: balances, isLoading } = useQuery({
    queryKey: ["balances", search, facilityFilter, medicineFilter, page],
    queryFn: () => fetchJson<{ data: any[]; total: number }>(
      `/inventory/balances?search=${search}&facility=${facilityFilter}&medicine=${medicineFilter}&page=${page}&limit=20`
    ).then(r => r ?? { data: [], total: 0 }),
  })

  const { data: facilities = [] } = useQuery({
    queryKey: ["facilities"],
    queryFn: () => fetchJson<{ data: any[] }>("/facilities").then(r => r.data ?? []),
  })

  const { data: medicines = [] } = useQuery({
    queryKey: ["medicines"],
    queryFn: () => fetchJson<{ data: any[] }>("/medicines").then(r => r.data ?? []),
  })

  const postMovement = useMutation({
    mutationFn: (body: any) => fetchJson("/inventory/movement", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["balances"] })
      queryClient.invalidateQueries({ queryKey: ["overview"] })
      setDialogOpen(false)
    },
  })

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!movementForm.facility_code || !movementForm.medicine_code || !movementForm.delta) {
      alert("Please select Facility, Medicine, and enter a Quantity.")
      return
    }
    const data = {
      facility_code: movementForm.facility_code,
      medicine_code: movementForm.medicine_code,
      delta: parseInt(movementForm.delta, 10),
      reason: movementForm.reason,
      occurred_at: new Date().toISOString(),
      note: movementForm.note || undefined,
      source: "OPERATIONAL" as const,
    }
    postMovement.mutate(data)
  }

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold">Inventory</h1>
            <p className="text-sm text-muted-foreground">Stock balances & movement log</p>
          </div>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button><Plus className="h-4 w-4 mr-2" /> Log Movement</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Log Stock Movement</DialogTitle>
                <DialogDescription>Record a receipt, dispense, transfer, or adjustment.</DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="facility_code">Facility</Label>
                    <Select
                      value={movementForm.facility_code}
                      onValueChange={v => setMovementForm(p => ({ ...p, facility_code: v }))}
                    >
                      <SelectTrigger><SelectValue placeholder="Select facility" /></SelectTrigger>
                      <SelectContent>
                        {facilities?.map(f => <SelectItem key={f.facility_code} value={f.facility_code}>{f.facility_code} - {f.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="medicine_code">Medicine</Label>
                    <Select
                      value={movementForm.medicine_code}
                      onValueChange={v => setMovementForm(p => ({ ...p, medicine_code: v }))}
                    >
                      <SelectTrigger><SelectValue placeholder="Select medicine" /></SelectTrigger>
                      <SelectContent>
                        {medicines?.map(m => <SelectItem key={m.medicine_code} value={m.medicine_code}>{m.medicine_code} - {m.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="delta">Quantity (+/-)</Label>
                    <Input
                      name="delta"
                      type="number"
                      placeholder="+100 or -50"
                      value={movementForm.delta}
                      onChange={e => setMovementForm(p => ({ ...p, delta: e.target.value }))}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="reason">Reason</Label>
                    <Select
                      value={movementForm.reason}
                      onValueChange={v => setMovementForm(p => ({ ...p, reason: v }))}
                    >
                      <SelectTrigger><SelectValue placeholder="Select reason" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="RECEIVED">Received</SelectItem>
                        <SelectItem value="DISPENSE">Dispense</SelectItem>
                        <SelectItem value="TRANSFER_IN">Transfer In</SelectItem>
                        <SelectItem value="TRANSFER_OUT">Transfer Out</SelectItem>
                        <SelectItem value="ADJUSTMENT">Adjustment</SelectItem>
                        <SelectItem value="EXPIRY">Expiry</SelectItem>
                        <SelectItem value="DAMAGE">Damage</SelectItem>
                        <SelectItem value="OPENING_BALANCE">Opening Balance</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="sm:col-span-2 space-y-2">
                    <Label htmlFor="note">Note</Label>
                    <Input
                      name="note"
                      placeholder="Optional note"
                      value={movementForm.note}
                      onChange={e => setMovementForm(p => ({ ...p, note: e.target.value }))}
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" type="button" onClick={() => setDialogOpen(false)}>Cancel</Button>
                  <Button type="submit" disabled={postMovement.isPending}>{postMovement.isPending ? "Saving..." : "Save"}</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        {/* Filters */}
        <Card>
          <CardContent className="pt-6">
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search facility, medicine, batch..."
                  value={search}
                  onChange={e => { setSearch(e.target.value); setPage(1); }}
                  className="pl-10"
                />
              </div>
              <div className="space-y-2 w-full sm:w-48">
                <Label htmlFor="facility_filter">Facility</Label>
                <Select value={facilityFilter} onValueChange={v => { setFacilityFilter(v); setPage(1); }}>
                  <SelectTrigger><SelectValue placeholder="All facilities" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">All facilities</SelectItem>
                    {facilities?.map(f => <SelectItem key={f.facility_code} value={f.facility_code}>{f.facility_code}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2 w-full sm:w-48">
                <Label htmlFor="medicine_filter">Medicine</Label>
                <Select value={medicineFilter} onValueChange={v => { setMedicineFilter(v); setPage(1); }}>
                  <SelectTrigger><SelectValue placeholder="All medicines" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">All medicines</SelectItem>
                    {medicines?.map(m => <SelectItem key={m.medicine_code} value={m.medicine_code}>{m.medicine_code}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Balance Table */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Current Balances</CardTitle>
            <div className="flex items-center gap-2">
              <Badge variant="info">Append-only ledger</Badge>
              <Badge variant="secondary">Real-time</Badge>
            </div>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="h-64 flex items-center justify-center text-muted-foreground">Loading...</div>
            ) : balances?.data && balances.data.length > 0 ? (
              <>
                <div className="overflow-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Facility</TableHead>
                        <TableHead>Medicine</TableHead>
                        <TableHead className="text-right">Balance</TableHead>
                        <TableHead className="text-right">Reorder</TableHead>
                        <TableHead>Days of Cover</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Last Movement</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {balances.data?.map((row: any, i: number) => (
                        <TableRow key={`${row.facility_id}-${row.medicine_id}`} className={i % 2 === 0 ? "bg-muted/30" : ""}>
                          <TableCell className="font-medium">{row.facility_code}</TableCell>
                          <TableCell>{row.medicine_code}</TableCell>
                          <TableCell className="text-right font-mono tabular-nums">{row.balance.toLocaleString()}</TableCell>
                          <TableCell className="text-right font-mono tabular-nums">{row.reorder_threshold}</TableCell>
                          <TableCell>
                            {row.days_of_cover === null ? (
                              <span className="text-muted-foreground">—</span>
                            ) : (
                              <span className={cn(
                                "font-mono tabular-nums",
                                row.days_of_cover <= 0 && "text-destructive",
                                row.days_of_cover > 0 && row.days_of_cover <= 7 && "text-amber-600",
                                row.days_of_cover > 7 && row.days_of_cover <= 14 && "text-blue-600",
                                row.days_of_cover > 14 && "text-green-600"
                              )}>
                                {row.days_of_cover}
                              </span>
                            )}
                          </TableCell>
                          <TableCell>
                            <Badge variant={
                              row.days_of_cover === null ? "secondary" :
                              row.days_of_cover <= 0 ? "destructive" :
                              row.days_of_cover <= 7 ? "destructive" :
                              row.days_of_cover <= 14 ? "warning" :
                              row.days_of_cover <= 30 ? "info" : "success"
                            }>
                              {row.days_of_cover === null ? "No data" :
                               row.days_of_cover <= 0 ? "STOCK OUT" :
                               row.days_of_cover <= 7 ? "CRITICAL" :
                               row.days_of_cover <= 14 ? "LOW" :
                               row.days_of_cover <= 30 ? "OK" : "HEALTHY"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right text-muted-foreground text-xs">
                            {row.last_movement ? new Date(row.last_movement).toLocaleDateString() : "—"}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                {/* Pagination */}
                <div className="flex items-center justify-between mt-4">
                  <p className="text-sm text-muted-foreground">
                    Showing {((page - 1) * 20) + 1} to {Math.min(page * 20, balances.total)} of {balances.total}
                  </p>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}>Previous</Button>
                    <Button variant="outline" size="sm" onClick={() => setPage(p => p + 1)} disabled={page * 20 >= balances.total}>Next</Button>
                  </div>
                </div>
              </>
            ) : (
              <div className="text-center py-12 text-muted-foreground">No inventory records found</div>
            )}
          </CardContent>
        </Card>

        {/* Low Stock Alerts */}
        {balances?.data?.some((r: any) => r.days_of_cover !== null && r.days_of_cover <= 14) && (
          <Card className="border-destructive/30">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-destructive">Low Stock Items (≤14 days cover)</CardTitle>
              <Badge variant="destructive">{balances.data?.filter((r: any) => r.days_of_cover !== null && r.days_of_cover <= 14).length ?? 0} items</Badge>
            </CardHeader>
            <CardContent>
              <div className="overflow-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Facility</TableHead>
                      <TableHead>Medicine</TableHead>
                      <TableHead className="text-right">Balance</TableHead>
                      <TableHead>Days of Cover</TableHead>
                      <TableHead>Urgency</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {balances.data
                      ?.filter((r: any) => r.days_of_cover !== null && r.days_of_cover <= 14)
                      .sort((a: any, b: any) => a.days_of_cover - b.days_of_cover)
                      .map((row: any, i: number) => (
                        <TableRow key={`${row.facility_id}-${row.medicine_id}`} className={i % 2 === 0 ? "bg-muted/30" : ""}>
                          <TableCell className="font-medium">{row.facility_code}</TableCell>
                          <TableCell>{row.medicine_code}</TableCell>
                          <TableCell className="text-right font-mono tabular-nums">{row.balance.toLocaleString()}</TableCell>
                          <TableCell>
                            <span className={cn(
                              "font-mono tabular-nums",
                              row.days_of_cover <= 0 && "text-destructive font-bold",
                              row.days_of_cover > 0 && row.days_of_cover <= 7 && "text-amber-600",
                              row.days_of_cover > 7 && "text-blue-600"
                            )}>
                              {row.days_of_cover}
                            </span>
                          </TableCell>
                          <TableCell>
                            <Badge variant={
                              row.days_of_cover <= 0 ? "destructive" :
                              row.days_of_cover <= 7 ? "destructive" : "warning"
                            }>
                              {row.days_of_cover <= 0 ? "STOCK OUT" : row.days_of_cover <= 7 ? "CRITICAL" : "URGENT"}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </AppShell>
  )
}