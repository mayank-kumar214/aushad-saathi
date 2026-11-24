"use client"

import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cn } from "@/lib/utils"

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "default" | "destructive" | "outline" | "secondary" | "ghost" | "link"
  size?: "default" | "sm" | "lg" | "icon"
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "default", size = "default", asChild = false, type, ...props }, ref) => {
    const Comp = asChild ? Slot : "button"
    return (
      <Comp
        className={cn(
          "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-[14px] font-medium transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:pointer-events-none disabled:opacity-45 cursor-pointer",
          {
            "bg-primary text-primary-foreground hover:bg-primary-hover active:bg-primary-pressed": variant === "default",
            "bg-error text-white hover:opacity-90": variant === "destructive",
            "border border-hairline-strong bg-canvas text-ink hover:bg-surface-1": variant === "outline",
            "bg-surface-1 text-ink hover:bg-surface-2": variant === "secondary",
            "text-ink-muted hover:bg-surface-1 hover:text-ink": variant === "ghost",
            "h-auto rounded-none px-0 py-1 text-primary underline-offset-4 hover:underline": variant === "link",
          },
          size === "default" && variant !== "link" && "h-10 px-4",
          size === "sm" && variant !== "link" && "h-9 px-3 text-[13px]",
          size === "lg" && variant !== "link" && "h-11 px-6 text-[14px]",
          size === "icon" && "h-10 w-10 p-0",
          className
        )}
        ref={ref}
        {...(!asChild ? { type: type ?? "button" } : {})}
        {...props}
      />
    )
  }
)
Button.displayName = "Button"

export { Button }