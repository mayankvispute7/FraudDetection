from sqlalchemy.orm import Session
from sqlalchemy import func, or_

from app.models.transaction import Transaction, Account
from app.schemas.transaction import TransactionOut


def get_transactions(db: Session, page: int = 1, page_size: int = 50,
                     search: str = None, tx_type: str = None,
                     risk_category: str = None, min_amount: float = None):
    q = db.query(Transaction)
    if search:
        q = q.filter(
            or_(
                Transaction.name_orig.ilike(f"%{search}%"),
                Transaction.name_dest.ilike(f"%{search}%"),
                Transaction.id.cast(str).ilike(f"%{search}%"),
            )
        )
    if tx_type:
        q = q.filter(Transaction.type == tx_type)
    if risk_category:
        q = q.filter(Transaction.risk_category == risk_category)
    if min_amount is not None:
        q = q.filter(Transaction.amount >= min_amount)

    total = q.count()
    items = q.order_by(Transaction.id.desc()).offset((page - 1) * page_size).limit(page_size).all()
    return items, total


def get_transaction(db: Session, tx_id: int):
    return db.query(Transaction).filter(Transaction.id == tx_id).first()


def get_account(db: Session, account_id: str):
    return db.query(Account).filter(Account.account_id == account_id).first()


def upsert_account(db: Session, account_id: str, incoming: float, outgoing: float,
                   count: int, risk_score: float, degree: int, activity: str):
    acct = get_account(db, account_id)
    if acct:
        acct.incoming_volume = incoming
        acct.outgoing_volume = outgoing
        acct.transaction_count = count
        acct.risk_score = risk_score
        acct.degree = degree
        acct.activity_level = activity
    else:
        acct = Account(
            account_id=account_id,
            incoming_volume=incoming,
            outgoing_volume=outgoing,
            transaction_count=count,
            risk_score=risk_score,
            degree=degree,
            activity_level=activity,
        )
        db.add(acct)
    db.commit()
    db.refresh(acct)
    return acct
