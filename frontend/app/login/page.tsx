"use client"

import * as React from "react"
import { Suspense } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Package, AlertCircle } from "lucide-react"
import { Badge } from "@/components/ui/badge"

const DEMO_USERS = [
  { username: "pharmacist.kheda", password: "demo1234", role: "Pharmacist", label: "Anita Deshmukh · PHC Kheda" },
  { username: "pharmacist.malhar", password: "demo1234", role: "Pharmacist", label: "Ravi Wankhede · PHC Malhar" },
  { username: "officer.nagpur", password: "demo1234", role: "District Officer", label: "Sneha Kulkarni · Nagpur" },
  { username: "officer.state", password: "demo1234", role: "State Officer", label: "Arun Joshi · Maharashtra" },
  { username: "policymaker.national", password: "demo1234", role: "National Policymaker", label: "Meera Iyer · National" },
  { username: "asha.nagpur", password: "demo1234", role: "ASHA Worker", label: "Kavita Meshram · PHC Kheda" },
]

function LoginForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const redirect = searchParams.get("redirect") || "/dashboard"
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)
  const [selectedDemo, setSelectedDemo] = useState<typeof DEMO_USERS[0] | null>(null)

  // Single login path: credentials are passed explicitly so the form and the
  // demo buttons always POST the values the user actually picked. (Previously
  // we set state and re-invoked handleSubmit, which read the *stale* closure
  // values — every demo button logged in as empty credentials.)
  const submitCredentials = async (uname: string, pass: string) => {
    setError("")
    setLoading(true)

    try {
      const res = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: uname, password: pass }),
      })

      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.detail || "Login failed")
      }

      const data = await res.json()
      // Store token in localStorage for API calls
      localStorage.setItem("access_token", data.access_token)
      localStorage.setItem("user", JSON.stringify(data.user))
      const roleRedirect =
        data.user?.role_slug === "asha"
          ? "/voice"
          : redirect && redirect !== "/dashboard"
            ? redirect
            : "/dashboard"
      router.push(roleRedirect)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed")
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    return submitCredentials(username, password)
  }

  const handleDemoLogin = (user: typeof DEMO_USERS[0]) => {
    setUsername(user.username)
    setPassword(user.password)
    setSelectedDemo(user)
    return submitCredentials(user.username, user.password)
  }

  return (
    <main className="flex min-h-svh items-center justify-center bg-surface-1 px-4 py-8 sm:px-6">
      <Card className="w-full max-w-[420px] rounded-[8px] border border-hairline bg-canvas">
        <CardHeader className="text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-[8px] bg-primary">
            <Package className="h-7 w-7 text-primary-foreground" />
          </div>
          <CardTitle className="text-[28px] font-normal leading-[1.25]">Aushad Saathi</CardTitle>
          <CardDescription className="mt-2 text-[14px] leading-[1.5] text-ink-muted">
            Predictive intelligence and redistribution for India&apos;s public health drug supply chain
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div role="alert" aria-live="assertive" className="flex items-start gap-2 border-l-2 border-error bg-surface-1 p-3 text-[14px] text-ink">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="username">Username</Label>
              <Input
                id="username"
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value)
                  if (error) setError("")
                }}
                placeholder="Enter username"
                disabled={loading}
                aria-invalid={Boolean(error)}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value)
                  if (error) setError("")
                }}
                placeholder="Enter password"
                disabled={loading}
                aria-invalid={Boolean(error)}
                required
              />
            </div>

            <Button type="submit" className="w-full" disabled={loading} size="lg" aria-busy={loading}>
              {loading ? "Signing in..." : "Sign in"}
            </Button>
          </form>

          <div className="mt-6 border-t border-hairline pt-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="text-[12px] font-semibold text-ink">Demo accounts</p>
              <Badge variant="secondary">Password: demo1234</Badge>
            </div>
            <div className="divide-y divide-hairline border-y border-hairline">
              {DEMO_USERS.map((user) => (
                <Button
                  key={user.username}
                  type="button"
                  variant="ghost"
                  className={`h-auto min-h-11 w-full justify-between rounded-none px-2 py-2 text-left ${
                    selectedDemo?.username === user.username ? "bg-primary/10 text-primary" : "text-ink"
                  }`}
                  onClick={() => handleDemoLogin(user)}
                  disabled={loading}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[14px] font-semibold">{user.role}</span>
                    <span className="block truncate text-[12px] text-ink-muted">{user.label}</span>
                  </span>
                  {selectedDemo?.username === user.username && <span className="text-[12px] text-primary">Signing in</span>}
                </Button>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>
    </main>
  )
}

export default function LoginPage() {
  return (
    <Suspense fallback={
      <main className="flex min-h-svh items-center justify-center bg-surface-1 px-4 py-8">
        <Card className="w-full max-w-[420px] rounded-[8px] border-hairline">
          <CardContent className="flex h-64 items-center justify-center text-ink-muted">
            Loading…
          </CardContent>
        </Card>
      </main>
    }>
      <LoginForm />
    </Suspense>
  )
}