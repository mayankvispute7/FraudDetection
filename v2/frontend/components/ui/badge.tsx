import * as React from "react"
import { cn } from "@/lib/utils"
import { cva, type VariantProps } from "class-variance-authority"

const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors",
  {
    variants: {
      variant: {
        default: "border-slate-600 bg-slate-800 text-slate-300",
        critical: "border-red-500/30 bg-red-900/20 text-red-400",
        high: "border-orange-500/30 bg-orange-900/20 text-orange-400",
        medium: "border-amber-500/30 bg-amber-900/20 text-amber-400",
        low: "border-emerald-500/30 bg-emerald-900/20 text-emerald-400",
        secondary: "border-slate-600 bg-slate-800 text-slate-400",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

const Badge = React.forwardRef<HTMLSpanElement, BadgeProps>(({ className, variant, ...props }, ref) => (
  <span ref={ref} className={cn(badgeVariants({ variant }), className)} {...props} />
))
Badge.displayName = "Badge"

export { badgeVariants, Badge }
