from sqlalchemy import Column, Integer, String, Float, DateTime, Boolean, ForeignKey, Index, JSON
from sqlalchemy.sql import func

from app.db.base import Base


class Transaction(Base):
    __tablename__ = "transactions"

    id = Column(Integer, primary_key=True, index=True)
    step = Column(Integer, index=True)
    type = Column(String, index=True)
    amount = Column(Float)
    name_orig = Column(String, index=True)
    name_dest = Column(String, index=True)
    old_balance_org = Column(Float)
    new_balance_orig = Column(Float)
    old_balance_dest = Column(Float)
    new_balance_dest = Column(Float)
    is_fraud = Column(Boolean, default=False, index=True)
    is_flagged_fraud = Column(Boolean, default=False)
    risk_score = Column(Float, default=0.0, index=True)
    risk_category = Column(String, default="low")
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    __table_args__ = (
        Index("ix_transactions_orig_dest", "name_orig", "name_dest"),
        Index("ix_transactions_type_step", "type", "step"),
    )


class Account(Base):
    __tablename__ = "accounts"

    account_id = Column(String, primary_key=True, index=True)
    incoming_volume = Column(Float, default=0.0)
    outgoing_volume = Column(Float, default=0.0)
    transaction_count = Column(Integer, default=0)
    risk_score = Column(Float, default=0.0, index=True)
    degree = Column(Integer, default=0)
    activity_level = Column(String, default="low")
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class Alert(Base):
    __tablename__ = "alerts"

    id = Column(Integer, primary_key=True, index=True)
    alert_id = Column(String, unique=True, index=True)
    account_id = Column(String, index=True)
    transaction_id = Column(Integer, index=True, nullable=True)
    risk_score = Column(Float)
    category = Column(String, index=True)  # critical / high / medium / low
    evidence = Column(String)
    timestamp = Column(DateTime(timezone=True), server_default=func.now())
    investigation_status = Column(String, default="new")
    related_network = Column(String, default="[]")


class Investigation(Base):
    __tablename__ = "investigations"

    id = Column(Integer, primary_key=True, index=True)
    case_id = Column(String, unique=True, index=True)
    account_id = Column(String, index=True)
    status = Column(String, default="new")  # new / under_review / escalated / closed
    risk_score = Column(Float)
    notes = Column(String, default="")
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class Dataset(Base):
    __tablename__ = "datasets"

    id = Column(Integer, primary_key=True, index=True)
    dataset_id = Column(String, unique=True, index=True)
    filename = Column(String)
    original_filename = Column(String)
    row_count = Column(Integer, default=0)
    column_count = Column(Integer, default=0)
    invalid_row_count = Column(Integer, default=0)
    dataset_type = Column(String, default="paysim")  # paysim, creditcard, custom
    processing_status = Column(String, default="uploaded")  # uploaded / validating / processing / analyzing / ready / active / error
    is_active = Column(Boolean, default=False)
    schema_info = Column(String, default="{}")  # JSON string of column names/types
    validation_report = Column(String, default="{}")  # JSON string of validation results
    processing_errors = Column(String, default="[]")  # JSON string of error messages
    upload_timestamp = Column(DateTime(timezone=True), server_default=func.now())
    activated_at = Column(DateTime(timezone=True), nullable=True)
    file_path = Column(String, nullable=True)


class ActiveDataset(Base):
    __tablename__ = "active_dataset"

    id = Column(Integer, primary_key=True, index=True)
    dataset_id = Column(String, unique=True, index=True)
    set_at = Column(DateTime(timezone=True), server_default=func.now())


class DatasetRows(Base):
    __tablename__ = "dataset_rows"

    dataset_id = Column(String, ForeignKey("datasets.dataset_id", ondelete="CASCADE"), primary_key=True)
    rows = Column(JSON, nullable=False)
