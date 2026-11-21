import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Package, ArrowRight } from "lucide-react"

const PILLARS = [
  {
    title: "Demand Forecasting",
    body: "StatsForecast ensemble (AutoETS / AutoARIMA / SeasonalNaive) projects district-level demand with confidence intervals, rolling daily.",
  },
  {
    title: "Stock-out Early Warning",
    body: "Days-of-cover and projected stockout dates turn raw balances into actionable alerts, so shortages surface before they bite.",
  },
  {
    title: "Smart Redistribution",
    body: "OR-Tools MIP optimizes inter-facility transfers across a district — by deficit, distance, and fairness — from proposed to delivered.",
  },
  {
    title: "Voice-first Reporting",
    body: "PHC staff log stock by speaking. Speech-to-text plus Gemini extraction reads natural Hindi/English reports into ledger movements.",
  },
]

export default function Page() {
  return (
    <div className="min-h-svh">
      {/* Hero */}
      <section className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-5xl flex-col gap-6 px-6 py-16 md:py-24">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary">
            <Package className="h-7 w-7 text-primary-foreground" />
          </div>
          <div className="max-w-2xl">
            <h1 className="text-3xl font-semibold tracking-tight">
              Aushadhi Setu
            </h1>
            <p className="mt-2 text-lg text-muted-foreground">
              Predictive intelligence &amp; redistribution for India&apos;s public
              health drug supply chain.
            </p>
            <p className="mt-4 text-sm text-muted-foreground">
              A proof-of-concept command centre built on the real e-aushadhi
              deployment pattern — a national dashboard, state and district
              command centres, and a voice-first reporting loop for frontline
              facilities. Demo accounts are pre-seeded for every role.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button asChild size="lg">
              <Link href="/login">
                Sign in to the command centre <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <Link href="/api/v1/system/health">Check system health</Link>
            </Button>
          </div>
        </div>
      </section>

      {/* Pillars */}
      <section className="mx-auto max-w-5xl px-6 py-12">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          What the platform does
        </h2>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {PILLARS.map((p) => (
            <div key={p.title} className="rounded-lg border border-border bg-card p-5">
              <h3 className="text-sm font-semibold">{p.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{p.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Footer strip */}
      <footer className="border-t border-border py-6 text-center text-xs text-muted-foreground">
        Hackathon build — live Supabase Postgres, Upstash Redis, GitHub Actions cron for daily forecasting.
      </footer>
    </div>
  )
}