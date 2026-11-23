"use client"

import * as React from "react"
import { cn } from "@/lib/utils"

export type SourceType =
  | "OFFICIAL"
  | "REFERENCE"
  | "REFERENCE_SEED"
  | "DERIVED"
  | "OPERATIONAL"
  | "SIMULATED"

export function normalizeSource(source: SourceType | string): "Official" | "Reference" | "Derived" | "Operational" | "Simulated" {
  const value = String(source).toUpperCase()
  if (value === "OFFICIAL") return "Official"
  if (value === "REFERENCE" || value === "REFERENCE_SEED") return "Reference"
  if (value === "DERIVED") return "Derived"
  if (value === "OPERATIONAL") return "Operational"
  return "Simulated"
}

export function SourceBadge({
  source,
  className,
}: {
  source: SourceType | string
  className?: string
}) {
  const label = normalizeSource(source)
  return (
    <span
      className={cn(
        "inline-flex min-h-6 items-center rounded-full border border-hairline bg-surface-1 px-2.5 py-1 text-[12px] text-ink-muted",
        className
      )}
    >
      {label}
    </span>
  )
}
