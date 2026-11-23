"use client"

import * as React from "react"
import { cn } from "@/lib/utils"

export type StockStatus = "HEALTHY" | "LOW" | "EXPIRING" | "OUT" | "SIMULATED" | "UNKNOWN"

export function StatusBadge({
  status,
  className,
}: {
  status: StockStatus | string
  className?: string
}) {
  const value = String(status).toUpperCase()
  const label = value === "OUT" ? "Stock out" : value === "LOW" ? "Low stock" : value === "EXPIRING" ? "Expiring" : value === "SIMULATED" ? "Simulated" : value === "UNKNOWN" ? "No data" : "Healthy"
  return (
    <span
      className={cn(
        "inline-flex min-h-6 items-center rounded-full px-2.5 py-1 text-[12px]",
        (value === "OUT" || value === "CRITICAL") && "bg-error/15 text-error",
        (value === "LOW" || value === "EXPIRING" || value === "WARNING") && "bg-warning/20 text-ink",
        (value === "HEALTHY" || value === "OK") && "bg-success/15 text-success",
        (value === "SIMULATED" || value === "UNKNOWN") && "bg-surface-2 text-ink-muted",
        className
      )}
    >
      {label}
    </span>
  )
}
