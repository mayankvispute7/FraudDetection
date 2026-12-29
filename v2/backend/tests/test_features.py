import pandas as pd
import sys
import os

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from app.services.features import account_features


def test_account_features_columns():
    df = pd.DataFrame({
        "step": [1, 1, 2],
        "type": ["CASH_OUT", "TRANSFER", "CASH_OUT"],
        "amount": [100.0, 200.0, 50.0],
        "name_orig": ["C1", "C1", "C2"],
        "name_dest": ["C2", "C3", "C1"],
        "old_balance_org": [1000.0, 1000.0, 500.0],
        "new_balance_orig": [900.0, 800.0, 450.0],
        "old_balance_dest": [0.0, 0.0, 0.0],
        "new_balance_dest": [100.0, 200.0, 50.0],
        "is_fraud": [0, 0, 1],
    })
    feats = account_features(df)
    assert "account_id" in feats.columns
    assert "incoming_volume" in feats.columns
    assert "outgoing_volume" in feats.columns
    assert "passthrough_ratio" in feats.columns
    assert "cashout_rate" in feats.columns
