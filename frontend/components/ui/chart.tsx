"use client"

import * as React from "react"
import { cn } from "@/lib/utils"

const ChartContainer = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement> & {
    config?: Record<string, { label?: string; icon?: React.ComponentType<React.SVGProps<SVGSVGElement>>; color?: string }>
  }
>(({ className, children, config, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("w-full h-full", className)}
    {...props}
  >
    {children}
    {config && (
      <div className="flex flex-wrap gap-4 mt-4" role="legend" aria-label="Chart legend">
        {Object.entries(config).map(([key, { label, icon: Icon, color }]) => (
          <div key={key} className="flex items-center gap-1.5 text-xs text-muted-foreground">
            {Icon && <Icon className="h-3 w-3" style={{ color }} />}
            {color && !Icon && (
              <span className="h-3 w-3 rounded" style={{ backgroundColor: color }} />
            )}
            {label || key}
          </div>
        ))}
      </div>
    )}
  </div>
))
ChartContainer.displayName = "ChartContainer"

const ChartTooltip = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement> & { content?: React.ReactNode }
>(({ className, children, content, ...props }, ref) => (
  <div ref={ref} className={cn("grid gap-1", className)} {...props}>
    {children}
    {content}
  </div>
))
ChartTooltip.displayName = "ChartTooltip"

const ChartTooltipContent = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn(
      "bg-popover p-3 text-xs rounded-md border shadow-lg",
      className
    )}
    {...props}
  />
))
ChartTooltipContent.displayName = "ChartTooltipContent"

const ChartLegend = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div ref={ref} className={cn("flex flex-wrap gap-4", className)} {...props} />
))
ChartLegend.displayName = "ChartLegend"

const ChartLegendContent = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div ref={ref} className={cn("flex items-center gap-1.5 text-xs text-muted-foreground", className)} {...props} />
))
ChartLegendContent.displayName = "ChartLegendContent"

export {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartLegend,
  ChartLegendContent,
}