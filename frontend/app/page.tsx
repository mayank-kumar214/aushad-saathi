import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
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
    <main className="min-h-svh overflow-x-hidden bg-canvas">
      <section className="border-b border-hairline bg-canvas">
        <div className="mx-auto flex max-w-[1440px] flex-col items-center gap-6 px-4 py-16 text-center sm:px-6 sm:py-20">
          <div className="flex h-12 w-12 items-center justify-center rounded-[8px] bg-primary">
            <Package className="h-7 w-7 text-primary-foreground" />
          </div>
          <div className="w-full max-w-[980px]">
            <div className="mb-4 flex justify-center gap-2">
              <Badge variant="info">Demo</Badge>
              <Badge variant="secondary">Simulated data</Badge>
            </div>
            <h1 className="carbon-display-md">Aushad Saathi</h1>
            <p className="mx-auto mt-4 max-w-[780px] text-[18px] leading-[1.5] text-ink sm:text-[20px]">
              Predictive intelligence and redistribution for India&apos;s public health drug supply chain.
            </p>
            <p className="mx-auto mt-4 max-w-[780px] text-[16px] leading-[1.5] text-ink-muted">
              A proof-of-concept command centre built on the real e-aushadhi
              deployment pattern — a national dashboard, state and district
              command centres, and a voice-first reporting loop for frontline
              facilities.
            </p>
          </div>
          <div className="flex w-full flex-col items-stretch justify-center gap-2 sm:w-auto sm:flex-row sm:items-center">
            <Button asChild size="lg">
              <Link href="/login">
                Sign in <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button asChild variant="link">
              <Link href="/api/v1/system/health">Check system health</Link>
            </Button>
          </div>
        </div>
      </section>

      <section className="bg-surface-1 px-4 py-12 sm:px-6 sm:py-16">
        <h2 className="text-center text-[14px] font-semibold tracking-[0.1em] text-ink-muted">
          What the platform does
        </h2>
        <div className="mx-auto mt-8 grid max-w-[1440px] gap-4 md:grid-cols-2">
          {PILLARS.map((p) => (
            <Card key={p.title} className="bg-canvas">
              <CardHeader>
                <CardTitle className="text-[28px] font-normal leading-[1.25]">{p.title}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-[16px] leading-[1.5] text-ink-muted">{p.body}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <footer className="border-t border-hairline bg-canvas px-4 py-8 text-center text-[12px] text-ink-muted sm:px-6">
        Hackathon build — live Supabase Postgres, Upstash Redis, GitHub Actions cron for daily forecasting.
      </footer>
    </main>
  )
}