"use client"

import * as React from "react"
import { cn } from "@/lib/utils"

export function EmptyState({
  title,
  description,
  action,
  className,
}: {
  title: string
  description?: string
  action?: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn("rounded-xl border border-dashed border-hairline-strong bg-surface-1/60 px-6 py-10 text-center", className)}>
      <p className="font-display text-[15px] font-semibold text-ink">{title}</p>
      {description && <p className="mx-auto mt-1.5 max-w-md text-[13px] leading-relaxed text-ink-muted">{description}</p>}
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  )
}
