import pandas as pd
import numpy as np


def account_features(df: pd.DataFrame) -> pd.DataFrame:
    """Compute behavioral features per account from a transaction frame."""
    df = df.copy()

    sent = (
        df.groupby("name_orig")
        .agg(
            outgoing_volume=("amount", "sum"),
            n_sent=("amount", "count"),
            unique_dest=("name_dest", "nunique"),
            avg_sent_amount=("amount", "mean"),
        )
        .reset_index()
    )

    recv = (
        df.groupby("name_dest")
        .agg(
            incoming_volume=("amount", "sum"),
            n_recv=("amount", "count"),
            unique_orig=("name_orig", "nunique"),
            avg_recv_amount=("amount", "mean"),
        )
        .reset_index()
    )

    feats = sent.merge(
        recv, left_on="name_orig", right_on="name_dest", how="outer"
    )
    feats = feats.fillna(0)
    feats = feats.rename(columns={"name_orig": "account_id"})
    feats["account_id"] = feats["account_id"].where(
        feats["account_id"] != 0, feats.get("name_dest", feats["account_id"])
    )

    feats["total_volume"] = feats["incoming_volume"] + feats["outgoing_volume"]
    feats["transaction_count"] = feats["n_sent"] + feats["n_recv"]

    # Pass-through ratio: how much of what comes in goes back out
    feats["passthrough_ratio"] = np.where(
        feats["incoming_volume"] > 0,
        feats["outgoing_volume"] / feats["incoming_volume"],
        0.0,
    )
    feats["passthrough_ratio"] = feats["passthrough_ratio"].clip(0, 5)

    # Cash-out rate
    if "type" in df.columns:
        cashout = (
            df[df["type"] == "CASH_OUT"]
            .groupby("name_orig")["amount"]
            .sum()
            .reset_index(name="cashout_volume")
        )
        feats = feats.merge(cashout, left_on="account_id", right_on="name_orig", how="left")
        feats["cashout_volume"] = feats["cashout_volume"].fillna(0)
        feats["cashout_rate"] = np.where(
            feats["outgoing_volume"] > 0,
            feats["cashout_volume"] / feats["outgoing_volume"],
            0.0,
        )
    else:
        feats["cashout_rate"] = 0.0

    # Burst score: transactions in a short step window relative to total
    feats["burst_score"] = np.where(
        feats["transaction_count"] > 0,
        feats["n_sent"] / feats["transaction_count"],
        0.0,
    )

    keep_cols = [
        "account_id",
        "incoming_volume",
        "outgoing_volume",
        "transaction_count",
        "unique_dest",
        "unique_orig",
        "passthrough_ratio",
        "cashout_rate",
        "burst_score",
        "total_volume",
    ]
    keep_cols = [c for c in keep_cols if c in feats.columns]
    return feats[keep_cols]
