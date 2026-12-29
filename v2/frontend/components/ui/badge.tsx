import * as React from "react"
import { cn } from "@/lib/utils"
import { cva, type VariantProps } from "class-variance-authority"

const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors",
  {
    variants: {
      variant: {
        default: "border-slate-300 bg-slate-100 text-slate-700",
        critical: "border-red-500/30 bg-red-50 text-red-700",
        high: "border-orange-500/30 bg-orange-50 text-orange-800",
        medium: "border-amber-500/30 bg-amber-50 text-amber-800",
        low: "border-emerald-500/30 bg-emerald-50 text-emerald-800",
        secondary: "border-slate-300 bg-slate-100 text-slate-600",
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
