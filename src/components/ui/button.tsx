import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full text-sm font-semibold ring-offset-background transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default: "bg-brand-gradient text-primary-foreground shadow-[0_1px_2px_rgba(40,30,80,0.12),inset_0_1px_0_rgba(255,255,255,0.18)] hover:brightness-[1.06] hover:shadow-[0_4px_14px_-4px_rgba(127,100,193,0.6)]",
        destructive: "bg-destructive text-destructive-foreground shadow-[0_1px_2px_rgba(24,23,31,0.08)] hover:bg-destructive/90",
        outline: "border border-input bg-card text-foreground shadow-[0_1px_2px_rgba(24,23,31,0.04)] hover:bg-muted",
        secondary: "bg-primary-soft text-primary-strong hover:bg-[#e7e0f6]",
        ghost: "hover:bg-muted hover:text-foreground",
        link: "text-primary-strong underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-4.5",
        sm: "h-8 rounded-full px-3.5 text-[13px]",
        lg: "h-11 rounded-full px-6",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button"
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }
