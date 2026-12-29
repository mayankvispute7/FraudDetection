from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class ReplayRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    seed: int = Field(default=42, ge=0, le=999_999, strict=True)


class ReviewRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    decision: Literal["dismissed", "escalated"]
    notes: str = Field(min_length=1, max_length=500)


class ReplayCaseOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    opened_at: datetime
    decision: str | None
    notes: str | None
    reviewed_at: datetime | None


class ReplayPaymentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    event_id: str
    occurred_at: datetime
    sender: str
    recipient: str
    channel: str
    amount_minor: int
    risk_score: int
    rules_version: str
    rule_hits: list[str]
    review_case: ReplayCaseOut | None


class ReplayResult(BaseModel):
    created: int
    duplicates: int
