"use client"

import * as React from "react"
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  ResponsiveContainer,
  Cell,
  Tooltip,
} from "recharts"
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
    <div className={cn("h-[280px] w-full", className)}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 20, left: 0, bottom: 4 }}>
          <CartesianGrid stroke="var(--hairline)" strokeDasharray="3 3" horizontal={false} />
          <XAxis
            type="number"
            domain={[0, 100]}
            tick={{ fill: "var(--ink-subtle)", fontSize: 11 }}
            axisLine={{ stroke: "var(--hairline)" }}
            tickLine={false}
            unit="%"
          />
          <YAxis
            dataKey="facility"
            type="category"
            width={118}
            tick={{ fill: "var(--ink-muted)", fontSize: 12 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            cursor={{ fill: "var(--surface-1)" }}
            content={({ active, payload }: { active?: boolean; payload?: any[] }) => {
              if (active && payload && payload.length) {
                return (
                  <div className="rounded-xl border border-hairline bg-canvas px-3.5 py-2.5 text-[12px] shadow-md">
                    <p className="font-medium text-ink">{payload[0].payload.facility}</p>
                    <p className="mt-0.5 text-ink-muted">
                      Stock readiness:{" "}
                      <span className="font-mono font-medium text-ink tabular-nums">
                        {payload[0].payload.stockLevel}%
                      </span>
                    </p>
                  </div>
                )
              }
              return null
            }}
          />
          <Bar dataKey="stockLevel" radius={[0, 6, 6, 0]} maxBarSize={22}>
            {data.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={entry.color} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function StockHeatTable({
  data,
}: {
  data: Array<{
    facility: string
    facility_type: string
    district: string
    balance: number
    status: string
  }>
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[13px]">
        <thead>
          <tr className="border-b border-hairline">
            <th className="px-4 py-3 text-left text-[11px] font-medium uppercase tracking-[0.05em] text-ink-subtle">
              Facility
            </th>
            <th className="px-4 py-3 text-left text-[11px] font-medium uppercase tracking-[0.05em] text-ink-subtle">
              Type
            </th>
            <th className="px-4 py-3 text-left text-[11px] font-medium uppercase tracking-[0.05em] text-ink-subtle">
              District
            </th>
            <th className="px-4 py-3 text-right text-[11px] font-medium uppercase tracking-[0.05em] text-ink-subtle">
              Total Units
            </th>
            <th className="px-4 py-3 text-left text-[11px] font-medium uppercase tracking-[0.05em] text-ink-subtle">
              Status
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-hairline/70">
          {data.map((row) => (
            <tr key={row.facility} className="transition-colors hover:bg-surface-1/60">
              <td className="px-4 py-3 font-medium text-ink">{row.facility}</td>
              <td className="px-4 py-3 text-ink-muted">{row.facility_type}</td>
              <td className="px-4 py-3 text-ink-muted">{row.district}</td>
              <td className="px-4 py-3 text-right font-mono tabular-nums text-ink">
                {row.balance.toLocaleString()}
              </td>
              <td className="px-4 py-3">
                <StatusBadge status={row.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}