"use client"

import * as React from "react"
import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { AppShell } from "@/components/layout/app-shell"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { User, KeyRound, Server, AlertCircle, CheckCircle2 } from "lucide-react"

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

export default function SettingsPage() {
  const [oldPassword, setOldPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [pwMessage, setPwMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [pwBusy, setPwBusy] = useState(false)

  const { data: profile, isLoading: profileLoading } = useQuery({
    queryKey: ["me"],
    queryFn: () => fetchJson<{ user: any }>("/auth/me")
      .then(r => r ?? { user: null }),
  })

  const { data: health } = useQuery({
    queryKey: ["health"],
    queryFn: () => fetchJson<any>("/system/health")
      .then(r => r ?? {}),
  })

  const changePassword = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setPwMessage(null)
    if (newPassword !== confirmPassword) {
      setPwMessage({ ok: false, text: "New passwords do not match" })
      return
    }
    if (newPassword.length < 8) {
      setPwMessage({ ok: false, text: "New password must be at least 8 characters" })
      return
    }
    setPwBusy(true)
    try {
      const res = await fetch(`${API_BASE}/auth/change-password`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${localStorage.getItem("access_token")}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ old_password: oldPassword, new_password: newPassword }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.detail || "Password change failed")
      setPwMessage({ ok: true, text: "Password updated successfully" })
      setOldPassword(""); setNewPassword(""); setConfirmPassword("")
    } catch (err) {
      setPwMessage({ ok: false, text: err instanceof Error ? err.message : "Password change failed" })
    } finally {
      setPwBusy(false)
    }
  }

  const user = profile?.user
  const scope = user?.access_scope || "—"

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-semibold">Settings</h1>
          <p className="text-sm text-muted-foreground">Profile, security, and system status</p>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Profile */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <User className="h-4 w-4 text-muted-foreground" /> Profile
              </CardTitle>
              <CardDescription>Signed-in identity and access scope</CardDescription>
            </CardHeader>
            <CardContent>
              {profileLoading ? (
                <div className="h-32 flex items-center justify-center text-muted-foreground">Loading...</div>
              ) : user ? (
                <dl className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <dt className="text-xs text-muted-foreground">Full name</dt>
                    <dd className="font-medium">{user.full_name}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Username</dt>
                    <dd className="font-mono">{user.username}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Role</dt>
                    <dd><Badge variant="outline" className="capitalize">{user.role_slug?.replace("_", " ")}</Badge></dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Scope</dt>
                    <dd className="font-medium capitalize">{String(scope).replace("_", " ")}</dd>
                  </div>
                  {user.facility_name && (
                    <div>
                      <dt className="text-xs text-muted-foreground">Facility</dt>
                      <dd className="font-medium">{user.facility_name}</dd>
                    </div>
                  )}
                  {user.district_name && (
                    <div>
                      <dt className="text-xs text-muted-foreground">District</dt>
                      <dd className="font-medium">{user.district_name}</dd>
                    </div>
                  )}
                  {user.state_code && (
                    <div>
                      <dt className="text-xs text-muted-foreground">State</dt>
                      <dd className="font-mono">{user.state_code}</dd>
                    </div>
                  )}
                </dl>
              ) : (
                <p className="text-sm text-muted-foreground">Could not load profile.</p>
              )}
            </CardContent>
          </Card>

          {/* Security */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-muted-foreground" /> Security
              </CardTitle>
              <CardDescription>Change your password (PBKDF2-hashed like the seed accounts)</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={changePassword} className="space-y-4">
                {pwMessage && (
                  <div className={pwMessage.ok
                    ? "flex items-center gap-2 p-3 rounded-md bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-400 text-sm"
                    : "flex items-center gap-2 p-3 rounded-md bg-destructive/10 text-destructive text-sm"}>
                    {pwMessage.ok ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
                    <span>{pwMessage.text}</span>
                  </div>
                )}
                <div className="space-y-2">
                  <Label htmlFor="old_password">Current password</Label>
                  <Input id="old_password" type="password" value={oldPassword} onChange={e => setOldPassword(e.target.value)} required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="new_password">New password</Label>
                  <Input id="new_password" type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} required placeholder="8+ characters" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confirm_password">Confirm new password</Label>
                  <Input id="confirm_password" type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} required />
                </div>
                <Button type="submit" disabled={pwBusy}>{pwBusy ? "Updating..." : "Update password"}</Button>
              </form>
            </CardContent>
          </Card>

          {/* System status */}
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Server className="h-4 w-4 text-muted-foreground" /> System Status
              </CardTitle>
              <CardDescription>Live connectivity checks from the backend health endpoint</CardDescription>
            </CardHeader>
            <CardContent>
              {health ? (
                <div className="flex flex-col sm:flex-row gap-6">
                  <div className="flex items-center gap-3">
                    <span className={health.status === "ok" ? "h-3 w-3 rounded-full bg-green-500" : "h-3 w-3 rounded-full bg-red-500"} />
                    <div>
                      <p className="text-sm font-medium">API</p>
                      <p className="text-xs text-muted-foreground">{health.status === "ok" ? "Healthy" : "Degraded"}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={health.database === "up" ? "h-3 w-3 rounded-full bg-green-500" : "h-3 w-3 rounded-full bg-red-500"} />
                    <div>
                      <p className="text-sm font-medium">PostgreSQL (Supabase)</p>
                      <p className="text-xs text-muted-foreground">{health.database === "up" ? "Connected" : "Unreachable"}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={health.redis === "up" ? "h-3 w-3 rounded-full bg-green-500" : "h-3 w-3 rounded-full bg-red-500"} />
                    <div>
                      <p className="text-sm font-medium">Redis (Upstash)</p>
                      <p className="text-xs text-muted-foreground">{health.redis === "up" ? "Connected" : "Unreachable"}</p>
                    </div>
                  </div>
                  <div className="ml-auto">
                    <Badge variant="secondary">{health.demo_mode ? "Demo mode" : "Production mode"}</Badge>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Health check unavailable.</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShell>
  )
}