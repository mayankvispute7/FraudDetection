import os
import joblib
import numpy as np
import pandas as pd

from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import (
    precision_score,
    recall_score,
    f1_score,
    roc_auc_score,
    average_precision_score,
    confusion_matrix,
)
from xgboost import XGBClassifier

from app.core.config import settings
from app.services.features import account_features

MODEL_DIR = os.path.join(settings.DATA_DIR, "ml")
os.makedirs(MODEL_DIR, exist_ok=True)

FEATURE_COLUMNS = [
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


def _label_accounts(df: pd.DataFrame) -> pd.DataFrame:
    """Label an account as risky if any of its transactions are fraud."""
    fraud_accounts = set(df[df["is_fraud"] == 1]["name_orig"].unique()) | set(
        df[df["is_fraud"] == 1]["name_dest"].unique()
    )
    df = df.copy()
    df["account_risky"] = df["name_orig"].apply(lambda a: 1 if a in fraud_accounts else 0)
    return df


def train_models(df: pd.DataFrame) -> dict:
    """Train and evaluate baseline models. Returns metrics dict."""
    df = _label_accounts(df)
    feats = account_features(df)
    feats = feats.rename(columns={"account_id": "name_orig"})

    # Merge features onto orig account of each transaction for training labels
    train = df.merge(feats, left_on="name_orig", right_on="name_orig", how="left")
    train = train.dropna(subset=FEATURE_COLUMNS)

    X = train[FEATURE_COLUMNS].fillna(0)
    y = train["account_risky"].astype(int)

    # Time-aware split: use step as temporal order if available
    if "step" in train.columns:
        train_idx = train["step"] <= train["step"].quantile(0.8)
        X_train, X_test = X[train_idx], X[~train_idx]
        y_train, y_test = y[train_idx], y[~train_idx]
    else:
        X_train, X_test, y_train, y_test = train_test_split(
            X, y, test_size=0.2, random_state=42, stratify=y
        )

    # Class imbalance: scale_pos_weight for XGBoost, class_weight for others
    neg = (y_train == 0).sum()
    pos = (y_train == 1).sum()
    spw = neg / max(pos, 1)

    models = {
        "logistic_regression": LogisticRegression(max_iter=1000, class_weight="balanced"),
        "random_forest": RandomForestClassifier(
            n_estimators=200, class_weight="balanced", random_state=42, n_jobs=-1
        ),
        "xgboost": XGBClassifier(
            n_estimators=200,
            max_depth=6,
            scale_pos_weight=spw,
            random_state=42,
            n_jobs=-1,
            eval_metric="aucpr",
        ),
    }

    scaler = StandardScaler()
    X_train_s = scaler.fit_transform(X_train)
    X_test_s = scaler.transform(X_test)

    results = {}
    best = None
    best_f1 = -1

    for name, model in models.items():
        if name == "logistic_regression":
            model.fit(X_train_s, y_train)
            probs = model.predict_proba(X_test_s)[:, 1]
            preds = (probs >= 0.5).astype(int)
        else:
            model.fit(X_train, y_train)
            probs = model.predict_proba(X_test)[:, 1]
            preds = (probs >= 0.5).astype(int)

        metrics = {
            "precision": float(precision_score(y_test, preds, zero_division=0)),
            "recall": float(recall_score(y_test, preds, zero_division=0)),
            "f1": float(f1_score(y_test, preds, zero_division=0)),
            "pr_auc": float(average_precision_score(y_test, probs)),
            "roc_auc": float(roc_auc_score(y_test, probs)),
            "confusion_matrix": confusion_matrix(y_test, preds).tolist(),
        }
        results[name] = metrics

        if metrics["f1"] > best_f1:
            best_f1 = metrics["f1"]
            best = name

    # Persist best model + scaler
    joblib.dump(models[best], os.path.join(MODEL_DIR, "best_model.pkl"))
    joblib.dump(scaler, os.path.join(MODEL_DIR, "scaler.pkl"))
    joblib.dump(FEATURE_COLUMNS, os.path.join(MODEL_DIR, "feature_columns.pkl"))

    return {"best_model": best, "results": results}


def _load_artifacts():
    model_path = os.path.join(MODEL_DIR, "best_model.pkl")
    scaler_path = os.path.join(MODEL_DIR, "scaler.pkl")
    feats_path = os.path.join(MODEL_DIR, "feature_columns.pkl")
    if not (os.path.exists(model_path) and os.path.exists(scaler_path)):
        return None, None, None
    model = joblib.load(model_path)
    scaler = joblib.load(scaler_path)
    feature_cols = joblib.load(feats_path)
    return model, scaler, feature_cols


def score_account(account_id: str, df: pd.DataFrame, G=None) -> dict:
    """Score a single account. Returns risk score (0-100) and category."""
    model, scaler, feature_cols = _load_artifacts()
    if model is None:
        # Heuristic fallback when no model trained
        feats = account_features(df)
        row = feats[feats["account_id"] == account_id]
        if row.empty:
            return {"risk_score": 0.0, "risk_category": "low", "features": {}}
        r = row.iloc[0]
        score = min(
            100,
            20 * r["passthrough_ratio"]
            + 20 * r["cashout_rate"]
            + 10 * min(r["burst_score"], 1)
            + 5 * min(r["transaction_count"] / 100, 1),
        )
        return {
            "risk_score": round(score, 1),
            "risk_category": _category(score),
            "features": r[FEATURE_COLUMNS].fillna(0).to_dict(),
        }

    feats = account_features(df)
    row = feats[feats["account_id"] == account_id]
    if row.empty:
        return {"risk_score": 0.0, "risk_category": "low", "features": {}}

    X = row[feature_cols].fillna(0)
    Xs = scaler.transform(X)
    prob = float(model.predict_proba(Xs)[:, 1][0])
    score = round(prob * 100, 1)
    return {
        "risk_score": score,
        "risk_category": _category(score),
        "features": X.iloc[0].to_dict(),
    }


def _category(score: float) -> str:
    if score >= 75:
        return "critical"
    if score >= 50:
        return "high"
    if score >= 25:
        return "medium"
    return "low"
