import pandas as pd
import sys
import os

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from app.services.ingestion import validate_schema, clean


def test_validate_schema_missing_columns():
    df = pd.DataFrame({"step": [1], "type": ["CASH_OUT"]})
    missing = validate_schema(df)
    assert "amount" in missing
    assert "nameOrig" in missing


def test_clean_normalizes_columns():
    df = pd.DataFrame({
        "step": [1],
        "type": ["CASH_OUT"],
        "amount": [100.0],
        "nameOrig": ["C1"],
        "nameDest": ["C2"],
        "oldbalanceOrg": [1000.0],
        "newbalanceOrig": [900.0],
        "oldbalanceDest": [500.0],
        "newbalanceDest": [600.0],
        "isFraud": [1],
    })
    cleaned = clean(df)
    assert "name_orig" in cleaned.columns
    assert "is_fraud" in cleaned.columns
    assert cleaned["name_orig"].iloc[0] == "C1"


def test_clean_handles_missing_values():
    df = pd.DataFrame({
        "step": [1, 2],
        "type": ["CASH_OUT", None],
        "amount": [100.0, 200.0],
        "nameOrig": ["C1", "C2"],
        "nameDest": ["C2", "C3"],
        "oldbalanceOrg": [1000.0, None],
        "newbalanceOrig": [900.0, None],
        "oldbalanceDest": [500.0, None],
        "newbalanceDest": [600.0, None],
        "isFraud": [1, None],
    })
    cleaned = clean(df)
    # Both rows kept (nameOrig present); None values filled
    assert len(cleaned) == 2
    assert cleaned["type"].iloc[0] == "CASH_OUT"
    assert cleaned["type"].iloc[1] == "UNKNOWN"
    assert cleaned["is_fraud"].iloc[0] == 1
    assert cleaned["is_fraud"].iloc[1] == 0
