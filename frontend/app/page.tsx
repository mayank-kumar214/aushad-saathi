import Link from "next/link"
import { ArrowRight, ArrowUpRight, Check } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ThemeToggle } from "@/components/theme-toggle"
import { ROLE_METADATA, type RoleSlug, getNavItemsForRole } from "@/lib/rbac"

const ROLE_ORDER: RoleSlug[] = [
  "asha",
  "pharmacist",
  "district_officer",
  "state_officer",
  "national_policymaker",
]

const PROOF_METRICS = [
  { value: "14 Days", label: "Rolling district demand horizon with P10–P90 intervals" },
  { value: "270+", label: "Primary health centres, CHCs, and district warehouses" },
  { value: "NLEM 2022", label: "Essential medicines tracked with cold-chain custody" },
  { value: "5 Roles", label: "Scoped workspaces from village ASHA to national policy" },
]

const MECHANISMS = [
  {
    number: "01",
    title: "Forecasting before stock runs dry",
    body: "StatsForecast ensembles project facility-level consumption across seasonal surges, turning raw daily dispensing logs into days-of-cover and projected stock-out dates.",
  },
  {
    number: "02",
    title: "Automated district redistribution",
    body: "Mixed-integer optimization matches surplus district warehouses with deficit clinics by urgency, travel distance, and equitable coverage, then tracks every transfer from approval to delivery.",
  },
  {
    number: "03",
    title: "Anomaly surveillance across networks",
    body: "Rolling z-score and consumption drift checks surface unusual demand spikes and reporting gaps across clinics so medical officers act before outbreaks strain supply.",
  },
]

export default function HomePage() {
  return (
    <div className="min-h-svh bg-canvas text-ink">
      {/* 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-hairline/80 bg-canvas/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-6 px-5 sm:px-8">
          <Link
            href="/"
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-none"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-[13px] font-semibold text-primary-foreground">
              AS
            </span>
            <span className="font-display text-[15px] font-semibold tracking-[-0.02em] text-ink">
              Aushad Saathi
            </span>
          </Link>

          <nav
            aria-label="Primary"
            className="hidden items-center gap-8 md:flex"
          >
            <a
              href="#platform"
              className="whitespace-nowrap text-[14px] text-ink-muted transition-colors hover:text-ink"
            >
              Platform
            </a>
            <a
              href="#capabilities"
              className="whitespace-nowrap text-[14px] text-ink-muted transition-colors hover:text-ink"
            >
              Capabilities
            </a>
            <a
              href="#roles"
              className="whitespace-nowrap text-[14px] text-ink-muted transition-colors hover:text-ink"
            >
              Role Views
            </a>
            <a
              href="#network"
              className="whitespace-nowrap text-[14px] text-ink-muted transition-colors hover:text-ink"
            >
              Network
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle />
            <Button asChild size="sm" className="rounded-full px-5 whitespace-nowrap shrink-0">
              <Link href="/login">
                Sign in
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <main>
        {/* Hero Section */}
        <section id="platform" className="px-5 pt-10 pb-16 sm:px-8 sm:pt-14 sm:pb-24">
          <div className="mx-auto max-w-[1280px]">
            <div className="mx-auto max-w-[820px] text-center">
              <p className="text-[12px] font-medium uppercase tracking-[0.12em] text-primary">
                Public Health Pharmaceutical Intelligence
              </p>
              <h1 className="mt-3 font-display text-[clamp(2.35rem,4.4vw,3.85rem)] font-semibold leading-[1.06] tracking-[-0.035em] text-ink">
                Every clinic stocked. Before shortages begin.
              </h1>
              <p className="mx-auto mt-4 max-w-[650px] text-[17px] leading-[1.58] text-ink-muted sm:text-[18px]">
                Aushad Saathi forecasts essential medicine demand across districts, coordinates
                inter-facility transfers, and gives every health worker a workspace tailored to
                their exact role.
              </p>

              <div className="mt-7 flex flex-wrap items-center justify-center gap-4">
                <Button asChild size="lg" className="rounded-full px-7">
                  <Link href="/login">
                    Open Workspace
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
                <a
                  href="#roles"
                  className="inline-flex h-11 items-center gap-1.5 px-4 text-[14px] font-medium text-ink transition-colors hover:text-primary"
                >
                  Explore role-based access
                  <ArrowUpRight className="h-4 w-4" />
                </a>
              </div>
            </div>

            {/* Dominant Architectural Studio Carrier */}
            <div className="mt-9 overflow-hidden rounded-3xl border border-hairline bg-surface-1 sm:mt-11">
              <div className="relative aspect-[16/9] max-h-[470px] w-full">
                <img
                  src="/images/hero-pharma-logistics.jpg"
                  alt="Pharmaceutical cold-chain glass vials arranged in brushed aluminum trays in bright studio daylight"
                  className="h-full w-full object-cover object-[50%_78%]"
                  referrerPolicy="no-referrer"
                />
              </div>
            </div>

            {/* Claim-Adjacent Quantitative Proof Strip */}
            <div className="mt-12 grid gap-8 border-y border-hairline py-10 sm:grid-cols-2 lg:grid-cols-4">
              {PROOF_METRICS.map((item) => (
                <div key={item.value} className="space-y-2">
                  <p className="font-display text-[32px] font-semibold tracking-[-0.03em] text-ink tabular-nums">
                    {item.value}
                  </p>
                  <p className="text-[14px] leading-relaxed text-ink-muted">{item.label}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Capabilities Editorial Section */}
        <section id="capabilities" className="bg-surface-1/75 px-5 py-20 sm:px-8 sm:py-28">
          <div className="mx-auto max-w-[1280px] space-y-24">
            {/* Showcase 1: Clinical Forecasting & Redistribution */}
            <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-16">
              <div className="space-y-8 lg:col-span-6">
                <div>
                  <p className="text-[12px] font-medium uppercase tracking-[0.12em] text-primary">
                    Predictive Operations
                  </p>
                  <h2 className="mt-3 font-display text-[clamp(1.85rem,3vw,2.75rem)] font-semibold leading-[1.12] tracking-[-0.03em] text-ink">
                    Clinical precision across the entire drug supply chain.
                  </h2>
                </div>

                <div className="divide-y divide-hairline border-t border-hairline">
                  {MECHANISMS.map((item) => (
                    <div key={item.number} className="grid grid-cols-[36px_1fr] gap-4 py-6">
                      <span className="font-mono text-[13px] font-medium text-primary tabular-nums pt-0.5">
                        {item.number}
                      </span>
                      <div>
                        <h3 className="font-display text-[17px] font-semibold text-ink">
                          {item.title}
                        </h3>
                        <p className="mt-1.5 text-[14px] leading-relaxed text-ink-muted">
                          {item.body}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="overflow-hidden rounded-3xl border border-hairline bg-canvas">
                  <div className="relative aspect-[4/3] w-full">
                    <img
                      src="/images/pharma-command-visual.jpg"
                      alt="Minimalist pharmaceutical glass ampoules and cold-chain modules on matte stone"
                      className="h-full w-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Showcase 2: Voice-First Frontline Reporting */}
            <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-16">
              <div className="order-2 lg:order-1 lg:col-span-6">
                <div className="overflow-hidden rounded-3xl border border-hairline bg-canvas">
                  <div className="relative aspect-[4/3] w-full">
                    <img
                      src="/images/frontline-voice-care.jpg"
                      alt="Sunlit modern primary health centre pharmacy dispensary counter"
                      className="h-full w-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                </div>
              </div>

              <div className="order-1 space-y-6 lg:order-2 lg:col-span-6">
                <p className="text-[12px] font-medium uppercase tracking-[0.12em] text-primary">
                  Frontline Reporting
                </p>
                <h2 className="font-display text-[clamp(1.85rem,3vw,2.75rem)] font-semibold leading-[1.12] tracking-[-0.03em] text-ink">
                  Designed for every desk, from rural clinics to state headquarters.
                </h2>
                <p className="text-[16px] leading-[1.65] text-ink-muted">
                  Community health workers and PHC pharmacists report medicine receipts or shortages
                  by speaking naturally in Hindi or English. Structured stock updates are extracted
                  immediately without forcing frontline staff through administrative modules they do
                  not need.
                </p>
                <ul className="space-y-3 pt-2 text-[14px] text-ink">
                  <li className="flex items-start gap-3">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <span>Bilingual Hindi and English voice-to-ledger extraction</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <span>Append-only movement ledger for full audit traceability</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <span>Strict role boundaries keep every screen focused and clutter-free</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* Role-Based Views Architecture Section */}
        <section id="roles" className="px-5 py-20 sm:px-8 sm:py-28">
          <div className="mx-auto max-w-[1280px]">
            <div className="max-w-[700px]">
              <p className="text-[12px] font-medium uppercase tracking-[0.12em] text-primary">
                Role-Based Architecture
              </p>
              <h2 className="mt-3 font-display text-[clamp(1.85rem,3vw,2.75rem)] font-semibold leading-[1.12] tracking-[-0.03em] text-ink">
                Every role sees only what belongs to their mandate.
              </h2>
              <p className="mt-4 text-[16px] leading-relaxed text-ink-muted">
                Unauthorized screens and actions are hidden automatically across navigation,
                dashboards, and direct routes. Sign in as any role below to inspect its tailored
                workspace.
              </p>
            </div>

            <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {ROLE_ORDER.map((slug, idx) => {
                const role = ROLE_METADATA[slug]
                const navItems = getNavItemsForRole(slug).filter((i) => i.href !== "/settings")
                return (
                  <Link
                    key={slug}
                    href={`/login?role=${slug}`}
                    className={`group flex flex-col justify-between rounded-2xl border border-hairline bg-canvas p-6 transition-all duration-150 hover:border-hairline-strong hover:bg-surface-1/60 ${
                      idx === 0 ? "md:col-span-2 lg:col-span-1" : ""
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-primary">
                          {role.scopeLabel}
                        </span>
                        <ArrowUpRight className="h-4 w-4 text-ink-subtle transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-ink" />
                      </div>
                      <h3 className="mt-3 font-display text-[20px] font-semibold tracking-[-0.02em] text-ink">
                        {role.label}
                      </h3>
                      <p className="mt-2 text-[14px] leading-relaxed text-ink-muted">
                        {role.summary}
                      </p>
                    </div>

                    <div className="mt-6 border-t border-hairline pt-4">
                      <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                        Visible modules
                      </p>
                      <p className="mt-1.5 text-[13px] leading-relaxed text-ink">
                        {navItems.map((item) => item.label).join(" · ")}
                      </p>
                    </div>
                  </Link>
                )
              })}

              {/* Conversion Card */}
              <div className="flex flex-col justify-between rounded-2xl bg-inverse-surface p-6 text-inverse-ink">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-inverse-ink/65">
                    Live Environment
                  </p>
                  <h3 className="mt-3 font-display text-[22px] font-semibold tracking-[-0.02em] text-inverse-ink">
                    Experience the Nagpur outbreak simulation.
                  </h3>
                  <p className="mt-2 text-[14px] leading-relaxed text-inverse-ink/75">
                    Switch seamlessly across all five role workspaces with live stock balances,
                    transfer approvals, and Hindi voice extraction.
                  </p>
                </div>
                <div className="mt-8">
                  <Link
                    href="/login"
                    className="inline-flex h-11 items-center gap-2 rounded-full bg-canvas px-5 text-[14px] font-medium text-ink transition-opacity hover:opacity-90"
                  >
                    Sign in to workspace
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Architectural Footer */}
      <footer id="network" className="border-t border-hairline bg-surface-1/60 px-5 py-12 sm:px-8">
        <div className="mx-auto flex max-w-[1280px] flex-col justify-between gap-6 sm:flex-row sm:items-center">
          <div>
            <p className="font-display text-[15px] font-semibold tracking-[-0.02em] text-ink">
              Aushad Saathi
            </p>
            <p className="mt-1 text-[13px] text-ink-muted">
              Essential Medicine Forecasting &amp; Supply Chain Redistribution Platform
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-[13px] text-ink-muted">
            <a href="#platform" className="transition-colors hover:text-ink">
              Platform
            </a>
            <a href="#capabilities" className="transition-colors hover:text-ink">
              Capabilities
            </a>
            <a href="#roles" className="transition-colors hover:text-ink">
              Role Views
            </a>
            <Link href="/login" className="font-medium text-ink transition-colors hover:text-primary">
              Sign in
            </Link>
          </div>
        </div>
      </footer>
    </div>
  )
}