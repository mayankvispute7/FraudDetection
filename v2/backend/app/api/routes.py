import io
import json
import logging
import os
from uuid import uuid4

import pandas as pd
from fastapi import APIRouter, UploadFile, File, HTTPException, Depends, Query
from sqlalchemy import text
from sqlalchemy.exc import OperationalError, ProgrammingError
from sqlalchemy.orm import Session

from app.db.session import get_db, engine
from app.core.config import settings
from app.models.transaction import Dataset, DatasetRows
from app.services.ingestion import clean
from app.services.features import account_features
from app.services.graph import build_graph, subgraph as nx_subgraph, graph_stats
from app.services.risk import train_models, score_account, score_accounts
from app.services.dataset import (
    MAX_CSV_BYTES, active_dataset_id, delete_dataset, get_dataset, list_datasets,
    lock_dataset_selection, parse_dataset, process_dataset, read_active_dataset, select_dataset,
)
from app.services.investigations import list_investigations, get_investigation, create_or_update
from app.schemas.transaction import TransactionListOut
from app.schemas.alert import AlertListOut
from app.schemas.investigation import (
    InvestigationOut, InvestigationListOut, InvestigationCreate, InvestigationUpdate,
)
from app.schemas.metrics import KPIOut

router = APIRouter()
logger = logging.getLogger(__name__)
_demo = {"df": None, "trained": False}


def _ensure_demo():
    if _demo["df"] is None:
        _demo["df"] = _demo_data()
    return _demo["df"]


def _demo_data() -> pd.DataFrame:
    """Embedded sample data so the app runs without a real dataset."""
    rows = []
    types = ["CASH_OUT", "TRANSFER", "DEBIT", "PAYMENT", "CASH_IN"]
    from random import Random
    random = Random(42)
    accts = [f"C{i:06d}" for i in range(1, 60)]
    for i in range(1, 501):
        o = random.choice(accts)
        d = random.choice([a for a in accts if a != o])
        amount = round(random.uniform(50, 50000), 2)
        t = random.choice(types)
        is_fraud = 1 if (t in ("CASH_OUT", "TRANSFER") and amount > 20000 and random.random() < 0.15) else 0
        rows.append({
            "step": random.randint(1, 30),
            "type": t,
            "amount": amount,
            "nameOrig": o,
            "nameDest": d,
            "oldbalanceOrg": round(random.uniform(1000, 100000), 2),
            "newbalanceOrig": round(random.uniform(0, 90000), 2),
            "oldbalanceDest": round(random.uniform(1000, 100000), 2),
            "newbalanceDest": round(random.uniform(1000, 100000), 2),
            "isFraud": is_fraud,
        })
    return clean(pd.DataFrame(rows))


def _db_available() -> bool:
    """Test if PostgreSQL is actually reachable and authenticated."""
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return True
    except Exception:
        return False


def _get_active_dataframe(db: Session) -> pd.DataFrame:
    try:
        rows = read_active_dataset(db)
    except FileNotFoundError as error:
        raise HTTPException(409, "The active dataset has no stored rows. Upload the CSV again.") from error
    except (OperationalError, ProgrammingError) as error:
        if settings.PUBLIC_PREVIEW:
            logger.warning("Unable to read dataset storage: %s", type(error).__name__)
            raise HTTPException(503, "Dataset storage is temporarily unavailable.") from error
        rows = None
    return rows if rows is not None else _ensure_demo()


def _storage_session(db: Session = Depends(get_db)):
    try:
        yield db
    except (OperationalError, ProgrammingError) as error:
        db.rollback()
        logger.warning("Storage operation failed: %s", type(error).__name__)
        raise HTTPException(503, "Dataset storage is temporarily unavailable.") from error


def _compute_transaction_risk(df: pd.DataFrame) -> pd.DataFrame:
    """Compute risk score and category for each transaction based on its origin account."""
    feats = account_features(df)
    risk_map = score_accounts(feats)

    df = df.copy()
    df["_risk_score"] = df["name_orig"].map(lambda a: risk_map.get(a, {}).get("risk_score", 0.0))
    df["_risk_category"] = df["name_orig"].map(lambda a: risk_map.get(a, {}).get("risk_category", "low"))
    df["_is_flagged_fraud"] = df["_risk_score"] >= 50
    return df


# ---------------------------------------------------------------------------
# Health
# ---------------------------------------------------------------------------
@router.get("/health")
def health():
    return {"status": "ok", "demo_mode": settings.DEMO_MODE or not _db_available()}


# ---------------------------------------------------------------------------
# Dataset Management
# ---------------------------------------------------------------------------
@router.post("/ingest")
def ingest(file: UploadFile = File(...), db: Session = Depends(_storage_session)):
    """Validate a CSV, store its rows, and activate it in one transaction."""
    contents = file.file.read(MAX_CSV_BYTES + 1)
    if len(contents) > MAX_CSV_BYTES:
        raise HTTPException(413, "Choose a CSV of 4 MiB or less.")
    try:
        cleaned, report = parse_dataset(contents)
    except ValueError as error:
        raise HTTPException(400, str(error)) from error

    filename = (file.filename or "").replace("\x00", "").replace("\\", "/").rsplit("/", 1)[-1][:255]
    filename = filename or "transactions.csv"
    dataset_id = f"DS-{uuid4().hex}"
    summary = process_dataset(cleaned)
    dataset = Dataset(
        dataset_id=dataset_id,
        filename=filename,
        original_filename=filename,
        row_count=len(cleaned),
        column_count=len(cleaned.columns),
        invalid_row_count=0,
        dataset_type="paysim",
        processing_status="ready",
        is_active=False,
        schema_info=json.dumps(list(cleaned.columns)),
        validation_report=json.dumps(report),
        processing_errors="[]",
    )
    lock_dataset_selection(db)
    db.add(dataset)
    db.flush()
    db.add(DatasetRows(dataset_id=dataset_id, rows=cleaned.to_dict(orient="records")))
    select_dataset(db, dataset)
    db.commit()
    _demo["trained"] = False

    return {
        "status": "loaded",
        "dataset_id": dataset_id,
        "filename": filename,
        "rows": len(cleaned),
        "columns": list(cleaned.columns),
        "fraud_cases": summary["fraud_cases"],
        "validation_report": report,
        "processing_summary": summary,
    }


def _dataset_summary(dataset: Dataset, active_id: str | None) -> dict:
    active = dataset.dataset_id == active_id
    return {
        "dataset_id": dataset.dataset_id,
        "filename": dataset.original_filename,
        "row_count": dataset.row_count,
        "column_count": dataset.column_count,
        "invalid_row_count": dataset.invalid_row_count,
        "dataset_type": dataset.dataset_type,
        "processing_status": "active" if active else "ready",
        "is_active": active,
        "upload_timestamp": dataset.upload_timestamp,
        "activated_at": dataset.activated_at,
    }


@router.get("/datasets")
def list_datasets_endpoint(db: Session = Depends(_storage_session)):
    active_id = active_dataset_id(db)
    return {
        "datasets": [_dataset_summary(dataset, active_id) for dataset in list_datasets(db)],
        "active_dataset_id": active_id,
    }


@router.get("/datasets/{dataset_id}")
def get_dataset_endpoint(dataset_id: str, db: Session = Depends(_storage_session)):
    dataset = get_dataset(db, dataset_id)
    if dataset is None:
        raise HTTPException(404, "Dataset not found.")
    return {
        **_dataset_summary(dataset, active_dataset_id(db)),
        "validation_report": json.loads(dataset.validation_report or "{}"),
        "schema_info": json.loads(dataset.schema_info or "[]"),
    }


@router.post("/datasets/{dataset_id}/activate")
def activate_dataset_endpoint(dataset_id: str, db: Session = Depends(_storage_session)):
    lock_dataset_selection(db)
    dataset = get_dataset(db, dataset_id)
    if dataset is None:
        raise HTTPException(404, "Dataset not found.")
    if db.get(DatasetRows, dataset_id) is None and not (dataset.file_path and os.path.isfile(dataset.file_path)):
        raise HTTPException(409, "This dataset has no saved rows. Upload the CSV again.")
    select_dataset(db, dataset)
    db.commit()
    _demo["trained"] = False
    return {"status": "activated", "dataset_id": dataset_id}


@router.delete("/datasets/{dataset_id}")
def delete_dataset_endpoint(dataset_id: str, db: Session = Depends(_storage_session)):
    lock_dataset_selection(db)
    dataset = get_dataset(db, dataset_id)
    if dataset is None:
        raise HTTPException(404, "Dataset not found.")
    delete_dataset(db, dataset)
    db.commit()
    _demo["trained"] = False
    return {"status": "deleted", "dataset_id": dataset_id}


# ---------------------------------------------------------------------------
# Transactions
# ---------------------------------------------------------------------------
@router.get("/transactions", response_model=TransactionListOut)
def list_transactions(
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=500),
    search: str = Query(None),
    tx_type: str = Query(None),
    risk_category: str = Query(None),
    min_amount: float = Query(None),
    db: Session = Depends(get_db),
):
    df = _get_active_dataframe(db)
    df = _compute_transaction_risk(df)

    fdf = df.copy()
    if search:
        s = search.lower()
        fdf = fdf[
            fdf["name_orig"].str.lower().str.contains(s, regex=False)
            | fdf["name_dest"].str.lower().str.contains(s, regex=False)
        ]
    if tx_type:
        fdf = fdf[fdf["type"] == tx_type]
    if risk_category:
        fdf = fdf[fdf["_risk_category"] == risk_category]
    if min_amount is not None:
        fdf = fdf[fdf["amount"] >= min_amount]

    total = len(fdf)
    start = (page - 1) * page_size
    page_df = fdf.iloc[start:start + page_size]

    items = []
    for _, r in page_df.iterrows():
        is_fraud = bool(r["is_fraud"])
        risk_score = float(r["_risk_score"])
        risk_category_val = str(r["_risk_category"])

        status = "Suspicious" if risk_score >= 50 else "Clean"

        items.append({
            "id": int(r.name + 1),
            "step": int(r["step"]),
            "type": r["type"],
            "amount": float(r["amount"]),
            "name_orig": r["name_orig"],
            "name_dest": r["name_dest"],
            "old_balance_org": float(r["old_balance_org"]),
            "new_balance_orig": float(r["new_balance_orig"]),
            "old_balance_dest": float(r["old_balance_dest"]),
            "new_balance_dest": float(r["new_balance_dest"]),
            "is_fraud": is_fraud,
            "risk_score": risk_score,
            "risk_category": risk_category_val,
            "is_flagged_fraud": bool(r["_is_flagged_fraud"]),
            "status": status,
            "created_at": None,
        })

    return {"items": items, "total": total, "page": page, "page_size": page_size}


@router.get("/transactions/{tx_id}")
def transaction_detail(tx_id: int, db: Session = Depends(get_db)):
    df = _get_active_dataframe(db)
    df = _compute_transaction_risk(df)

    # tx_id maps to row index + 1 (1-based)
    idx = tx_id - 1
    if idx < 0 or idx >= len(df):
        raise HTTPException(status_code=404, detail="Transaction not found")
    r = df.iloc[idx]

    is_fraud = bool(r["is_fraud"])
    risk_score = float(r["_risk_score"])
    risk_category_val = str(r["_risk_category"])

    status = "Suspicious" if risk_score >= 50 else "Clean"

    return {
        "id": tx_id,
        "step": int(r["step"]),
        "type": r["type"],
        "amount": float(r["amount"]),
        "name_orig": r["name_orig"],
        "name_dest": r["name_dest"],
        "old_balance_org": float(r["old_balance_org"]),
        "new_balance_orig": float(r["new_balance_orig"]),
        "old_balance_dest": float(r["old_balance_dest"]),
        "new_balance_dest": float(r["new_balance_dest"]),
        "is_fraud": is_fraud,
        "risk_score": risk_score,
        "risk_category": risk_category_val,
        "status": status,
        "features": r.get("_features", {}),
    }


# ---------------------------------------------------------------------------
# Graph
# ---------------------------------------------------------------------------
@router.get("/graph/subgraph")
def graph_subgraph(account: str = Query(...), hops: int = Query(2, ge=1, le=2), db: Session = Depends(get_db)):
    df = _get_active_dataframe(db)
    G = build_graph(df)
    return nx_subgraph(G, account, hops=hops)


@router.get("/graph/stats")
def graph_stats_endpoint(db: Session = Depends(get_db)):
    df = _get_active_dataframe(db)
    G = build_graph(df)
    return graph_stats(G)


# ---------------------------------------------------------------------------
# Accounts / risk
# ---------------------------------------------------------------------------
@router.get("/accounts/{account_id}")
def account_profile(account_id: str, db: Session = Depends(get_db)):
    df = _get_active_dataframe(db)
    feats = account_features(df)
    row = feats[feats["account_id"] == account_id]
    if row.empty:
        raise HTTPException(status_code=404, detail="Account not found")
    r = row.iloc[0]
    scores = score_accounts(feats)
    scored = scores[account_id]

    # Get connected accounts from graph
    G = build_graph(df)
    neighbors = []
    if account_id in G:
        for nbr in sorted(set(G.successors(account_id)) | set(G.predecessors(account_id))):
            if nbr != account_id:
                nbr_feats = feats[feats["account_id"] == nbr]
                if not nbr_feats.empty:
                    nr = nbr_feats.iloc[0]
                    ns = scores[nbr]
                    neighbors.append({
                        "account_id": nbr,
                        "incoming_volume": float(nr["incoming_volume"]),
                        "outgoing_volume": float(nr["outgoing_volume"]),
                        "risk_score": ns["risk_score"],
                        "risk_category": ns["risk_category"],
                    })

    return {
        "account_id": account_id,
        "incoming_volume": float(r["incoming_volume"]),
        "outgoing_volume": float(r["outgoing_volume"]),
        "transaction_count": int(r["transaction_count"]),
        "unique_dest": int(r.get("unique_dest", 0)),
        "unique_orig": int(r.get("unique_orig", 0)),
        "passthrough_ratio": float(r.get("passthrough_ratio", 0)),
        "cashout_rate": float(r.get("cashout_rate", 0)),
        "burst_score": float(r.get("burst_score", 0)),
        "total_volume": float(r["total_volume"]),
        "risk_score": scored["risk_score"],
        "risk_category": scored["risk_category"],
        "features": scored["features"],
        "connected_accounts": neighbors,
        "connected_count": len(neighbors),
    }


@router.get("/accounts/{account_id}/transactions")
def account_transactions(account_id: str, db: Session = Depends(get_db)):
    """Get all transactions for an account (as origin or destination)."""
    df = _get_active_dataframe(db)
    df = _compute_transaction_risk(df)
    acct_tx = df[(df["name_orig"] == account_id) | (df["name_dest"] == account_id)]
    acct_tx = acct_tx.sort_values("step")

    items = []
    for _, r in acct_tx.iterrows():
        is_fraud = bool(r["is_fraud"])
        risk_score = float(r["_risk_score"])
        risk_category_val = str(r["_risk_category"])
        status = "Suspicious" if risk_score >= 50 else "Clean"
        direction = "outgoing" if r["name_orig"] == account_id else "incoming"
        items.append({
            "id": int(r.name + 1),
            "step": int(r["step"]),
            "type": r["type"],
            "amount": float(r["amount"]),
            "counterparty": r["name_dest"] if direction == "outgoing" else r["name_orig"],
            "direction": direction,
            "is_fraud": is_fraud,
            "risk_score": risk_score,
            "risk_category": risk_category_val,
            "status": status,
        })

    return {"account_id": account_id, "transactions": items, "total": len(items)}


@router.post("/model/train")
def model_train(db: Session = Depends(get_db)):
    df = _get_active_dataframe(db)
    result = train_models(df)
    _demo["trained"] = True
    return result


@router.get("/model/evaluation")
def model_evaluation(db: Session = Depends(get_db)):
    df = _get_active_dataframe(db)
    if not _demo["trained"]:
        train_models(df)
        _demo["trained"] = True
    result = train_models(df)
    return result


@router.get("/accounts/{account_id}/risk")
def account_risk(account_id: str, db: Session = Depends(get_db)):
    df = _get_active_dataframe(db)
    return score_account(account_id, df)


# ---------------------------------------------------------------------------
# Alerts
# ---------------------------------------------------------------------------
@router.get("/alerts", response_model=AlertListOut)
def list_alerts(db: Session = Depends(get_db)):
    df = _get_active_dataframe(db)
    feats = account_features(df)
    alerts = []
    for account_id, s in score_accounts(feats).items():
        if s["risk_score"] < 25:
            continue
        alerts.append({
            "id": len(alerts) + 1,
            "alert_id": f"ALT-{len(alerts) + 1:04d}",
            "account_id": account_id,
            "transaction_id": None,
            "risk_score": float(s["risk_score"]),
            "category": s["risk_category"],
            "evidence": _evidence_for(s),
            "timestamp": None,
            "investigation_status": "new",
            "related_network": "[]",
        })

    alerts.sort(key=lambda a: a["risk_score"], reverse=True)
    return {"items": alerts, "total": len(alerts)}


def _evidence_for(score: dict) -> str:
    parts = []
    f = score.get("features", {})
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


# ---------------------------------------------------------------------------
# Investigations
# ---------------------------------------------------------------------------
@router.get("/investigations", response_model=InvestigationListOut)
def list_investigations_endpoint(page: int = 1, page_size: int = 50, db: Session = Depends(_storage_session)):
    items, total = list_investigations(db, page, page_size)
    return {"items": items, "total": total}


@router.get("/investigations/{case_id}", response_model=InvestigationOut)
def get_investigation_endpoint(case_id: str, db: Session = Depends(_storage_session)):
    investigation = get_investigation(db, case_id)
    if investigation is None:
        raise HTTPException(404, "Investigation not found.")
    return investigation


@router.post("/investigations", response_model=InvestigationOut)
def create_investigation(payload: InvestigationCreate, db: Session = Depends(_storage_session)):
    return create_or_update(db, payload.account_id, payload.status, payload.risk_score, payload.notes)


@router.patch("/investigations/{case_id}", response_model=InvestigationOut)
def update_investigation(case_id: str, payload: InvestigationUpdate, db: Session = Depends(_storage_session)):
    investigation = get_investigation(db, case_id)
    if investigation is None:
        raise HTTPException(404, "Investigation not found.")
    return create_or_update(db, investigation.account_id, payload.status, investigation.risk_score, payload.notes)


# ---------------------------------------------------------------------------
# Metrics / KPI
# ---------------------------------------------------------------------------
@router.get("/metrics", response_model=KPIOut)
def metrics(db: Session = Depends(get_db)):
    df = _get_active_dataframe(db)
    feats = account_features(df)

    # Compute risk scores for all accounts
    high_risk = []
    flagged_accounts = set()
    for account_id, s in score_accounts(feats).items():
        if s["risk_score"] >= 50:
            high_risk.append(s)
            flagged_accounts.add(account_id)

    mule_candidates = [s for s in high_risk if s.get("features", {}).get("passthrough_ratio", 0) > 1]

    return {
        "total_transactions": int(len(df)),
        "suspicious_transactions": int(df["name_orig"].isin(flagged_accounts).sum()),
        "accounts_requiring_review": int(len(high_risk)),
        "candidate_mule_accounts": int(len(mule_candidates)),
        "suspicious_network_clusters": 0,
        "high_risk_alerts": int(len([s for s in high_risk if s["risk_score"] >= 75])),
    }
