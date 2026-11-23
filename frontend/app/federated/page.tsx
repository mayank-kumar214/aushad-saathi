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
import { Network, Play } from "lucide-react"

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "/api/v1"

async function fetchJson<T>(url: string, options?: RequestInit): Promise<T> {
  const token = localStorage.getItem("access_token")
  const response = await fetch(`${API_BASE}${url}`, {
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...options?.headers },
    ...options,
  })
  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: "Request failed" }))
    throw new Error(error.detail || `Request failed: ${response.status}`)
  }
  return response.json()
}

export default function FederatedPage() {
  const queryClient = useQueryClient()
  const [rounds, setRounds] = React.useState("3")
  const [clients, setClients] = React.useState("5")
  const [message, setMessage] = React.useState<{ ok: boolean; text: string } | null>(null)
  const roundsQuery = useQuery({
    queryKey: ["federated-rounds"],
    queryFn: () => fetchJson<{ data: any[]; total: number }>("/federated/rounds").then((result) => result ?? { data: [], total: 0 }),
  })
  const runMutation = useMutation({
    mutationFn: async () => {
      const numRounds = Number(rounds)
      const numClients = Number(clients)
      if (!Number.isInteger(numRounds) || numRounds < 1 || numRounds > 20) throw new Error("Rounds must be a whole number from 1 to 20.")
      if (!Number.isInteger(numClients) || numClients < 2 || numClients > 50) throw new Error("Clients must be a whole number from 2 to 50.")
      return fetchJson(`/federated/run`, {
        method: "POST",
        body: JSON.stringify({ num_rounds: numRounds, num_clients: numClients }),
      })
    },
    onSuccess: (result: any) => {
      const data = result.data ?? result
      setMessage({ ok: true, text: `Complete: ${data.rounds ?? "?"} rounds across ${data.clients ?? "?"} clients.` })
      queryClient.invalidateQueries({ queryKey: ["federated-rounds"] })
    },
    onError: (error: Error) => setMessage({ ok: false, text: error.message }),
  })

  const history = roundsQuery.data?.data ?? []
  const latest = history[0]

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div><h1 className="carbon-display-md text-[32px]">Federated Learning</h1><p className="text-[14px] text-ink-muted">Privacy-preserving simulated district rounds</p></div>
          <SourceBadge source="SIMULATED" />
        </div>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between"><CardTitle className="flex items-center gap-2"><Network className="h-5 w-5 text-primary" />Federated round runner</CardTitle><Badge variant="secondary">FedAvg</Badge></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-[180px_180px_auto] sm:items-end">
              <div className="space-y-2"><Label htmlFor="round-count">Rounds</Label><Input id="round-count" type="number" min="1" max="20" value={rounds} onChange={(event) => setRounds(event.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="client-count">Clients</Label><Input id="client-count" type="number" min="2" max="50" value={clients} onChange={(event) => setClients(event.target.value)} /></div>
              <Button onClick={() => { setMessage(null); runMutation.mutate() }} disabled={runMutation.isPending}>{runMutation.isPending ? "Running..." : <><Play className="mr-2 h-4 w-4" />Start round</>}</Button>
            </div>
            {message && <div role={message.ok ? "status" : "alert"} className={`border-l-2 p-3 text-[14px] ${message.ok ? "border-success bg-surface-1" : "border-error bg-surface-1"}`}>{message.text}</div>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between"><CardTitle>Latest round quality</CardTitle><SourceBadge source="DERIVED" /></CardHeader>
          <CardContent>
            {roundsQuery.isLoading ? <Skeleton className="h-32 w-full" /> : roundsQuery.isError ? <EmptyState title="Could not load rounds" description="The federated run service returned an error." /> : latest ? (
              <div className="grid gap-4 sm:grid-cols-4">
                <div><p className="text-[12px] text-ink-muted">Round</p><p className="text-[24px] font-normal">#{latest.round_number}</p></div>
                <div><p className="text-[12px] text-ink-muted">Status</p><Badge variant={latest.status === "COMPLETED" ? "success" : latest.status === "FAILED" ? "destructive" : "warning"}>{latest.status}</Badge></div>
                <div><p className="text-[12px] text-ink-muted">Global metric</p><p className="text-[24px] font-normal tabular-nums">{latest.global_metric ?? "—"}</p></div>
                <div><p className="text-[12px] text-ink-muted">Clients / samples</p><p className="text-[24px] font-normal tabular-nums">{latest.clients_count} / {latest.total_samples}</p></div>
              </div>
            ) : <EmptyState title="No federated rounds" description="Start a round to create the first quality signal." />}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between"><CardTitle>Round history</CardTitle><Badge variant="secondary">{history.length} rounds</Badge></CardHeader>
          <CardContent>
            {roundsQuery.isLoading ? <Skeleton className="h-40 w-full" /> : roundsQuery.isError ? <EmptyState title="Could not load history" description="Round history is unavailable." /> : history.length ? (
              <div className="divide-y divide-hairline border-y border-hairline">
                {history.map((round: any) => (
                  <div key={round.id} className="grid gap-2 py-3 sm:grid-cols-[80px_1fr_100px_120px] sm:items-center">
                    <p className="text-[14px] font-semibold">#{round.round_number}</p>
                    <p className="text-[14px]">{round.model_name} · {round.strategy}</p>
                    <Badge variant={round.status === "COMPLETED" ? "success" : round.status === "FAILED" ? "destructive" : "warning"}>{round.status}</Badge>
                    <div className="text-right"><p className="text-[14px] tabular-nums">{round.clients_count} clients</p><p className="text-[12px] text-ink-muted">{round.total_samples} samples</p></div>
                  </div>
                ))}
              </div>
            ) : <EmptyState title="No round history" description="Completed and failed rounds will appear here." />}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  )
}
