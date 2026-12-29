"""Write a reproducible synthetic replay manifest to stdout."""

import argparse
import json
from dataclasses import asdict

from app.services.replay import FIXTURE_VERSION, REVIEW_THRESHOLD, RULES_VERSION, build_events, score_event


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()
    if not 0 <= args.seed <= 999_999:
        parser.error("--seed must be between 0 and 999999")

    payments = []
    for event in build_events(args.seed):
        score, hits = score_event(event)
        payments.append({
            **asdict(event),
            "occurred_at": event.occurred_at.isoformat(),
            "risk_score": score,
            "rule_hits": hits,
            "requires_review": score >= REVIEW_THRESHOLD,
        })
    print(json.dumps({
        "fixture_version": FIXTURE_VERSION,
        "rules_version": RULES_VERSION,
        "seed": args.seed,
        "payments": payments,
    }, indent=2, ensure_ascii=True))


if __name__ == "__main__":
    main()
