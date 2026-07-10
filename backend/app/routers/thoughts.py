import random

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import SortStatus, Thought, User
from ..schemas import CorrectionRequest, DumpRequest, DumpResponse, ThoughtOut
from ..security import decrypt_text, encrypt_text, get_current_user
from ..services.sorter import sort_dump
from .areas import allowed_area_keys

router = APIRouter(prefix="/api/thoughts", tags=["thoughts"])


def _to_out(t: Thought) -> ThoughtOut:
    return ThoughtOut(
        id=t.id,
        text=decrypt_text(t.text_encrypted),
        gloss=decrypt_text(t.gloss_encrypted) if t.gloss_encrypted else None,
        life_area=t.life_area,
        thought_type=t.thought_type,
        confidence=t.confidence,
        sort_status=t.sort_status,
        source=t.source,
        position_seed=t.position_seed,
        created_at=t.created_at,
    )


@router.post("", response_model=DumpResponse, status_code=201)
def dump(
    body: DumpRequest,
    background: BackgroundTasks,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Store the dump instantly; splitting/classification happens in the background."""
    thought = Thought(
        user_id=user.id,
        text_encrypted=encrypt_text(body.text.strip()),
        source="voice" if body.source == "voice" else "text",
        position_seed=random.random(),
    )
    db.add(thought)
    db.commit()
    background.add_task(sort_dump, thought.id)
    return DumpResponse(thoughts=[_to_out(thought)])


@router.get("", response_model=list[ThoughtOut])
def list_thoughts(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(Thought)
        .where(Thought.user_id == user.id, Thought.released_at.is_(None))
        .order_by(Thought.created_at.desc())
    ).all()
    return [_to_out(t) for t in rows]


def _owned(thought_id: str, user: User, db: Session) -> Thought:
    thought = db.get(Thought, thought_id)
    if not thought or thought.user_id != user.id:
        raise HTTPException(status_code=404, detail="Thought not found")
    return thought


@router.patch("/{thought_id}", response_model=ThoughtOut)
def correct(
    thought_id: str,
    body: CorrectionRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    thought = _owned(thought_id, user, db)
    if body.life_area is not None:
        if body.life_area not in allowed_area_keys(user, db):
            raise HTTPException(status_code=422, detail="Unknown life area")
        thought.life_area = body.life_area
    if body.thought_type is not None:
        thought.thought_type = body.thought_type
    thought.sort_status = SortStatus.corrected
    thought.confidence = 1.0
    db.commit()
    return _to_out(thought)


@router.post("/{thought_id}/resort", response_model=ThoughtOut)
def resort(
    thought_id: str,
    background: BackgroundTasks,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Re-run split/classification on a thought (e.g. after a failed sort)."""
    thought = _owned(thought_id, user, db)
    thought.sort_status = SortStatus.pending
    db.commit()
    background.add_task(sort_dump, thought.id)
    return _to_out(thought)


@router.delete("/{thought_id}", status_code=204)
def delete_thought(
    thought_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.delete(_owned(thought_id, user, db))
    db.commit()
