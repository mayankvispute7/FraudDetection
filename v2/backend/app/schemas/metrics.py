from pydantic import BaseModel


class KPIOut(BaseModel):
    total_transactions: int
    suspicious_transactions: int
    accounts_requiring_review: int
    candidate_mule_accounts: int
    suspicious_network_clusters: int
    high_risk_alerts: int


class ModelMetricOut(BaseModel):
    model: str
    precision: float
    recall: float
    f1: float
    pr_auc: float
    roc_auc: float
