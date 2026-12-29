from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime


class InvestigationBase(BaseModel):
    account_id: str
    status: str = "new"
    risk_score: float = 0.0
    notes: str = ""


class InvestigationCreate(InvestigationBase):
    pass


class InvestigationUpdate(BaseModel):
    status: Optional[str] = None
    notes: Optional[str] = None


class InvestigationOut(InvestigationBase):
    id: int
    case_id: str
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class InvestigationListOut(BaseModel):
    items: List[InvestigationOut]
    total: int
