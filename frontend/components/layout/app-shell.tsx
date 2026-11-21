"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
  LayoutDashboard, Package, AlertTriangle, Truck, Brain, Mic, Users,
  Map, Settings, Bell, ChevronLeft, LogOut, Menu, BarChart2,
  Activity, FileText, Database, Network, Shield
} from "lucide-react"
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog"

const NAV_ITEMS = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard, roles: ["*"] },
  { href: "/inventory", label: "Inventory", icon: Package, roles: ["*"] },
  { href: "/alerts", label: "Alerts", icon: AlertTriangle, roles: ["*"] },
  { href: "/transfers", label: "Transfers", icon: Truck, roles: ["district_officer", "state_officer", "national_policymaker"] },
  { href: "/forecasts", label: "Forecasts", icon: Brain, roles: ["district_officer", "state_officer", "national_policymaker"] },
  { href: "/anomalies", label: "Anomalies", icon: Activity, roles: ["district_officer", "state_officer", "national_policymaker"] },
  { href: "/voice", label: "Voice Reports", icon: Mic, roles: ["pharmacist", "asha"] },
  { href: "/operational", label: "Operational", icon: Users, roles: ["*"] },
  { href: "/map", label: "Facility Map", icon: Map, roles: ["state_officer", "national_policymaker"] },
  { href: "/federated", label: "Federated Learning", icon: Network, roles: ["state_officer", "national_policymaker"] },
  { href: "/model", label: "Model Hub", icon: Database, roles: ["national_policymaker"] },
  { href: "/settings", label: "Settings", icon: Settings, roles: ["*"] },
]

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const [sidebarOpen, setSidebarOpen] = React.useState(false)
  const [scope, setScope] = React.useState("national")
  // Read the stored user client-side only (localStorage is unavailable during SSR/prerender)
  const [currentUser, setCurrentUser] = React.useState<any>({})
  React.useEffect(() => {
    try {
      const raw = localStorage.getItem("user")
      if (raw) setCurrentUser(JSON.parse(raw))
    } catch {
      /* ignore malformed stored user */
    }
  }, [])

  // Theme initialization (replaces inline <script> which doesn't work in client components)
  React.useEffect(() => {
    try {
      const theme = localStorage.getItem('theme')
      const systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches
      if (theme === 'dark' || (!theme && systemDark)) {
        document.documentElement.classList.add('dark')
      }
    } catch {}
  }, [])

  const filteredNav = NAV_ITEMS.filter(item =>
    item.roles.includes("*") || (currentUser?.role_slug && item.roles.includes(currentUser.role_slug))
  )

  return (
    <div className="min-h-screen bg-background">
      {/* Mobile sidebar overlay */}
      <div
        className={cn(
          "fixed inset-0 z-40 bg-black/50 lg:hidden transition-opacity",
          sidebarOpen ? "opacity-100" : "opacity-0 pointer-events-none"
        )}
        onClick={() => setSidebarOpen(false)}
        aria-hidden="true"
      />

      {/* Sidebar */}
      <aside
        className={cn(
          "fixed top-0 left-0 z-50 h-screen w-[248px] bg-card border-r border-border transition-transform lg:translate-x-0",
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        )}
        aria-label="Main navigation"
      >
        <div className="flex h-full flex-col">
          {/* Logo */}
          <div className="flex h-16 items-center gap-2 border-b border-border px-4">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary">
              <Package className="h-5 w-5 text-primary-foreground" />
            </div>
            <span className="text-sm font-semibold text-foreground">Aushadhi Setu</span>
          </div>

          {/* Navigation */}
          <nav className="flex-1 space-y-1 p-3 overflow-y-auto" role="navigation" aria-label="Main">
            {filteredNav.map((item) => {
              const isActive = pathname === item.href
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                    isActive
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                  )}
                  onClick={() => setSidebarOpen(false)}
                >
                  <item.icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              )
            })}
          </nav>

          {/* User info */}
          <div className="border-t border-border p-3">
            <div className="flex items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary">
                <Shield className="h-4 w-4 text-primary-foreground" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{currentUser?.full_name || "User"}</p>
                <p className="text-xs text-muted-foreground capitalize">{currentUser?.role_slug?.replace("_", " ") || "role"}</p>
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* Main content area */}
      <div className="lg:pl-[248px]">
        {/* Top bar */}
        <header className="sticky top-0 z-30 h-[56px] bg-background/80 backdrop-blur-sm border-b border-border">
          <div className="flex h-full items-center gap-4 px-4">
            {/* Mobile menu button */}
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </Button>

            {/* Scope selector */}
            <div className="w-[200px] hidden sm:block">
              <Select value={scope} onValueChange={setScope}>
              <SelectTrigger>
                <SelectValue placeholder="Select scope" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="national">National</SelectItem>
                <SelectItem value="state">State</SelectItem>
                <SelectItem value="district">District</SelectItem>
                <SelectItem value="phc">PHC</SelectItem>
              </SelectContent>
              </Select>
            </div>

            {/* Search */}
            <div className="relative flex-1 max-w-md hidden md:block">
              <input
                type="search"
                placeholder="Search facilities, medicines, alerts..."
                className="w-full h-9 pl-10 pr-4 rounded-md border border-border bg-background text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              />
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            </div>

            {/* Right side actions */}
            <div className="flex items-center gap-2">
              {/* System status */}
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400 text-xs font-medium">
                <span className="h-1.5 w-1.5 rounded-full bg-green-500" />
                <span>System OK</span>
              </div>

              {/* Notifications */}
              <Link href="/notifications" aria-label="Notifications">
                <Button variant="ghost" size="icon" className="relative">
                  <Bell className="h-5 w-5" />
                  <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-destructive" />
                </Button>
              </Link>

              {/* Theme toggle */}
              <Button variant="ghost" size="icon" id="theme-toggle">
                <Sun className="h-5 w-5 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
                <Moon className="absolute h-5 w-5 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
              </Button>

              {/* User menu */}
              <div className="flex items-center gap-2 pl-2 border-l border-border">
                <div className="hidden sm:block text-right">
                  <p className="text-xs font-medium truncate max-w-[120px]">{currentUser?.full_name || "User"}</p>
                  <p className="text-[11px] text-muted-foreground capitalize">{currentUser?.role_slug?.replace("_", " ") || "role"}</p>
                </div>
                <Button variant="ghost" size="icon" onClick={() => { /* logout */ }}>
                  <LogOut className="h-5 w-5" />
                </Button>
              </div>
            </div>
          </div>
        </header>

        {/* Main content */}
        <main className="p-4 md:p-6" role="main">
          {children}
        </main>
      </div>

      {/* Theme initialization is handled via useEffect below */}
    </div>
  )
}

// Icons used in the shell
function Search({ className, ...props }: React.SVGProps<SVGSVGElement>) {
  return <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} {...props}><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
}
function Sun({ className, ...props }: React.SVGProps<SVGSVGElement>) {
  return <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} {...props}><circle cx="12" cy="12" r="5"/><path d="M12 1v2"/><path d="M12 21v2"/><path d="M4.22 4.22l1.42 1.42"/><path d="M18.36 18.36l1.42 1.42"/><path d="M1 12h2"/><path d="M21 12h2"/><path d="M4.22 19.78l1.42-1.42"/><path d="M18.36 5.64l1.42-1.42"/></svg>
}
function Moon({ className, ...props }: React.SVGProps<SVGSVGElement>) {
  return <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} {...props}><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>
}