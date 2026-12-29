import Link from "next/link"
import { ArrowRight, Download } from "lucide-react"
import { DemoSteps } from "@/components/demo/demo-steps"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, Tbody, Td, Th, Thead, Tr } from "@/components/ui/table"
import { DEMO_ACCOUNT, DEMO_TRANSACTIONS_PATH, demoAccounts, demoCsv, demoTransactions } from "@/lib/demo"

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" })

export default function DemoDataset() {
  return (
    <div className="space-y-6">
      <DemoSteps current="Dataset" />
      <header className="rounded-2xl border border-teal-100 bg-gradient-to-br from-white via-white to-teal-50 p-6 sm:p-9">
        <h1 className="text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">Explore a demo dataset</h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
          Follow two large deposits into <strong>{DEMO_ACCOUNT}</strong>, then trace where the money goes.
          The bundled dataset has {demoTransactions.length} synthetic transactions across {demoAccounts.length} accounts.
          You can explore it without a file upload or operator token.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link href={DEMO_TRANSACTIONS_PATH} className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800">
            Explore demo transactions <ArrowRight size={16} aria-hidden="true" />
          </Link>
          <a href={`data:text/csv;charset=utf-8,${encodeURIComponent(demoCsv)}`} download="sentinelx-demo-paysim.csv"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium hover:bg-slate-50">
            <Download size={16} aria-hidden="true" /> Download sample CSV
          </a>
        </div>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Dataset preview</CardTitle>
          <p className="text-sm text-slate-600">Step is a simulated time bucket. The CSV also includes starting balances, ending balances, and example fraud labels.</p>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <Thead><Tr>{["Step", "Origin", "Destination", "Type", "Amount"].map(label => <Th key={label} scope="col">{label}</Th>)}</Tr></Thead>
              <Tbody>
                {demoTransactions.slice(3, 8).map(tx => (
                  <Tr key={tx.id}>
                    <Td>{tx.step}</Td><Td className="font-mono">{tx.name_orig}</Td><Td className="font-mono">{tx.name_dest}</Td>
                    <Td>{tx.type.replace("_", " ")}</Td><Td className="tabular-nums">{money.format(tx.amount)}</Td>
                  </Tr>
                ))}
              </Tbody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
