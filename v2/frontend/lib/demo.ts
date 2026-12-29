export const DEMO_ACCOUNT = "RELAY-01"
export const DEMO_TRANSACTIONS_PATH = "/transactions?demo=1"

export function networkPath(account: string, demo = false) {
  const params = new URLSearchParams({ account })
  if (demo) params.set("demo", "1")
  return `/network?${params}`
}

const transfers = [
  { step: 1, from: "CUSTOMER-01", to: "MARKET-01", type: "PAYMENT", amount: 164 },
  { step: 2, from: "CUSTOMER-02", to: "MARKET-01", type: "PAYMENT", amount: 248 },
  { step: 3, from: "WALLET-01", to: "CUSTOMER-01", type: "TRANSFER", amount: 380 },
  { step: 4, from: "CUSTOMER-02", to: "UTILITY-01", type: "PAYMENT", amount: 520 },
  { step: 5, from: "PAYER-01", to: "RELAY-01", type: "TRANSFER", amount: 14_500, labeledFraud: true },
  { step: 5, from: "PAYER-02", to: "RELAY-01", type: "TRANSFER", amount: 16_800, labeledFraud: true },
  { step: 6, from: "RELAY-01", to: "WALLET-02", type: "TRANSFER", amount: 27_000, labeledFraud: true },
  { step: 7, from: "WALLET-02", to: "ATM-01", type: "CASH_OUT", amount: 25_000, labeledFraud: true },
  { step: 8, from: "CUSTOMER-03", to: "MARKET-01", type: "PAYMENT", amount: 390 },
  { step: 9, from: "CUSTOMER-03", to: "ATM-02", type: "CASH_OUT", amount: 200 },
  { step: 10, from: "WALLET-01", to: "CUSTOMER-02", type: "TRANSFER", amount: 720 },
  { step: 11, from: "CUSTOMER-01", to: "MARKET-01", type: "PAYMENT", amount: 82 },
] as const

const balances = new Map<string, number>([[DEMO_ACCOUNT, 500], ["WALLET-02", 1_000]])

export const demoTransactions = transfers.map((tx, index) => {
  const originBalance = balances.get(tx.from) ?? 40_000
  const destinationBalance = balances.get(tx.to) ?? 40_000
  const originAfter = originBalance - tx.amount
  const destinationAfter = destinationBalance + tx.amount
  balances.set(tx.from, originAfter)
  balances.set(tx.to, destinationAfter)

  const amountScore = tx.amount >= 25_000 ? 55 : tx.amount >= 10_000 ? 35 : 0
  const channelScore = tx.type === "CASH_OUT" ? 25 : tx.type === "TRANSFER" ? 20 : 0
  const score = amountScore + channelScore
  return {
    id: index + 1,
    step: tx.step,
    type: tx.type,
    amount: tx.amount,
    name_orig: tx.from,
    name_dest: tx.to,
    old_balance_org: originBalance,
    new_balance_orig: originAfter,
    old_balance_dest: destinationBalance,
    new_balance_dest: destinationAfter,
    is_fraud: "labeledFraud" in tx && tx.labeledFraud,
    risk_score: score,
    risk_category: score >= 75 ? "critical" : score >= 50 ? "high" : score >= 25 ? "medium" : "low",
    is_flagged_fraud: score >= 50,
    status: score >= 50 ? "Suspicious" : "Clean",
    created_at: null,
  }
})

export const demoAccounts = [...new Set(transfers.flatMap(({ from, to }) => [from, to]))].sort()
export const demoTypes = [...new Set(transfers.map(({ type }) => type))].sort()

export const demoCsv = [
  "step,type,amount,nameOrig,nameDest,oldbalanceOrg,newbalanceOrig,oldbalanceDest,newbalanceDest,isFraud",
  ...demoTransactions.map(tx => [
    tx.step, tx.type, tx.amount, tx.name_orig, tx.name_dest, tx.old_balance_org,
    tx.new_balance_orig, tx.old_balance_dest, tx.new_balance_dest, Number(tx.is_fraud),
  ].join(",")),
].join("\n")

export function demoGraph(account: string, hops: number) {
  const seen = new Set(demoAccounts.some(id => id === account) ? [account] : [])
  for (let hop = 0; hop < hops; hop++) {
    const neighbors = new Set(seen)
    for (const tx of demoTransactions) {
      if (seen.has(tx.name_orig)) neighbors.add(tx.name_dest)
      if (seen.has(tx.name_dest)) neighbors.add(tx.name_orig)
    }
    neighbors.forEach(id => seen.add(id))
  }

  const edgeMap = new Map<string, {
    source: string; target: string; amount: number; count: number; type: string
  }>()
  for (const tx of demoTransactions) {
    if (!seen.has(tx.name_orig) || !seen.has(tx.name_dest)) continue
    const key = `${tx.name_orig}:${tx.name_dest}`
    const edge = edgeMap.get(key)
    edgeMap.set(key, {
      source: tx.name_orig,
      target: tx.name_dest,
      amount: (edge?.amount ?? 0) + tx.amount,
      count: (edge?.count ?? 0) + 1,
      type: edge && edge.type !== tx.type ? "MIXED" : tx.type,
    })
  }
  const nodes = [...seen].map(id => {
    const incoming = demoTransactions.filter(tx => tx.name_dest === id)
    const outgoing = demoTransactions.filter(tx => tx.name_orig === id)
    const adjacent = [...incoming, ...outgoing]
    return {
      id,
      label: id,
      risk_score: Math.max(0, ...adjacent.map(tx => tx.risk_score)),
      incoming_volume: incoming.reduce((sum, tx) => sum + tx.amount, 0),
      outgoing_volume: outgoing.reduce((sum, tx) => sum + tx.amount, 0),
      tx_count: adjacent.length,
    }
  })
  return { nodes, edges: [...edgeMap.values()] }
}
