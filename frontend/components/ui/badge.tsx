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
          "inline-flex min-h-6 items-center rounded-full px-2.5 py-1 text-[12px] font-normal",
          {
            "bg-primary text-primary-foreground": variant === "default",
            "bg-surface-2 text-ink": variant === "secondary",
            "bg-error text-white": variant === "destructive",
            "border border-hairline bg-canvas text-ink": variant === "outline",
          },
          variant === "success" &&
            "bg-success/15 text-success",
          variant === "warning" &&
            "bg-warning/20 text-ink",
          variant === "info" &&
            "bg-primary/10 text-primary",
          className
        )}
        {...props}
      />
    )
  }
)
Badge.displayName = "Badge"

export { Badge }