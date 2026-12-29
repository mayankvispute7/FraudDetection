from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime


class AlertOut(BaseModel):
    id: int
    alert_id: str
    account_id: Optional[str]
    transaction_id: Optional[int]
    risk_score: float
    category: str
    evidence: str
    timestamp: Optional[datetime] = None
    investigation_status: str
    related_network: str

    class Config:
        from_attributes = True


class AlertListOut(BaseModel):
    items: List[AlertOut]
    total: int
