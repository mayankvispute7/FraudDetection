from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime


class TransactionBase(BaseModel):
    step: int
    type: str
    amount: float
    name_orig: str
    name_dest: str
    old_balance_org: float
    new_balance_orig: float
    old_balance_dest: float
    new_balance_dest: float
    is_fraud: bool = False


class TransactionCreate(TransactionBase):
    pass


class TransactionOut(TransactionBase):
    id: int
    risk_score: float
    risk_category: str
    is_flagged_fraud: bool
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class TransactionListOut(BaseModel):
    items: List[TransactionOut]
    total: int
    page: int
    page_size: int


class RiskExplanation(BaseModel):
    transaction_id: int
    risk_score: float
    risk_category: str
    contributing_features: dict
    connected_account_evidence: list
    temporal_behavior: str
    confidence_limitations: str


class GraphNode(BaseModel):
    id: str
    label: str
    risk_score: float
    incoming_volume: float
    outgoing_volume: float
    degree: int
    activity_level: str
    is_fraud_involved: bool = False


class GraphEdge(BaseModel):
    source: str
    target: str
    amount: float
    type: str
    step: int


class SubgraphOut(BaseModel):
    account: str
    nodes: List[GraphNode]
    edges: List[GraphEdge]
    one_hop: bool
