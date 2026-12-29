import os
import json
import uuid
import pandas as pd
from datetime import datetime
from sqlalchemy.orm import Session

from app.models.transaction import Dataset, ActiveDataset, Transaction, Account, Alert, Investigation
from app.core.config import settings
from app.services.ingestion import validate_schema, clean
from app.services.features import account_features
from app.services.graph import build_graph, graph_stats


DATASET_DIR = os.path.join(settings.DATA_DIR, "uploads")
os.makedirs(DATASET_DIR, exist_ok=True)


def save_uploaded_file(file_contents: bytes, filename: str) -> str:
    """Save an uploaded CSV file to disk and return the file path."""
    safe_name = f"{uuid.uuid4().hex}_{os.path.basename(filename)}"
    file_path = os.path.join(DATASET_DIR, safe_name)
    with open(file_path, "wb") as f:
        f.write(file_contents)
    return file_path


def validate_dataset(df: pd.DataFrame) -> dict:
    """Validate a dataset and return a validation report."""
    missing = validate_schema(df)
    total_rows = len(df)

    # Check for invalid amounts
    invalid_amounts = 0
    if "amount" in df.columns:
        invalid_amounts = int(df["amount"].isna().sum() + (df["amount"] < 0).sum())

    # Check for negative values in amount
    negative_amounts = 0
    if "amount" in df.columns:
        negative_amounts = int((df["amount"] < 0).sum())

    # Check for duplicate records
    duplicate_count = int(df.duplicated().sum())

    # Check for invalid fraud labels
    invalid_fraud_labels = 0
    if "isFraud" in df.columns:
        invalid_fraud_labels = int(df["isFraud"].isna().sum())
    elif "is_fraud" in df.columns:
        invalid_fraud_labels = int(df["is_fraud"].isna().sum())

    # Check for missing account identifiers
    missing_orig = 0
    missing_dest = 0
    if "nameOrig" in df.columns:
        missing_orig = int(df["nameOrig"].isna().sum())
    if "nameDest" in df.columns:
        missing_dest = int(df["nameDest"].isna().sum())

    # Check for unknown transaction types
    unknown_types = 0
    if "type" in df.columns:
        valid_types = {"CASH_OUT", "TRANSFER", "DEBIT", "PAYMENT", "CASH_IN"}
        unknown_types = int(~df["type"].isin(valid_types)).sum()

    empty_csv = total_rows == 0
    malformed = len(missing) > 0

    return {
        "total_rows": total_rows,
        "missing_columns": missing,
        "invalid_amounts": invalid_amounts,
        "negative_amounts": negative_amounts,
        "duplicate_records": duplicate_count,
        "invalid_fraud_labels": invalid_fraud_labels,
        "missing_name_orig": missing_orig,
        "missing_name_dest": missing_dest,
        "unknown_transaction_types": unknown_types,
        "empty_csv": empty_csv,
        "malformed": malformed,
        "is_valid": len(missing) == 0 and not empty_csv and not malformed,
    }


def list_datasets(db: Session) -> list:
    """List all uploaded datasets."""
    return db.query(Dataset).order_by(Dataset.upload_timestamp.desc()).all()


def get_dataset(db: Session, dataset_id: str):
    """Get a dataset by ID."""
    return db.query(Dataset).filter(Dataset.dataset_id == dataset_id).first()


def get_active_dataset(db: Session):
    """Get the currently active dataset."""
    active = db.query(ActiveDataset).first()
    if not active:
        return None
    return db.query(Dataset).filter(Dataset.dataset_id == active.dataset_id).first()


def activate_dataset(db: Session, dataset_id: str):
    """Activate a dataset (deactivate any previously active one)."""
    # Deactivate current
    current = db.query(ActiveDataset).first()
    if current:
        db.delete(current)

    # Mark the new one as active
    ds = get_dataset(db, dataset_id)
    if not ds:
        return None
    ds.is_active = True
    ds.activated_at = datetime.utcnow()
    ds.processing_status = "active"
    db.add(ds)

    active = ActiveDataset(dataset_id=dataset_id)
    db.add(active)
    db.commit()
    db.refresh(ds)
    return ds


def delete_dataset(db: Session, dataset_id: str):
    """Delete a dataset. If it's active, deactivate first."""
    ds = get_dataset(db, dataset_id)
    if not ds:
        return False

    was_active = ds.is_active

    # If active, clear the active dataset record
    if was_active:
        current = db.query(ActiveDataset).first()
        if current:
            db.delete(current)

    # Delete the file if it exists
    if ds.file_path and os.path.exists(ds.file_path):
        try:
            os.remove(ds.file_path)
        except OSError:
            pass

    db.delete(ds)
    db.commit()
    return True


def process_dataset(df: pd.DataFrame, validation_report: dict) -> dict:
    """Process a validated dataset: compute features, build graph, generate alerts."""
    # Clean the data
    cleaned = clean(df)

    # Compute account features
    feats = account_features(cleaned)

    # Build graph
    G = build_graph(cleaned)
    stats = graph_stats(G)

    return {
        "cleaned_rows": len(cleaned),
        "account_count": len(feats),
        "graph_nodes": G.number_of_nodes(),
        "graph_edges": G.number_of_edges(),
        "weak_components": stats["weak_components"],
        "density": stats["density"],
        "fraud_cases": int(cleaned["is_fraud"].sum()) if "is_fraud" in cleaned.columns else 0,
        "transaction_types": cleaned["type"].value_counts().to_dict() if "type" in cleaned.columns else {},
    }


def load_csv_file(file_path: str) -> pd.DataFrame:
    """Load a CSV file from disk."""
    return pd.read_csv(file_path)


# In-memory cache for the active dataframe (used when PostgreSQL is unavailable)
_active_df_cache = {"df": None, "dataset_id": None}


def set_active_df(df: pd.DataFrame, dataset_id: str):
    _active_df_cache["df"] = df
    _active_df_cache["dataset_id"] = dataset_id


def get_active_df():
    return _active_df_cache["df"], _active_df_cache["dataset_id"]
