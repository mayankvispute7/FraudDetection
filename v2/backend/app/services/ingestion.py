import os
import pandas as pd

from app.core.config import settings


REQUIRED_COLUMNS = [
    "step",
    "type",
    "amount",
    "nameOrig",
    "nameDest",
    "oldbalanceOrg",
    "newbalanceOrig",
    "oldbalanceDest",
    "newbalanceDest",
    "isFraud",
]


def validate_schema(df: pd.DataFrame) -> list:
    """Return list of missing required columns."""
    missing = [c for c in REQUIRED_COLUMNS if c not in df.columns]
    return missing


def clean(df: pd.DataFrame) -> pd.DataFrame:
    """Normalize column names and handle missing values."""
    df = df.copy()
    # Rename PaySim columns to snake_case
    rename_map = {
        "nameOrig": "name_orig",
        "nameDest": "name_dest",
        "oldbalanceOrg": "old_balance_org",
        "newbalanceOrig": "new_balance_orig",
        "oldbalanceDest": "old_balance_dest",
        "newbalanceDest": "new_balance_dest",
        "isFraud": "is_fraud",
    }
    df = df.rename(columns=rename_map)

    # Drop rows missing essential identifiers or amount
    df = df.dropna(subset=["name_orig", "name_dest", "amount", "step"])

    # Fill numeric missing with 0
    num_cols = [
        "amount", "old_balance_org", "new_balance_orig",
        "old_balance_dest", "new_balance_dest",
    ]
    for c in num_cols:
        if c in df.columns:
            df[c] = pd.to_numeric(df[c], errors="coerce").fillna(0.0)

    if "is_fraud" in df.columns:
        df["is_fraud"] = df["is_fraud"].fillna(0).astype(int)

    df["type"] = df["type"].fillna("UNKNOWN").astype(str)
    df["step"] = pd.to_numeric(df["step"], errors="coerce").fillna(0).astype(int)

    return df.reset_index(drop=True)


def load_csv(path: str) -> pd.DataFrame:
    """Load and validate a PaySim CSV file."""
    if not os.path.exists(path):
        raise FileNotFoundError(f"Dataset not found: {path}")

    df = pd.read_csv(path)
    missing = validate_schema(df)
    if missing:
        raise ValueError(f"Missing required columns: {missing}")

    df = clean(df)
    return df
