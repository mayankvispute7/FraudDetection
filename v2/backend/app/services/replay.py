from dataclasses import asdict, dataclass
from datetime import datetime, timedelta, timezone
from random import Random

from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.models.replay import ReplayCase, ReplayPayment

FIXTURE_VERSION = "synthetic-v1"
RULES_VERSION = "rules-v1"
REVIEW_THRESHOLD = 60
EVENTS_PER_REPLAY = 8
CHANNELS = ("merchant", "wallet", "transfer", "cash_out")


@dataclass(frozen=True)
class PaymentEvent:
    event_id: str
    occurred_at: datetime
    sender: str
    recipient: str
    channel: str
    amount_minor: int


def build_events(seed: int) -> list[PaymentEvent]:
    rng = Random(seed)
    events = []
    for index in range(EVENTS_PER_REPLAY):
        channel = CHANNELS[index % len(CHANNELS)]
        high_value = index in {2, 3, 4, 7}
        amount = rng.randint(5_000_000, 9_000_000) if high_value else rng.randint(100, 100_000)
        events.append(
            PaymentEvent(
                event_id=f"{FIXTURE_VERSION}-{seed:06d}-{index + 1:02d}",
                occurred_at=datetime(2026, 1, 1, tzinfo=timezone.utc) + timedelta(minutes=index),
                sender=f"SIM-{seed:06d}-S{index % 3 + 1}",
                recipient=f"SIM-{seed:06d}-R{index + 1}",
                channel=channel,
                amount_minor=amount,
            )
        )
    return events


def score_event(event: PaymentEvent) -> tuple[int, list[str]]:
    score = 0
    hits = []
    if event.amount_minor >= 5_000_000:
        score += 50
        hits.append("Amount at or above ₹50,000")
    if event.channel == "cash_out":
        score += 25
        hits.append("Cash-out payment")
    elif event.channel == "transfer":
        score += 15
        hits.append("Account transfer")
    return score, hits


def replay_seed(db: Session, seed: int) -> int:
    payments = []
    for event in build_events(seed):
        score, hits = score_event(event)
        payments.append({
            **asdict(event),
            "risk_score": score,
            "rule_hits": hits,
            "rules_version": RULES_VERSION,
        })

    inserted = db.execute(
        insert(ReplayPayment)
        .values(payments)
        .on_conflict_do_nothing(index_elements=[ReplayPayment.event_id])
        .returning(ReplayPayment.event_id, ReplayPayment.risk_score)
    ).all()
    db.add_all(
        ReplayCase(event_id=event_id)
        for event_id, score in inserted
        if score >= REVIEW_THRESHOLD
    )
    db.commit()
    return len(inserted)
