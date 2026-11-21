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
import { cn } from "@/lib/utils"

const DEMO_USERS = [
  { username: "pharmacist.kheda", password: "demo1234", label: "PHC Kheda Pharmacist (Anita Deshmukh)" },
  { username: "pharmacist.malhar", password: "demo1234", label: "PHC Malhar Pharmacist (Ravi Wankhede)" },
  { username: "officer.nagpur", password: "demo1234", label: "Nagpur District Officer (Sneha Kulkarni)" },
  { username: "officer.state", password: "demo1234", label: "State Officer (Arun Joshi)" },
  { username: "policymaker.national", password: "demo1234", label: "National Policymaker (Meera Iyer)" },
  { username: "asha.nagpur", password: "demo1234", label: "ASHA Worker (Kavita Meshram)" },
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
      router.push(redirect)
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
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-primary">
            <Package className="h-7 w-7 text-primary-foreground" />
          </div>
          <CardTitle className="text-xl">Aushadhi Setu</CardTitle>
          <CardDescription>
            Predictive intelligence & redistribution for India's public health drug supply chain
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="flex items-center gap-2 p-3 rounded-md bg-destructive/10 text-destructive text-sm">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="username">Username</Label>
              <Input
                id="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter username"
                disabled={loading}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                disabled={loading}
                required
              />
            </div>

            <Button type="submit" className="w-full" disabled={loading} size="lg">
              {loading ? "Signing in..." : "Sign in"}
            </Button>
          </form>

          <div className="mt-6 border-t border-border pt-6">
            <p className="text-xs text-muted-foreground text-center mb-4">Demo Accounts (password: demo1234)</p>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {DEMO_USERS.map((user) => (
                <Button
                  key={user.username}
                  variant="outline"
                  className={cn(
                    "w-full justify-start gap-3 text-sm",
                    selectedDemo?.username === user.username && "bg-primary/10 border-primary"
                  )}
                  onClick={() => handleDemoLogin(user)}
                  disabled={loading}
                >
                  {user.label}
                </Button>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardContent className="flex items-center justify-center h-64 text-muted-foreground">
            Loading…
          </CardContent>
        </Card>
      </div>
    }>
      <LoginForm />
    </Suspense>
  )
}