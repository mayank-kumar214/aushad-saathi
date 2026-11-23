"use client"

import * as React from "react"
import { useTheme } from "next-themes"
import { AppShell } from "@/components/layout/app-shell"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { SourceBadge } from "@/components/ui/source-badge"
import { StatusBadge } from "@/components/ui/status-badge"
import { EmptyState } from "@/components/ui/empty-state"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs"

export default function DesignSystemPage() {
  const { resolvedTheme, setTheme } = useTheme()
  const [error, setError] = React.useState(false)
  const [mounted, setMounted] = React.useState(false)
  React.useEffect(() => setMounted(true), [])

  return (
    <AppShell>
      <div className="w-full max-w-[1584px] space-y-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[14px] text-ink-muted">Aushad Saathi</p>
            <h1 className="carbon-display-md">Design system</h1>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
          >
            {mounted ? `Switch to ${resolvedTheme === "dark" ? "light" : "dark"}` : "Toggle theme"}
          </Button>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="carbon-card-title">Buttons</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            <Button type="button">Primary</Button>
            <Button type="button" variant="secondary">Secondary</Button>
            <Button type="button" variant="outline">Tertiary</Button>
            <Button type="button" variant="ghost">Ghost</Button>
            <Button type="button" variant="destructive">Danger</Button>
            <Button type="button" disabled>Disabled</Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="carbon-card-title">Inputs</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-6 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="default-input">Default</Label>
              <Input id="default-input" placeholder="Enter a value" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="focused-input">Focused</Label>
              <Input id="focused-input" autoFocus placeholder="Focused input" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="error-input">Error</Label>
              <Input
                id="error-input"
                aria-invalid={error}
                className={error ? "border-b-2 border-error" : ""}
                defaultValue="Invalid value"
              />
              <button
                type="button"
                className="min-h-11 text-[14px] text-error underline"
                onClick={() => setError((value) => !value)}
              >
                Toggle error state
              </button>
            </div>
            <div className="space-y-2">
              <Label htmlFor="disabled-input">Disabled</Label>
              <Input id="disabled-input" disabled value="Unavailable" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="carbon-card-title">Badges and sources</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            <Badge variant="default">Default</Badge>
            <Badge variant="secondary">Secondary</Badge>
            <Badge variant="success">Healthy</Badge>
            <Badge variant="warning">Low stock</Badge>
            <Badge variant="destructive">Stock out</Badge>
            <SourceBadge source="OFFICIAL" />
            <SourceBadge source="REFERENCE_SEED" />
            <SourceBadge source="DERIVED" />
            <SourceBadge source="OPERATIONAL" />
            <SourceBadge source="SIMULATED" />
            <StatusBadge status="HEALTHY" />
            <StatusBadge status="LOW" />
            <StatusBadge status="EXPIRING" />
            <StatusBadge status="OUT" />
            <StatusBadge status="UNKNOWN" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="carbon-card-title">Tabs</CardTitle>
          </CardHeader>
          <CardContent>
            <Tabs defaultValue="one">
              <TabsList>
                <TabsTrigger value="one">Overview</TabsTrigger>
                <TabsTrigger value="two">Details</TabsTrigger>
                <TabsTrigger value="three" disabled>Disabled</TabsTrigger>
              </TabsList>
              <TabsContent value="one" className="pt-4">Overview content</TabsContent>
              <TabsContent value="two" className="pt-4">Details content</TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="carbon-card-title">Table</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Medicine</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Source</TableHead>
                  <TableHead className="text-right">Balance</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow>
                  <TableCell>Paracetamol 500 mg</TableCell>
                  <TableCell><StatusBadge status="HEALTHY" /></TableCell>
                  <TableCell><SourceBadge source="OPERATIONAL" /></TableCell>
                  <TableCell className="text-right tabular-nums">420</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell>ORS Low Osmolarity</TableCell>
                  <TableCell><StatusBadge status="OUT" /></TableCell>
                  <TableCell><SourceBadge source="DERIVED" /></TableCell>
                  <TableCell className="text-right tabular-nums">0</TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <div className="carbon-grid">
          <Card>
            <CardHeader><CardTitle>Loading</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <Skeleton className="h-5 w-3/4" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-1/2" />
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Empty</CardTitle></CardHeader>
            <CardContent>
              <EmptyState
                title="No results"
                description="Adjust filters to view records."
                action={<Button type="button" variant="outline">Clear filters</Button>}
              />
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Surface 1</CardTitle></CardHeader>
            <CardContent><div className="carbon-card-elevated p-6">Elevated surface</div></CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Typography</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <p className="carbon-display-md">Display 42</p>
              <p className="carbon-headline">Headline 32</p>
              <p className="carbon-body">Body 16</p>
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShell>
  )
}
