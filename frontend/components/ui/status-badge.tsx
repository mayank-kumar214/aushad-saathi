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
  const label =
    value === "OUT"
      ? "Stock out"
      : value === "LOW"
        ? "Low stock"
        : value === "EXPIRING"
          ? "Expiring"
          : value === "SIMULATED"
            ? "Simulated"
            : value === "UNKNOWN"
              ? "No data"
              : "Healthy"

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
        (value === "OUT" || value === "CRITICAL") && "bg-error/12 text-error",
        (value === "LOW" || value === "EXPIRING" || value === "WARNING") && "bg-warning/14 text-warning",
        (value === "HEALTHY" || value === "OK") && "bg-success/12 text-success",
        (value === "SIMULATED" || value === "UNKNOWN") && "bg-surface-1 text-ink-muted",
        className
      )}
    >
      {label}
    </span>
  )
}
