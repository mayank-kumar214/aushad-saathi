"use client"

import * as React from "react"
import {
  ChartContainer,
  ChartTooltipContent,
  ChartLegend,
} from "@/components/ui/chart"
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Cell, Tooltip } from "recharts"
import { cn } from "@/lib/utils"
import { StatusBadge } from "@/components/ui/status-badge"

interface StockHeatData {
  facility: string
  stockLevel: number
  color: string
}

interface StockHeatChartProps {
  data: StockHeatData[]
  className?: string
}

export function StockHeatChart({ data, className }: StockHeatChartProps) {
  return (
    <div className={cn("w-full h-[300px]", className)}>
      <ChartContainer config={{ stockLevel: { label: "Stock Level" } }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis type="number" tick={{ fontSize: 11 }} />
            <YAxis dataKey="facility" type="category" width={120} tick={{ fontSize: 11 }} />
            <Tooltip
              content={({ active, payload }: { active?: boolean; payload?: any[] }) => {
                if (active && payload && payload.length) {
                  return (
                    <ChartTooltipContent>
                      <p className="font-semibold">{payload[0].payload.facility}</p>
                      <p>Stock: <span className="font-mono">{payload[0].payload.stockLevel}%</span></p>
                    </ChartTooltipContent>
                  )
                }
                return null
              }}
            />
            <ChartLegend />
            <Bar
              dataKey="stockLevel"
              radius={[0, 4, 4, 0]}
              maxBarSize={28}
            >
              {data.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </ChartContainer>
    </div>
  )
}

export function StockHeatTable({ data }: { data: Array<{facility: string; facility_type: string; district: string; balance: number; status: string}> }) {
  return (
    <div className="overflow-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-hairline">
            <th className="text-left p-3 font-semibold text-ink-muted">Facility</th>
            <th className="text-left p-3 font-semibold text-ink-muted">Type</th>
            <th className="text-left p-3 font-semibold text-ink-muted">District</th>
            <th className="text-right p-3 font-semibold text-ink-muted">Balance</th>
            <th className="text-left p-3 font-semibold text-ink-muted">Status</th>
          </tr>
        </thead>
        <tbody>
          {data.map((row, i) => (
            <tr key={row.facility} className={i % 2 === 0 ? "bg-surface-1" : ""}>
              <td className="p-3 font-semibold">{row.facility}</td>
              <td className="p-3 text-ink-muted">{row.facility_type}</td>
              <td className="p-3 text-ink-muted">{row.district}</td>
              <td className="p-3 text-right font-mono tabular-nums">{row.balance.toLocaleString()}</td>
              <td className="p-3">
                <StatusBadge status={row.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}