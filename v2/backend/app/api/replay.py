from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select, update
from sqlalchemy.exc import OperationalError, ProgrammingError
from sqlalchemy.orm import Session

from app.api.access import require_operator
from app.db.session import get_db
from app.models.replay import ReplayCase, ReplayPayment
from app.schemas.replay import ReplayCaseOut, ReplayPaymentOut, ReplayRequest, ReplayResult, ReviewRequest
from app.services.replay import EVENTS_PER_REPLAY, replay_seed

router = APIRouter(tags=["Synthetic payment replay"])


def replay_db(db: Annotated[Session, Depends(get_db)]):
    try:
        yield db
    except (OperationalError, ProgrammingError) as error:
        db.rollback()
        raise HTTPException(503, "Replay storage is unavailable. Check PostgreSQL and migrations.") from error


ReplaySession = Annotated[Session, Depends(replay_db)]


@router.get("/payments", response_model=list[ReplayPaymentOut])
def list_payments(db: ReplaySession, limit: Annotated[int, Query(ge=1, le=100)] = 50):
    return db.scalars(
        select(ReplayPayment)
        .order_by(ReplayPayment.recorded_at.desc(), ReplayPayment.event_id)
        .limit(limit)
    ).all()


@router.post("/runs", response_model=ReplayResult, dependencies=[Depends(require_operator)])
def run_replay(payload: ReplayRequest, db: ReplaySession):
    created = replay_seed(db, payload.seed)
    return ReplayResult(created=created, duplicates=EVENTS_PER_REPLAY - created)


@router.put("/cases/{event_id}/review", response_model=ReplayCaseOut, dependencies=[Depends(require_operator)])
def review_case(event_id: str, payload: ReviewRequest, db: ReplaySession):
    case = db.scalars(
        update(ReplayCase)
        .where(ReplayCase.event_id == event_id, ReplayCase.decision.is_(None))
        .values(decision=payload.decision, notes=payload.notes, reviewed_at=func.now())
        .returning(ReplayCase)
    ).one_or_none()
    if case is None:
        case = db.get(ReplayCase, event_id)
        if case is None:
            raise HTTPException(404, "Replay case not found.")
        if (case.decision, case.notes) != (payload.decision, payload.notes):
            raise HTTPException(409, "This case already has a recorded decision.")
    result = ReplayCaseOut.model_validate(case)
    db.commit()
    return result
