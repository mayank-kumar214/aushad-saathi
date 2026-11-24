"use client"

import * as React from "react"
import { cn } from "@/lib/utils"

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: "default" | "secondary" | "destructive" | "outline" | "success" | "warning" | "info"
}

const Badge = React.forwardRef<HTMLDivElement, BadgeProps>(
  ({ className, variant = "default", ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={cn(
          "inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium tracking-[0.02em] whitespace-nowrap",
          {
            "bg-primary/12 text-primary": variant === "default" || variant === "info",
            "bg-surface-1 text-ink-muted": variant === "secondary",
            "bg-error/12 text-error": variant === "destructive",
            "border border-hairline bg-canvas text-ink-muted": variant === "outline",
            "bg-success/12 text-success": variant === "success",
            "bg-warning/14 text-warning": variant === "warning",
          },
          className
        )}
        {...props}
      />
    )
  }
)
Badge.displayName = "Badge"

export { Badge }