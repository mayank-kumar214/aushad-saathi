"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useTheme } from "next-themes"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
  LayoutDashboard, Package, AlertTriangle, Truck, Brain, Mic, Users,
  Map, Settings, Bell, LogOut, Menu,
  Activity, Database, Network, Shield
} from "lucide-react"
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select"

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
  const router = useRouter()
  const { resolvedTheme, setTheme } = useTheme()
  const [sidebarOpen, setSidebarOpen] = React.useState(false)
  const [scope, setScope] = React.useState("national")
  // Read the stored user client-side only (localStorage is unavailable during SSR/prerender)
  const [currentUser, setCurrentUser] = React.useState<any>({})
  React.useEffect(() => {
    try {
      const raw = localStorage.getItem("user")
      if (raw) {
        const user = JSON.parse(raw)
        setCurrentUser(user)
        if (user?.access_scope === "phc") setScope(user.facility_name || "Facility")
        else if (user?.access_scope === "district") setScope(user.district_name || "District")
        else if (user?.access_scope === "state") setScope(user.state_code || "State")
        else setScope("National")
      }
    } catch {
      /* ignore malformed stored user */
    }
  }, [])

  const filteredNav = NAV_ITEMS.filter(item =>
    item.roles.includes("*") || (currentUser?.role_slug && item.roles.includes(currentUser.role_slug))
  )

  return (
    <div className="min-h-screen bg-background">
      {/* Mobile sidebar overlay */}
      <div
        className={cn(
          "fixed inset-0 z-40 bg-ink/50 lg:hidden transition-opacity",
          sidebarOpen ? "opacity-100" : "opacity-0 pointer-events-none"
        )}
        onClick={() => setSidebarOpen(false)}
        aria-hidden="true"
      />

      {/* Sidebar */}
      <aside
        className={cn(
          "fixed top-0 left-0 z-50 h-screen w-[248px] border-r border-hairline bg-canvas text-ink transition-transform lg:translate-x-0",
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        )}
        aria-label="Main navigation"
      >
        <div className="flex h-full flex-col">
          {/* Logo */}
          <div className="flex h-12 items-center gap-2 border-b border-hairline px-4">
            <div className="flex h-8 w-8 items-center justify-center rounded-none bg-primary">
              <Package className="h-5 w-5 text-primary-foreground" />
            </div>
            <span className="text-sm font-semibold text-foreground">Aushad Saathi</span>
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
                    "flex min-h-12 items-center gap-3 border-l-2 border-transparent px-4 py-3 text-[14px] font-normal transition-colors",
                    isActive
                      ? "border-primary bg-primary/10 text-primary"
                      : "text-ink-muted hover:bg-surface-1 hover:text-ink"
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
          <div className="border-t border-hairline p-3">
            <div className="flex items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary">
                <Shield className="h-4 w-4 text-primary-foreground" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="truncate text-sm font-semibold">{currentUser?.full_name || "User"}</p>
                <p className="text-xs text-ink-muted capitalize">{currentUser?.role_slug?.replace("_", " ") || "role"}</p>
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* Main content area */}
      <div className="lg:pl-[248px]">
        {/* Top bar */}
        <header className="sticky top-0 z-30 h-12 border-b border-hairline bg-canvas">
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
                {currentUser?.access_scope === "national" && <SelectItem value="National">National</SelectItem>}
                {currentUser?.access_scope === "state" && <SelectItem value={currentUser.state_code || "State"}>{currentUser.state_code || "State"}</SelectItem>}
                {currentUser?.access_scope === "district" && <SelectItem value={currentUser.district_name || "District"}>{currentUser.district_name || "District"}</SelectItem>}
                {(currentUser?.access_scope === "phc" || currentUser?.access_scope === "asha") && (
                  <SelectItem value={currentUser.facility_name || "Facility"}>{currentUser.facility_name || "Facility"}</SelectItem>
                )}
              </SelectContent>
              </Select>
            </div>

            {/* Search */}
            <div className="relative flex-1 max-w-md hidden md:block">
              <input
                type="search"
                placeholder="Search facilities, medicines, alerts..."
                className="h-12 w-full rounded-none border-0 border-b border-hairline-strong bg-surface-1 pl-10 pr-4 text-[16px] placeholder:text-ink-subtle focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2"
              />
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted" />
            </div>

            {/* Right side actions */}
            <div className="flex items-center gap-2">
              {/* System status */}
              <div className="flex items-center gap-1.5 rounded-[2px] bg-surface-1 px-2.5 py-1 text-xs text-ink">
                <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                <span>System OK</span>
              </div>

              {/* Notifications */}
              <Button asChild variant="ghost" size="icon" className="relative">
                <Link href="/notifications" aria-label="Notifications">
                  <Bell className="h-5 w-5" />
                  <span className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-destructive" />
                </Link>
              </Button>

              {/* Theme toggle */}
              <Button
                variant="ghost"
                size="icon"
                id="theme-toggle"
                onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
                aria-label="Toggle theme"
              >
                <Sun className="h-5 w-5 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
                <Moon className="absolute h-5 w-5 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
              </Button>

              {/* User menu */}
              <div className="flex items-center gap-2 pl-2 border-l border-hairline">
                <div className="hidden sm:block text-right">
                  <p className="max-w-[120px] truncate text-xs font-semibold">{currentUser?.full_name || "User"}</p>
                  <p className="text-[11px] text-ink-muted capitalize">{currentUser?.role_slug?.replace("_", " ") || "role"}</p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => {
                    localStorage.removeItem("access_token")
                    localStorage.removeItem("user")
                    router.replace("/login")
                  }}
                  aria-label="Log out"
                >
                  <LogOut className="h-5 w-5" />
                </Button>
              </div>
            </div>
          </div>
        </header>

        {/* Main content */}
        <main className="min-h-[calc(100vh-48px)] bg-canvas px-4 py-8 md:px-6 md:py-12" role="main">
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