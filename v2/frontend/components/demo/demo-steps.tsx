import Link from "next/link"
import { ArrowRight, FlaskConical } from "lucide-react"
import { DEMO_ACCOUNT, DEMO_TRANSACTIONS_PATH, networkPath } from "@/lib/demo"

const steps = [
  { label: "Dataset", href: "/demo" },
  { label: "Transactions", href: DEMO_TRANSACTIONS_PATH },
  { label: "Network Intelligence", href: networkPath(DEMO_ACCOUNT, true) },
]

export function DemoSteps({ current }: { current: "Dataset" | "Transactions" | "Network Intelligence" }) {
  return (
    <nav aria-label="Demo steps" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-teal-100 bg-teal-50 px-4 py-3 text-sm">
      <span className="inline-flex items-center gap-2 font-semibold text-teal-950">
        <FlaskConical size={16} aria-hidden="true" /> Guided demo
      </span>
      {steps.map(step => (
        <span key={step.label} className="inline-flex items-center gap-3">
          <ArrowRight size={14} className="text-teal-600" aria-hidden="true" />
          <Link href={step.href} aria-current={current === step.label ? "step" : undefined}
            className={current === step.label ? "font-semibold text-teal-950" : "text-teal-800 underline-offset-4 hover:underline"}>
            {step.label}
          </Link>
        </span>
      ))}
    </nav>
  )
}
