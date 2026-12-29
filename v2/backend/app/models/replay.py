from datetime import datetime

from sqlalchemy import JSON, CheckConstraint, DateTime, ForeignKey, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class ReplayPayment(Base):
    __tablename__ = "replay_payments"
    __table_args__ = (
        CheckConstraint("amount_minor > 0", name="ck_replay_payment_amount"),
        CheckConstraint("risk_score between 0 and 100", name="ck_replay_payment_score"),
    )

    event_id: Mapped[str] = mapped_column(String(48), primary_key=True)
    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    sender: Mapped[str] = mapped_column(String(48))
    recipient: Mapped[str] = mapped_column(String(48))
    channel: Mapped[str] = mapped_column(String(16))
    amount_minor: Mapped[int]
    risk_score: Mapped[int]
    rules_version: Mapped[str] = mapped_column(String(24))
    rule_hits: Mapped[list[str]] = mapped_column(JSON)
    review_case: Mapped["ReplayCase | None"] = relationship(lazy="joined")


class ReplayCase(Base):
    __tablename__ = "replay_cases"
    __table_args__ = (
        CheckConstraint(
            "(decision IS NULL AND reviewed_at IS NULL AND notes IS NULL) OR "
            "(decision IN ('dismissed', 'escalated') AND decision IS NOT NULL "
            "AND reviewed_at IS NOT NULL AND notes IS NOT NULL)",
            name="ck_replay_case_review",
        ),
    )

    event_id: Mapped[str] = mapped_column(ForeignKey("replay_payments.event_id"), primary_key=True)
    opened_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    decision: Mapped[str | None] = mapped_column(String(16))
    notes: Mapped[str | None] = mapped_column(String(500))
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
