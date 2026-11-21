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
import { Truck, Plus, Search, Filter, ArrowRight, Package, MapPin, Clock } from "lucide-react"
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

const statusColor = (s: string) => ({
  PROPOSED: "info",
  APPROVED: "success",
  DISPATCHED: "warning",
  IN_TRANSIT: "info",
  DELIVERED: "success",
  REJECTED: "destructive",
  CANCELLED: "secondary",
}[s] || "secondary")

const priorityColor = (p: string) => ({
  CRITICAL: "destructive",
  HIGH: "warning",
  MEDIUM: "info",
  LOW: "success",
}[p] || "secondary")

export default function TransfersPage() {
  const queryClient = useQueryClient()
  const [statusFilter, setStatusFilter] = React.useState("")
  const [page, setPage] = React.useState(1)
  const [dialogOpen, setDialogOpen] = React.useState(false)
  const [editTransfer, setEditTransfer] = React.useState<any>(null)
  const [proposeForm, setProposeForm] = React.useState({
    from_facility_code: "",
    to_facility_code: "",
    medicine_code: "",
    quantity: "",
    priority: "MEDIUM",
    reason: "",
  })

  const { data: transfers, isLoading } = useQuery({
    queryKey: ["transfers", statusFilter, page],
    queryFn: () => fetchJson<{ data: any[]; total: number }>(
      `/transfers?status=${statusFilter}&page=${page}&limit=20`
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

  const proposeMutation = useMutation({
    mutationFn: (body: any) => fetchJson("/transfers", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["transfers"] })
      setDialogOpen(false)
    },
  })

  const actionMutation = useMutation({
    mutationFn: ({ id, action }: { id: number; action: string }) =>
      fetchJson(`/transfers/${id}/${action}`, { method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["transfers"] }),
  })

  const handlePropose = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!proposeForm.from_facility_code || !proposeForm.to_facility_code || !proposeForm.medicine_code || !proposeForm.quantity) {
      alert("Please select source and destination facilities, medicine, and enter quantity.")
      return
    }
    const data = {
      from_facility_code: proposeForm.from_facility_code,
      to_facility_code: proposeForm.to_facility_code,
      medicine_code: proposeForm.medicine_code,
      quantity: parseInt(proposeForm.quantity, 10),
      priority: proposeForm.priority,
      reason: proposeForm.reason || "Manual transfer proposal",
    }
    proposeMutation.mutate(data)
  }

  const statusOptions = ["PROPOSED", "APPROVED", "DISPATCHED", "IN_TRANSIT", "DELIVERED", "REJECTED", "CANCELLED"]
  const priorityOptions = ["LOW", "MEDIUM", "HIGH", "CRITICAL"]

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold">Transfers</h1>
            <p className="text-sm text-muted-foreground">Inter-facility stock redistribution</p>
          </div>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button><Plus className="h-4 w-4 mr-2" /> Propose Transfer</Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle>Propose New Transfer</DialogTitle>
                <DialogDescription>Create a transfer proposal from source to destination facility.</DialogDescription>
              </DialogHeader>
              <form onSubmit={handlePropose} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="from_facility_code">From Facility (Source)</Label>
                    <Select
                      value={proposeForm.from_facility_code}
                      onValueChange={v => setProposeForm(p => ({ ...p, from_facility_code: v }))}
                    >
                      <SelectTrigger><SelectValue placeholder="Select source facility" /></SelectTrigger>
                      <SelectContent>
                        {facilities?.filter(f => f.facility_type === "DW").map(f => (
                          <SelectItem key={f.facility_code} value={f.facility_code}>
                            {f.facility_code} - {f.name} (DW)
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="to_facility_code">To Facility (Destination)</Label>
                    <Select
                      value={proposeForm.to_facility_code}
                      onValueChange={v => setProposeForm(p => ({ ...p, to_facility_code: v }))}
                    >
                      <SelectTrigger><SelectValue placeholder="Select destination facility" /></SelectTrigger>
                      <SelectContent>
                        {facilities?.filter(f => ["PHC", "CHC"].includes(f.facility_type)).map(f => (
                          <SelectItem key={f.facility_code} value={f.facility_code}>
                            {f.facility_code} - {f.name} ({f.facility_type})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="medicine_code">Medicine</Label>
                    <Select
                      value={proposeForm.medicine_code}
                      onValueChange={v => setProposeForm(p => ({ ...p, medicine_code: v }))}
                    >
                      <SelectTrigger><SelectValue placeholder="Select medicine" /></SelectTrigger>
                      <SelectContent>
                        {medicines?.map(m => <SelectItem key={m.medicine_code} value={m.medicine_code}>{m.medicine_code} - {m.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="quantity">Quantity</Label>
                    <Input
                      name="quantity"
                      type="number"
                      min="1"
                      placeholder="100"
                      value={proposeForm.quantity}
                      onChange={e => setProposeForm(p => ({ ...p, quantity: e.target.value }))}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="priority">Priority</Label>
                    <Select
                      value={proposeForm.priority}
                      onValueChange={v => setProposeForm(p => ({ ...p, priority: v }))}
                    >
                      <SelectTrigger><SelectValue placeholder="Select priority" /></SelectTrigger>
                      <SelectContent>
                        {priorityOptions.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="sm:col-span-2 space-y-2">
                    <Label htmlFor="reason">Reason / Justification</Label>
                    <Input
                      name="reason"
                      placeholder="e.g., OR-Tools optimization covering 150 units of deficit"
                      value={proposeForm.reason}
                      onChange={e => setProposeForm(p => ({ ...p, reason: e.target.value }))}
                      required
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" type="button" onClick={() => setDialogOpen(false)}>Cancel</Button>
                  <Button type="submit" disabled={proposeMutation.isPending}>{proposeMutation.isPending ? "Proposing..." : "Propose"}</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        {/* Filters */}
        <Card>
          <CardContent className="pt-6">
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="space-y-2 w-full sm:w-48">
                <Label htmlFor="status_filter">Status</Label>
                <Select value={statusFilter} onValueChange={v => { setStatusFilter(v); setPage(1); }}>
                  <SelectTrigger><SelectValue placeholder="All statuses" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">All statuses</SelectItem>
                    {statusOptions.map(s => <SelectItem key={s} value={s}>{s.replace("_", " ")}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex-1" />
            </div>
          </CardContent>
        </Card>

        {/* Transfers Table */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Transfer Proposals</CardTitle>
            <Badge variant="secondary">{transfers?.total || 0} total</Badge>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="h-64 flex items-center justify-center text-muted-foreground">Loading...</div>
            ) : transfers && transfers.data.length > 0 ? (
              <>
                <div className="overflow-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>ID</TableHead>
                        <TableHead>From → To</TableHead>
                        <TableHead>Medicine</TableHead>
                        <TableHead className="text-right">Qty</TableHead>
                        <TableHead>Priority</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Reason</TableHead>
                        <TableHead className="w-40">Created</TableHead>
                        <TableHead className="w-60">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {transfers.data.map((t: any, i: number) => (
                        <TableRow key={t.id} className={i % 2 === 0 ? "bg-muted/30" : ""}>
                          <TableCell className="font-mono text-xs">#{t.id}</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2 text-sm">
                              <span className="font-medium">{t.from_facility_code}</span>
                              <ArrowRight className="h-3 w-3 text-muted-foreground" />
                              <span>{t.to_facility_code}</span>
                            </div>
                          </TableCell>
                          <TableCell>{t.medicine_code}</TableCell>
                          <TableCell className="text-right font-mono tabular-nums">{t.quantity.toLocaleString()}</TableCell>
                          <TableCell>
                            <Badge variant={priorityColor(t.priority) as any}>{t.priority}</Badge>
                          </TableCell>
                          <TableCell>
                            <Badge variant={statusColor(t.status) as any} className="capitalize">
                              {t.status.replace("_", " ")}
                            </Badge>
                          </TableCell>
                          <TableCell className="max-w-xs truncate">{t.reason}</TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {new Date(t.created_at).toLocaleString()}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1">
                              {t.status === "PROPOSED" && (
                                <>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => actionMutation.mutate({ id: t.id, action: "approve" })}
                                    disabled={actionMutation.isPending}
                                    title="Approve"
                                  >
                                    <CheckCircle className="h-4 w-4 text-green-600" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => actionMutation.mutate({ id: t.id, action: "cancel" })}
                                    disabled={actionMutation.isPending}
                                    title="Cancel"
                                  >
                                    <XCircle className="h-4 w-4 text-red-600" />
                                  </Button>
                                </>
                              )}
                              {t.status === "APPROVED" && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => actionMutation.mutate({ id: t.id, action: "dispatch" })}
                                  disabled={actionMutation.isPending}
                                  title="Dispatch"
                                >
                                  <Truck className="h-4 w-4 text-blue-600" />
                                </Button>
                              )}
                              {t.status === "DISPATCHED" && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => actionMutation.mutate({ id: t.id, action: "in_transit" })}
                                  disabled={actionMutation.isPending}
                                  title="Mark In Transit"
                                >
                                  <ArrowRight className="h-4 w-4 text-amber-600" />
                                </Button>
                              )}
                              {t.status === "IN_TRANSIT" && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => actionMutation.mutate({ id: t.id, action: "deliver" })}
                                  disabled={actionMutation.isPending}
                                  title="Mark Delivered"
                                >
                                  <Package className="h-4 w-4 text-green-600" />
                                </Button>
                              )}
                              {t.status === "DELIVERED" && (
                                <Badge variant="success">Completed</Badge>
                              )}
                              {t.status === "CANCELLED" && (
                                <Badge variant="secondary">Cancelled</Badge>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                {/* Pagination */}
                <div className="flex items-center justify-between mt-4">
                  <p className="text-sm text-muted-foreground">
                    Showing {((page - 1) * 20) + 1} to {Math.min(page * 20, transfers.total)} of {transfers.total}
                  </p>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}>Previous</Button>
                    <Button variant="outline" size="sm" onClick={() => setPage(p => p + 1)} disabled={page * 20 >= transfers.total}>Next</Button>
                  </div>
                </div>
              </>
            ) : (
              <div className="text-center py-12 text-muted-foreground">No transfer proposals found</div>
            )}
          </CardContent>
        </Card>

        {/* OR-Tools Optimizer */}
        <Card className="border-primary/30">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Brain className="h-5 w-5 text-primary" />
              OR-Tools Redistribution Optimizer
            </CardTitle>
            <Badge variant="info">AI-Powered</Badge>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground mb-4">
              Run the OR-Tools MIP optimizer to generate optimal transfer proposals for a district based on
              current stock, demand forecasts, distance constraints, and fairness rules.
            </p>
            <OptimizerForm />
          </CardContent>
        </Card>
      </div>
    </AppShell>
  )
}

function OptimizerForm() {
  const [district, setDistrict] = React.useState("")
  const [running, setRunning] = React.useState(false)
  const [results, setResults] = React.useState<any[]>([])

  const { data: districts } = useQuery({
    queryKey: ["districts"],
    queryFn: () => fetchJson<{ data: any[] }>("/districts").then(r => r.data),
  })

  const runOptimizer = async () => {
    if (!district) return
    setRunning(true)
    try {
      const res = await fetch(`${API_BASE}/ai/optimize/transfers`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${localStorage.getItem("access_token")}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ district_id: parseInt(district), horizon_days: 14 }),
      })
      if (!res.ok) throw new Error("Optimization failed")
      const data = await res.json()
      setResults((data.data?.proposals) || [])
    } catch (err) {
      console.error(err)
      alert("Optimization failed: " + (err instanceof Error ? err.message : "Unknown error"))
    } finally {
      setRunning(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-4 items-end">
        <div className="space-y-2 w-full sm:w-64">
          <Label htmlFor="district">District</Label>
          <Select value={district} onValueChange={setDistrict}>
            <SelectTrigger><SelectValue placeholder="Select district" /></SelectTrigger>
            <SelectContent>
              {districts?.map(d => <SelectItem key={d.id} value={d.id.toString()}>{d.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <Button onClick={runOptimizer} disabled={running || !district} className="w-full sm:w-auto">
          {running ? "Optimizing..." : "Run Optimizer"}
        </Button>
      </div>

      {results.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-sm font-medium">Optimizer Proposals ({results.length})</h4>
          <div className="overflow-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>From</TableHead>
                  <TableHead>To</TableHead>
                  <TableHead>Medicine</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead>Priority</TableHead>
                  <TableHead>Reason</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {results.map((p: any, i: number) => (
                  <TableRow key={i} className={i % 2 === 0 ? "bg-muted/30" : ""}>
                    <TableCell>{p.from_facility_code}</TableCell>
                    <TableCell>{p.to_facility_code}</TableCell>
                    <TableCell>{p.medicine_code}</TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{p.quantity}</TableCell>
                    <TableCell><Badge variant={priorityColor(p.priority) as any}>{p.priority}</Badge></TableCell>
                    <TableCell className="text-xs text-muted-foreground">{p.reason}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}
    </div>
  )
}

// Icons
function Brain({ className, ...props }: React.SVGProps<SVGSVGElement>) {
  return <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} {...props}><path d="M12 5a3 3 0 1 0-3 3c0 1.5 1.5 3 3 3s3-1.5 3-3a3 3 0 0 0-3-3z"/><path d="M12 2v3"/><path d="M12 19v3"/><path d="M4.93 4.93l2.12 2.12"/><path d="M16.95 16.95l2.12 2.12"/><path d="M2 12h3"/><path d="M19 12h3"/><path d="M4.93 19.07l2.12-2.12"/><path d="M16.95 7.05l2.12-2.12"/></svg>
}
function CheckCircle({ className, ...props }: React.SVGProps<SVGSVGElement>) {
  return <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} {...props}><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
}
function XCircle({ className, ...props }: React.SVGProps<SVGSVGElement>) {
  return <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} {...props}><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>
}