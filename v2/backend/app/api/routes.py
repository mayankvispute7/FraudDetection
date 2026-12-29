from fastapi import APIRouter, UploadFile, File, HTTPException, Depends, Query
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session
from sqlalchemy import text
import pandas as pd
import io
import os
import uuid
import json

from app.db.session import get_db, engine
from app.db.base import Base
from app.core.config import settings
from app.services.ingestion import load_csv, validate_schema, clean
from app.services.features import account_features
from app.services.graph import build_graph, subgraph as nx_subgraph, graph_stats
from app.services.risk import train_models, score_account, FEATURE_COLUMNS, _category
from app.services.dataset import (
    save_uploaded_file, validate_dataset, list_datasets, get_dataset,
    get_active_dataset, activate_dataset, delete_dataset, process_dataset,
    load_csv_file, set_active_df, get_active_df,
)
from app.services.transactions import (
    get_transactions, get_transaction, get_account, upsert_account,
)
from app.services.investigations import (
    list_investigations, get_investigation, create_or_update,
)
from app.schemas.transaction import TransactionOut, TransactionListOut, RiskExplanation, SubgraphOut
from app.schemas.alert import AlertOut, AlertListOut
from app.schemas.investigation import (
    InvestigationOut, InvestigationListOut, InvestigationCreate, InvestigationUpdate,
)
from app.schemas.metrics import KPIOut, ModelMetricOut
from app.models.transaction import Transaction, Account, Alert, Investigation, Dataset, ActiveDataset

router = APIRouter()

# In-memory demo store (used when PostgreSQL is unavailable)
_demo = {"df": None, "graph": None, "features": None, "trained": False}

# In-memory dataset store (fallback when PostgreSQL is unavailable)
_memory_datasets = {}  # dataset_id -> dict
_memory_active_dataset_id = None


def _ensure_demo():
    if _demo["df"] is None:
        _demo["df"] = _demo_data()
    return _demo["df"]


def _demo_data() -> pd.DataFrame:
    """Embedded sample data so the app runs without a real dataset."""
    rows = []
    types = ["CASH_OUT", "TRANSFER", "DEBIT", "PAYMENT", "CASH_IN"]
    import random
    random.seed(42)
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


def _try_db_operation(operation, fallback=None):
    """Attempt a database operation, returning fallback on failure."""
    if not _db_available():
        return fallback
    try:
        db = next(get_db())
        try:
            result = operation(db)
            db.close()
            return result
        except Exception:
            try:
                db.close()
            except Exception:
                pass
            return fallback
    except Exception:
        return fallback


def _get_active_dataframe(db: Session = None) -> pd.DataFrame:
    """Get the active dataset dataframe. Priority: DB > cache > demo."""
    # Try database first
    if db is not None and _db_available():
        active = get_active_dataset(db)
        if active:
            # Load from DB transactions
            txs = db.query(Transaction).all()
            if txs:
                df = pd.DataFrame([{
                    "step": t.step,
                    "type": t.type,
                    "amount": t.amount,
                    "nameOrig": t.name_orig,
                    "nameDest": t.name_dest,
                    "oldbalanceOrg": t.old_balance_org,
                    "newbalanceOrig": t.new_balance_orig,
                    "oldbalanceDest": t.old_balance_dest,
                    "newbalanceDest": t.new_balance_dest,
                    "isFraud": int(t.is_fraud),
                } for t in txs])
                return clean(df)

    # Try in-memory cache
    cached_df, _ = get_active_df()
    if cached_df is not None:
        return cached_df

    # Fall back to demo
    return _ensure_demo()


def _compute_transaction_risk(df: pd.DataFrame) -> pd.DataFrame:
    """Compute risk score and category for each transaction based on its origin account."""
    feats = account_features(df)
    risk_map = {}
    for _, r in feats.iterrows():
        s = score_account(r["account_id"], df)
        risk_map[r["account_id"]] = {
            "risk_score": s["risk_score"],
            "risk_category": s["risk_category"],
        }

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
def ingest(file: UploadFile = File(...)):
    """Upload and validate a CSV dataset."""
    contents = file.file.read()
    df = pd.read_csv(io.BytesIO(contents))

    # Validate schema before processing
    missing = validate_schema(df)
    if missing:
        raise HTTPException(status_code=400, detail=f"Missing required columns: {missing}")

    # Generate validation report
    val_report = validate_dataset(df)

    if not val_report["is_valid"]:
        raise HTTPException(
            status_code=400,
            detail={
                "message": "Dataset validation failed",
                "validation_report": val_report,
            },
        )

    # Clean the data
    cleaned = clean(df)

    # Save file to disk
    file_path = save_uploaded_file(contents, file.filename)

    # Create dataset record
    dataset_id = f"DS-{uuid.uuid4().hex[:8]}"
    ds_record = {
        "dataset_id": dataset_id,
        "filename": os.path.basename(file_path),
        "original_filename": file.filename,
        "row_count": int(len(cleaned)),
        "column_count": int(len(cleaned.columns)),
        "invalid_row_count": int(val_report.get("invalid_amounts", 0) + val_report.get("duplicate_records", 0)),
        "dataset_type": "paysim",
        "processing_status": "ready",
        "is_active": False,
        "schema_info": list(cleaned.columns),
        "validation_report": val_report,
        "processing_errors": [],
        "file_path": file_path,
        "df": cleaned,
        "upload_timestamp": pd.Timestamp.utcnow().isoformat(),
    }

    # Persist to DB if available
    db_saved = False
    if _db_available():
        try:
            db = next(get_db())
            replay_tables = {"replay_payments", "replay_cases"}
            Base.metadata.create_all(
                bind=engine,
                tables=[table for name, table in Base.metadata.tables.items() if name not in replay_tables],
            )
            ds = Dataset(
                dataset_id=dataset_id,
                filename=os.path.basename(file_path),
                original_filename=file.filename,
                row_count=int(len(cleaned)),
                column_count=int(len(cleaned.columns)),
                invalid_row_count=int(val_report.get("invalid_amounts", 0) + val_report.get("duplicate_records", 0)),
                dataset_type="paysim",
                processing_status="ready",
                is_active=False,
                schema_info=json.dumps(list(cleaned.columns)),
                validation_report=json.dumps(val_report),
                processing_errors=json.dumps([]),
                file_path=file_path,
            )
            db.add(ds)
            db.commit()
            db.refresh(ds)

            # Persist transactions
            for _, r in cleaned.iterrows():
                tx = Transaction(
                    step=int(r["step"]),
                    type=str(r["type"]),
                    amount=float(r["amount"]),
                    name_orig=str(r["name_orig"]),
                    name_dest=str(r["name_dest"]),
                    old_balance_org=float(r["old_balance_org"]),
                    new_balance_orig=float(r["new_balance_orig"]),
                    old_balance_dest=float(r["old_balance_dest"]),
                    new_balance_dest=float(r["new_balance_dest"]),
                    is_fraud=bool(r["is_fraud"]),
                )
                db.add(tx)
            db.commit()
            db.close()
            db_saved = True
        except Exception:
            pass

    if not db_saved:
        # Store in memory
        _memory_datasets[dataset_id] = ds_record

    # Process: compute features, build graph
    processing = process_dataset(cleaned, val_report)

    # Set as active in memory cache
    set_active_df(cleaned, dataset_id)
    _demo["df"] = cleaned
    _demo["graph"] = None
    _demo["trained"] = False

    return {
        "status": "loaded",
        "dataset_id": dataset_id,
        "filename": file.filename,
        "rows": int(len(cleaned)),
        "columns": list(cleaned.columns),
        "fraud_cases": int(cleaned["is_fraud"].sum()),
        "validation_report": val_report,
        "processing_summary": processing,
    }


def _get_memory_datasets():
    """Helper to return memory datasets list."""
    return list(_memory_datasets.values())


@router.get("/datasets")
def list_datasets_endpoint():
    """List all uploaded datasets."""
    def _op(db):
        datasets = list_datasets(db)
        active = get_active_dataset(db)
        active_id = active.dataset_id if active else None
        return {
            "datasets": [
                {
                    "dataset_id": d.dataset_id,
                    "filename": d.original_filename,
                    "row_count": d.row_count,
                    "column_count": d.column_count,
                    "invalid_row_count": d.invalid_row_count,
                    "dataset_type": d.dataset_type,
                    "processing_status": d.processing_status,
                    "is_active": d.is_active,
                    "upload_timestamp": d.upload_timestamp.isoformat() if d.upload_timestamp else None,
                    "activated_at": d.activated_at.isoformat() if d.activated_at else None,
                }
                for d in datasets
            ],
            "active_dataset_id": active_id,
        }

    result = _try_db_operation(_op)
    if result is not None:
        return result

    # Fall back to in-memory store
    return {
        "datasets": _get_memory_datasets(),
        "active_dataset_id": _memory_active_dataset_id,
    }


@router.get("/datasets/{dataset_id}")
def get_dataset_endpoint(dataset_id: str):
    """Get dataset details."""
    def _op(db):
        ds = get_dataset(db, dataset_id)
        if not ds:
            raise HTTPException(status_code=404, detail="Dataset not found")
        val_report = json.loads(ds.validation_report) if ds.validation_report else {}
        return {
            "dataset_id": ds.dataset_id,
            "filename": ds.original_filename,
            "row_count": ds.row_count,
            "column_count": ds.column_count,
            "invalid_row_count": ds.invalid_row_count,
            "dataset_type": ds.dataset_type,
            "processing_status": ds.processing_status,
            "is_active": ds.is_active,
            "upload_timestamp": ds.upload_timestamp.isoformat() if ds.upload_timestamp else None,
            "activated_at": ds.activated_at.isoformat() if ds.activated_at else None,
            "validation_report": val_report,
            "schema_info": json.loads(ds.schema_info) if ds.schema_info else [],
        }

    result = _try_db_operation(_op, fallback={"__not_found__": True})
    if result is not None and not result.get("__not_found__"):
        return result
    if result is not None and result.get("__not_found__"):
        raise HTTPException(status_code=404, detail="Dataset not found")

    # Fall back to in-memory store
    if dataset_id in _memory_datasets:
        return _memory_datasets[dataset_id]
    raise HTTPException(status_code=404, detail="Dataset not found")


@router.post("/datasets/{dataset_id}/activate")
def activate_dataset_endpoint(dataset_id: str):
    """Activate a dataset."""
    def _op(db):
        ds = activate_dataset(db, dataset_id)
        if not ds:
            raise HTTPException(status_code=404, detail="Dataset not found")

        # Load the dataset data into memory cache
        if ds.file_path and os.path.exists(ds.file_path):
            df = load_csv_file(ds.file_path)
            cleaned = clean(df)
        else:
            txs = db.query(Transaction).all()
            cleaned = clean(pd.DataFrame([{
                "step": t.step, "type": t.type, "amount": t.amount,
                "nameOrig": t.name_orig, "nameDest": t.name_dest,
                "oldbalanceOrg": t.old_balance_org, "newbalanceOrig": t.new_balance_orig,
                "oldbalanceDest": t.old_balance_dest, "newbalanceDest": t.new_balance_dest,
                "isFraud": int(t.is_fraud),
            } for t in txs])) if txs else None
        if cleaned is not None:
            set_active_df(cleaned, dataset_id)
            _demo["df"] = cleaned
            _demo["graph"] = None
            _demo["trained"] = False
        return {"status": "activated", "dataset_id": dataset_id}

    result = _try_db_operation(_op)
    if result is not None:
        return result
    raise HTTPException(status_code=404, detail="Dataset not found")


@router.delete("/datasets/{dataset_id}")
def delete_dataset_endpoint(dataset_id: str):
    """Delete a dataset."""
    def _op(db):
        success = delete_dataset(db, dataset_id)
        if not success:
            raise HTTPException(status_code=404, detail="Dataset not found")
        return {"status": "deleted", "dataset_id": dataset_id}

    result = _try_db_operation(_op)
    if result is not None:
        cached_df, cached_id = get_active_df()
        if cached_id == dataset_id:
            set_active_df(None, None)
            _demo["df"] = _ensure_demo()
            _demo["graph"] = None
            _demo["trained"] = False
        return result

    # Fall back to in-memory store
    if dataset_id not in _memory_datasets:
        raise HTTPException(status_code=404, detail="Dataset not found")

    del _memory_datasets[dataset_id]
    if _memory_active_dataset_id == dataset_id:
        _memory_active_dataset_id = None
        set_active_df(None, None)
        _demo["df"] = _ensure_demo()
        _demo["graph"] = None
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
):
    df = _get_active_dataframe(None)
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
def transaction_detail(tx_id: int):
    df = _get_active_dataframe(None)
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
def graph_subgraph(account: str = Query(...), hops: int = Query(2, ge=1, le=2)):
    df = _get_active_dataframe(None)
    G = build_graph(df)
    return nx_subgraph(G, account, hops=hops)


@router.get("/graph/stats")
def graph_stats_endpoint():
    df = _get_active_dataframe(None)
    G = build_graph(df)
    return graph_stats(G)


# ---------------------------------------------------------------------------
# Accounts / risk
# ---------------------------------------------------------------------------
@router.get("/accounts/{account_id}")
def account_profile(account_id: str):
    df = _get_active_dataframe(None)
    feats = account_features(df)
    row = feats[feats["account_id"] == account_id]
    if row.empty:
        raise HTTPException(status_code=404, detail="Account not found")
    r = row.iloc[0]
    scored = score_account(account_id, df)

    # Get connected accounts from graph
    G = build_graph(df)
    neighbors = []
    if account_id in G:
        for nbr in list(G.successors(account_id)) + list(G.predecessors(account_id)):
            if nbr != account_id:
                nbr_feats = feats[feats["account_id"] == nbr]
                if not nbr_feats.empty:
                    nr = nbr_feats.iloc[0]
                    ns = score_account(nbr, df)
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
def account_transactions(account_id: str):
    """Get all transactions for an account (as origin or destination)."""
    df = _get_active_dataframe(None)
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
def model_train():
    df = _get_active_dataframe(None)
    result = train_models(df)
    _demo["trained"] = True
    return result


@router.get("/model/evaluation")
def model_evaluation():
    df = _get_active_dataframe(None)
    if not _demo["trained"]:
        train_models(df)
        _demo["trained"] = True
    result = train_models(df)
    return result


@router.get("/accounts/{account_id}/risk")
def account_risk(account_id: str):
    df = _get_active_dataframe(None)
    return score_account(account_id, df)


# ---------------------------------------------------------------------------
# Alerts
# ---------------------------------------------------------------------------
@router.get("/alerts", response_model=AlertListOut)
def list_alerts():
    df = _get_active_dataframe(None)
    feats = account_features(df)
    alerts = []
    for _, r in feats.iterrows():
        s = score_account(r["account_id"], df)
        if s["risk_score"] < 25:
            continue
        alerts.append({
            "id": len(alerts) + 1,
            "alert_id": f"ALT-{len(alerts) + 1:04d}",
            "account_id": r["account_id"],
            "transaction_id": None,
            "risk_score": float(s["risk_score"]),
            "category": s["risk_category"],
            "evidence": _evidence_for(s, r),
            "timestamp": None,
            "investigation_status": "new",
            "related_network": "[]",
        })

    alerts.sort(key=lambda a: a["risk_score"], reverse=True)
    return {"items": alerts, "total": len(alerts)}


def _evidence_for(score: dict, row: pd.Series) -> str:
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
def list_investigations_endpoint(page: int = 1, page_size: int = 50):
    if _db_available():
        try:
            db = next(get_db())
            items, total = list_investigations(db, page, page_size)
            db.close()
            return {"items": items, "total": total}
        except Exception:
            pass
    return {"items": [], "total": 0}


@router.get("/investigations/{case_id}", response_model=InvestigationOut)
def get_investigation_endpoint(case_id: str):
    if _db_available():
        try:
            db = next(get_db())
            inv = get_investigation(db, case_id)
            db.close()
            if inv:
                return inv
        except Exception:
            pass
    raise HTTPException(status_code=404, detail="Investigation not found")


@router.post("/investigations", response_model=InvestigationOut)
def create_investigation(payload: InvestigationCreate):
    if _db_available():
        try:
            db = next(get_db())
            result = create_or_update(
                db, payload.account_id, payload.status, payload.risk_score, payload.notes
            )
            db.close()
            return result
        except Exception:
            pass
    # Return a pseudo-response when DB unavailable
    from uuid import uuid4
    return {
        "id": 0,
        "case_id": f"CASE-{str(uuid4())[:8]}",
        "account_id": payload.account_id,
        "status": payload.status or "new",
        "risk_score": payload.risk_score or 0.0,
        "notes": payload.notes or "",
        "created_at": pd.Timestamp.utcnow().isoformat(),
        "updated_at": pd.Timestamp.utcnow().isoformat(),
    }


@router.patch("/investigations/{case_id}", response_model=InvestigationOut)
def update_investigation(case_id: str, payload: InvestigationUpdate):
    if _db_available():
        try:
            db = next(get_db())
            inv = get_investigation(db, case_id)
            if inv:
                result = create_or_update(
                    db, inv.account_id, payload.status, inv.risk_score, payload.notes
                )
                db.close()
                return result
            db.close()
        except Exception:
            pass
    raise HTTPException(status_code=404, detail="Investigation not found")


# ---------------------------------------------------------------------------
# Metrics / KPI
# ---------------------------------------------------------------------------
@router.get("/metrics", response_model=KPIOut)
def metrics():
    df = _get_active_dataframe(None)
    feats = account_features(df)

    # Compute risk scores for all accounts
    high_risk = []
    flagged_accounts = set()
    for _, r in feats.iterrows():
        s = score_account(r["account_id"], df)
        if s["risk_score"] >= 50:
            high_risk.append(s)
            flagged_accounts.add(r["account_id"])

    mule_candidates = [s for s in high_risk if s.get("features", {}).get("passthrough_ratio", 0) > 1]

    return {
        "total_transactions": int(len(df)),
        "suspicious_transactions": int(df["name_orig"].isin(flagged_accounts).sum()),
        "accounts_requiring_review": int(len(high_risk)),
        "candidate_mule_accounts": int(len(mule_candidates)),
        "suspicious_network_clusters": 0,
        "high_risk_alerts": int(len([s for s in high_risk if s["risk_score"] >= 75])),
    }
