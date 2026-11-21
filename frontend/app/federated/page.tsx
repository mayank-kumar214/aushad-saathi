"use client"

import * as React from "react"
import { useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { AppShell } from "@/components/layout/app-shell"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table"
import { Network, Play, Cpu } from "lucide-react"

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

const statusVariant = (s: string) => ({
  COMPLETED: "success",
  RUNNING: "info",
  PENDING: "warning",
  FAILED: "destructive",
}[s || ""] || "secondary")

export default function FederatedPage() {
  const queryClient = useQueryClient()
  const [numRounds, setNumRounds] = useState(3)
  const [numClients, setNumClients] = useState(5)
  const [running, setRunning] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [lastResult, setLastResult] = useState<any>(null)

  const { data: rounds, isLoading } = useQuery({
    queryKey: ["federated-rounds"],
    queryFn: () => fetchJson<{ data: any[]; total: number }>("/federated/rounds")
      .then(r => r ?? { data: [], total: 0 }),
  })

  const runRound = async () => {
    setRunning(true)
    setMessage(null)
    try {
      const res = await fetch(`${API_BASE}/federated/run`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${localStorage.getItem("access_token")}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ num_rounds: Number(numRounds), num_clients: Number(numClients) }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.detail || "Federated run failed")
      setLastResult(data.data || data)
      setMessage({ ok: true, text: `Federated round complete: ${data.data?.rounds ?? "?"} rounds, ${data.data?.clients ?? "?"} clients` })
      queryClient.invalidateQueries({ queryKey: ["federated-rounds"] })
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : "Federated run failed" })
    } finally {
      setRunning(false)
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-semibold">Federated Learning</h1>
          <p className="text-sm text-muted-foreground">Privacy-preserving model rounds across simulated district clients</p>
        </div>

        {/* Run controls */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Network className="h-4 w-4 text-primary" /> Federated Round Runner
            </CardTitle>
            <CardDescription>
              Simulates Flower-style FedAvg: each client trains on its local district data, weights are aggregated
              server-side, and per-round metrics are recorded in the database.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-4 items-end">
              <div className="space-y-2 w-36">
                <Label htmlFor="num_rounds">Rounds</Label>
                <Input id="num_rounds" type="number" min={1} max={20} value={numRounds} onChange={e => setNumRounds(parseInt(e.target.value) || 1)} />
              </div>
              <div className="space-y-2 w-36">
                <Label htmlFor="num_clients">Clients</Label>
                <Input id="num_clients" type="number" min={2} max={50} value={numClients} onChange={e => setNumClients(parseInt(e.target.value) || 2)} />
              </div>
              <Button onClick={runRound} disabled={running} className="w-full sm:w-auto">
                {running ? <><Cpu className="h-4 w-4 mr-2 animate-spin" /> Running...</> : <><Play className="h-4 w-4 mr-2" /> Start Federated Round</>}
              </Button>
            </div>
            {message && (
              <p className={message.ok ? "text-sm text-green-700 dark:text-green-400" : "text-sm text-destructive"}>
                {message.text}
              </p>
            )}
            {lastResult?.results && lastResult.results.length > 0 && (
              <div className="text-xs text-muted-foreground">
                Last round metrics:{" "}
                {lastResult.results.map((r: any, i: number) => (
                  <Badge key={i} variant="outline" className="mr-1">
                    {r.round !== undefined ? `R${r.round}` : `R${i + 1}`}
                    {r.global_metric !== undefined ? ` · ${r.global_metric}` : ""}
                  </Badge>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Rounds history */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Rounds History</CardTitle>
            <Badge variant="secondary">{rounds?.data?.length || 0} rounds</Badge>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="h-40 flex items-center justify-center text-muted-foreground">Loading...</div>
            ) : rounds && rounds.data.length > 0 ? (
              <div className="overflow-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Round</TableHead>
                      <TableHead>Model</TableHead>
                      <TableHead>Strategy</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Clients</TableHead>
                      <TableHead className="text-right">Samples</TableHead>
                      <TableHead className="text-right">Global Metric</TableHead>
                      <TableHead>Finished</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rounds.data.map((r: any, i: number) => (
                      <TableRow key={r.id} className={i % 2 === 0 ? "bg-muted/30" : ""}>
                        <TableCell className="font-mono text-xs">#{r.round_number}</TableCell>
                        <TableCell className="text-sm">{r.model_name}</TableCell>
                        <TableCell><Badge variant="outline">{r.strategy}</Badge></TableCell>
                        <TableCell><Badge variant={statusVariant(r.status) as any}>{r.status}</Badge></TableCell>
                        <TableCell className="text-right font-mono tabular-nums">{r.clients_count}</TableCell>
                        <TableCell className="text-right font-mono tabular-nums">{r.total_samples}</TableCell>
                        <TableCell className="text-right font-mono tabular-nums">
                          {r.global_metric !== null && r.global_metric !== undefined ? r.global_metric : "—"}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {r.finished_at ? new Date(r.finished_at).toLocaleString() : "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <div className="text-center py-12 text-muted-foreground">No federated rounds recorded yet — run one above</div>
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  )
}