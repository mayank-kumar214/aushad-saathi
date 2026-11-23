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
    <div className={cn("border border-hairline bg-canvas px-6 py-12 text-center", className)}>
      <p className="text-[16px] font-semibold text-ink">{title}</p>
      {description && <p className="mt-2 text-[14px] text-ink-muted">{description}</p>}
      {action && <div className="mt-6 flex justify-center">{action}</div>}
    </div>
  )
}
