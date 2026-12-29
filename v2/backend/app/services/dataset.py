import io
import os
from datetime import datetime, timezone

import numpy as np
import pandas as pd
from sqlalchemy import delete, select, text, update
from sqlalchemy.orm import Session

from app.models.transaction import ActiveDataset, Dataset, DatasetRows
from app.services.graph import build_graph, graph_stats
from app.services.ingestion import REQUIRED_COLUMNS, clean, validate_schema

MAX_CSV_BYTES = 4 * 1024 * 1024
MAX_CSV_ROWS = 5_000
TYPES = {"CASH_OUT", "TRANSFER", "DEBIT", "PAYMENT", "CASH_IN"}
AMOUNT_COLUMNS = ["amount", "oldbalanceOrg", "newbalanceOrig", "oldbalanceDest", "newbalanceDest"]
ACCOUNT_COLUMNS = ["nameOrig", "nameDest"]


def parse_dataset(contents: bytes) -> tuple[pd.DataFrame, dict]:
    try:
        df = pd.read_csv(
            io.BytesIO(contents),
            dtype={column: str for column in ACCOUNT_COLUMNS},
            keep_default_na=False,
            nrows=MAX_CSV_ROWS + 1,
        )
    except (UnicodeError, pd.errors.ParserError, pd.errors.EmptyDataError) as error:
        raise ValueError("Choose a readable UTF-8 CSV with a header row.") from error

    missing = validate_schema(df)
    if missing:
        raise ValueError(f"Missing required CSV columns: {', '.join(missing)}.")
    if df.empty or len(df) > MAX_CSV_ROWS:
        raise ValueError(f"The CSV must contain between 1 and {MAX_CSV_ROWS:,} transaction rows.")

    df = df[REQUIRED_COLUMNS].copy()
    for column in ACCOUNT_COLUMNS:
        df[column] = df[column].str.strip()
        invalid = df[column].eq("") | df[column].str.contains(r"[/\\\x00]", regex=True)
        if invalid.any() or df[column].str.len().gt(120).any():
            raise ValueError(f"{column} must contain account IDs of 1–120 characters without slashes.")
    df["type"] = df["type"].astype(str).str.strip().str.upper()
    if not df["type"].isin(TYPES).all():
        raise ValueError("Type must be CASH_IN, CASH_OUT, DEBIT, PAYMENT, or TRANSFER.")
    for column in [*AMOUNT_COLUMNS, "step", "isFraud"]:
        values = pd.to_numeric(df[column], errors="coerce")
        if not bool(np.isfinite(values).all()):
            raise ValueError(f"{column} must contain finite numbers.")
        df[column] = values
    if df["amount"].lt(0).any() or df["step"].lt(0).any() or df["step"].mod(1).ne(0).any() or df["step"].gt(2_147_483_647).any():
        raise ValueError("Amounts must be nonnegative and step must be a nonnegative whole number.")
    if not df["isFraud"].isin([0, 1]).all():
        raise ValueError("isFraud must be 0 or 1.")

    return clean(df), {
        "total_rows": len(df),
        "duplicate_records": int(df.duplicated().sum()),
        "is_valid": True,
    }


def list_datasets(db: Session) -> list[Dataset]:
    return list(db.scalars(select(Dataset).order_by(Dataset.upload_timestamp.desc(), Dataset.id.desc())))


def get_dataset(db: Session, dataset_id: str) -> Dataset | None:
    return db.scalar(select(Dataset).where(Dataset.dataset_id == dataset_id))


def active_dataset_id(db: Session) -> str | None:
    return db.scalar(select(ActiveDataset.dataset_id).order_by(ActiveDataset.id.desc()).limit(1))


def read_active_dataset(db: Session) -> pd.DataFrame | None:
    result = db.execute(
        select(Dataset, DatasetRows.rows)
        .join(ActiveDataset, ActiveDataset.dataset_id == Dataset.dataset_id)
        .outerjoin(DatasetRows, DatasetRows.dataset_id == Dataset.dataset_id)
        .order_by(ActiveDataset.id.desc())
        .limit(1)
    ).first()
    if result is None:
        return None
    dataset, rows = result
    if rows is not None:
        return pd.DataFrame(rows)
    if dataset.file_path and os.path.isfile(dataset.file_path):
        return clean(pd.read_csv(dataset.file_path, dtype={column: str for column in ACCOUNT_COLUMNS}))
    raise FileNotFoundError("The active dataset has no stored rows.")


def lock_dataset_selection(db: Session) -> None:
    db.execute(text("LOCK TABLE active_dataset IN SHARE ROW EXCLUSIVE MODE"))


def select_dataset(db: Session, dataset: Dataset) -> None:
    db.execute(update(Dataset).where(Dataset.is_active.is_(True)).values(is_active=False, processing_status="ready"))
    db.execute(delete(ActiveDataset))
    dataset.is_active = True
    dataset.processing_status = "active"
    dataset.activated_at = datetime.now(timezone.utc)
    db.add(ActiveDataset(dataset_id=dataset.dataset_id))


def delete_dataset(db: Session, dataset: Dataset) -> None:
    db.execute(delete(ActiveDataset).where(ActiveDataset.dataset_id == dataset.dataset_id))
    db.delete(dataset)


def process_dataset(df: pd.DataFrame) -> dict:
    stats = graph_stats(build_graph(df))
    return {
        "cleaned_rows": len(df),
        "account_count": stats["node_count"],
        "graph_nodes": stats["node_count"],
        "graph_edges": stats["edge_count"],
        "weak_components": stats["weak_components"],
        "density": stats["density"],
        "fraud_cases": int(df["is_fraud"].sum()),
        "transaction_types": df["type"].value_counts().to_dict(),
    }
