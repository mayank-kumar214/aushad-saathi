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
          "inline-flex min-h-12 items-center justify-center whitespace-nowrap rounded-none text-[14px] font-normal tracking-[0.16px] transition-colors focus-visible:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 disabled:pointer-events-none disabled:opacity-50",
          {
            "bg-primary px-4 py-3 text-primary-foreground hover:bg-primary-hover active:bg-primary-pressed": variant === "default",
            "bg-error px-4 py-3 text-white": variant === "destructive",
            "border border-primary bg-canvas px-4 py-3 text-primary": variant === "outline",
            "border border-transparent bg-ink px-4 py-3 text-inverse-ink": variant === "secondary",
            "px-4 py-3 text-primary hover:bg-surface-1": variant === "ghost",
            "h-auto min-h-11 rounded-none px-0 py-2 text-primary underline-offset-4 hover:underline": variant === "link",
            "h-12 w-12 p-0": size === "icon",
            "h-12 px-3": size === "sm",
            "min-h-12 px-6 py-3": size === "lg",
          },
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