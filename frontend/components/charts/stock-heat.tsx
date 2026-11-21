"use client"

import * as React from "react"
import {
  ChartContainer,
  ChartTooltipContent,
  ChartLegend,
} from "@/components/ui/chart"
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Cell, Tooltip } from "recharts"
import { cn } from "@/lib/utils"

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
                      <p className="font-medium">{payload[0].payload.facility}</p>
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
          <tr className="border-b border-border">
            <th className="text-left p-3 font-medium text-muted-foreground">Facility</th>
            <th className="text-left p-3 font-medium text-muted-foreground">Type</th>
            <th className="text-left p-3 font-medium text-muted-foreground">District</th>
            <th className="text-right p-3 font-medium text-muted-foreground">Balance</th>
            <th className="text-left p-3 font-medium text-muted-foreground">Status</th>
          </tr>
        </thead>
        <tbody>
          {data.map((row, i) => (
            <tr key={row.facility} className={i % 2 === 0 ? "bg-muted/30" : ""}>
              <td className="p-3 font-medium">{row.facility}</td>
              <td className="p-3 text-muted-foreground">{row.facility_type}</td>
              <td className="p-3 text-muted-foreground">{row.district}</td>
              <td className="p-3 text-right font-mono tabular-nums">{row.balance.toLocaleString()}</td>
              <td className="p-3">
                <span className={`status-pill status-${row.status.toLowerCase()}`}>
                  {row.status}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}