from datetime import datetime


def generate_alerts(scored_accounts: list) -> list:
    """Turn scored accounts into prioritized alerts."""
    alerts = []
    for acct in scored_accounts:
        score = acct["risk_score"]
        if score < 25:
            continue
        if score >= 75:
            category = "critical"
        elif score >= 50:
            category = "high"
        elif score >= 25:
            category = "medium"
        else:
            category = "low"

        alerts.append(
            {
                "account_id": acct["account_id"],
                "risk_score": score,
                "category": category,
                "evidence": _evidence(acct),
                "timestamp": datetime.utcnow().isoformat(),
                "investigation_status": "new",
            }
        )

    alerts.sort(key=lambda a: a["risk_score"], reverse=True)
    return alerts


def _evidence(acct: dict) -> str:
    parts = []
    f = acct.get("features", {})
    if f.get("passthrough_ratio", 0) > 1:
        parts.append("high pass-through ratio")
    if f.get("cashout_rate", 0) > 0.5:
        parts.append("dominant cash-out behavior")
    if f.get("burst_score", 0) > 0.5:
        parts.append("activity burst detected")
    if f.get("transaction_count", 0) > 100:
        parts.append("high transaction volume")
    if not parts:
        parts.append("elevated risk score")
    return "; ".join(parts)
