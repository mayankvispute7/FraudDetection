from sqlalchemy.orm import Session

from app.models.transaction import Investigation


def list_investigations(db: Session, page: int = 1, page_size: int = 50):
    q = db.query(Investigation).order_by(Investigation.updated_at.desc())
    total = q.count()
    items = q.offset((page - 1) * page_size).limit(page_size).all()
    return items, total


def get_investigation(db: Session, case_id: str):
    return db.query(Investigation).filter(Investigation.case_id == case_id).first()


def create_or_update(db: Session, account_id: str, status: str = None,
                     risk_score: float = None, notes: str = None):
    inv = db.query(Investigation).filter(Investigation.account_id == account_id).first()
    if not inv:
        from uuid import uuid4
        inv = Investigation(
            case_id=f"CASE-{str(uuid4())[:8]}",
            account_id=account_id,
            status=status or "new",
            risk_score=risk_score or 0.0,
            notes=notes or "",
        )
        db.add(inv)
    else:
        if status is not None:
            inv.status = status
        if risk_score is not None:
            inv.risk_score = risk_score
        if notes is not None:
            inv.notes = notes
    db.commit()
    db.refresh(inv)
    return inv
