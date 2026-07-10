"""Life areas: built-in suggestions plus the user's active/background areas."""
import re
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import BUILT_IN_LIFE_AREAS, User, UserAreaState, UserLifeArea
from ..schemas import AreaCreate, AreaOut, AreaSetupStatus, AreaUpdate
from ..security import get_current_user

router = APIRouter(prefix="/api/areas", tags=["areas"])


def _slugify(label: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", label.lower()).strip("_")[:32]


def allowed_area_keys(user: User, db: Session) -> set[str]:
    custom = db.scalars(select(UserLifeArea.key).where(UserLifeArea.user_id == user.id))
    all_keys = set(BUILT_IN_LIFE_AREAS) | set(custom)
    states = {
        state.key: state.active
        for state in db.scalars(select(UserAreaState).where(UserAreaState.user_id == user.id))
    }
    return {key for key in all_keys if states.get(key, True)}


def _area_states(user: User, db: Session) -> dict[str, bool]:
    return {
        state.key: state.active
        for state in db.scalars(select(UserAreaState).where(UserAreaState.user_id == user.id))
    }


def _all_area_keys(user: User, db: Session) -> set[str]:
    custom = db.scalars(select(UserLifeArea.key).where(UserLifeArea.user_id == user.id))
    return set(BUILT_IN_LIFE_AREAS) | set(custom)


def _set_area_active(user: User, db: Session, key: str, active: bool) -> UserAreaState:
    state = db.scalar(
        select(UserAreaState).where(UserAreaState.user_id == user.id, UserAreaState.key == key)
    )
    if state is None:
        state = UserAreaState(user_id=user.id, key=key)
        db.add(state)
    state.active = active
    state.archived_at = None if active else datetime.now(timezone.utc)
    state.updated_at = datetime.now(timezone.utc)
    return state


@router.get("", response_model=list[AreaOut])
def list_areas(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    states = _area_states(user, db)
    custom = db.scalars(
        select(UserLifeArea)
        .where(UserLifeArea.user_id == user.id)
        .order_by(UserLifeArea.created_at)
    ).all()
    return [
        *(
            AreaOut(key=k, label=v, builtin=True, active=states.get(k, True))
            for k, v in BUILT_IN_LIFE_AREAS.items()
        ),
        *(AreaOut(key=a.key, label=a.label, builtin=False, active=states.get(a.key, True)) for a in custom),
    ]


@router.get("/setup", response_model=AreaSetupStatus)
def area_setup_status(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    configured = db.scalar(
        select(UserAreaState.id).where(UserAreaState.user_id == user.id).limit(1)
    )
    return AreaSetupStatus(configured=configured is not None)


@router.post("", response_model=AreaOut, status_code=201)
def create_area(
    body: AreaCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    label = body.label.strip()
    key = _slugify(label)
    if not key:
        raise HTTPException(status_code=422, detail="Give the area a name with some letters in it")
    if key in BUILT_IN_LIFE_AREAS:
        raise HTTPException(status_code=409, detail="That name is already a default area")
    existing = db.scalar(
        select(UserLifeArea).where(UserLifeArea.user_id == user.id, UserLifeArea.key == key)
    )
    if existing is not None:
        _set_area_active(user, db, key, True)
        db.commit()
        return AreaOut(key=existing.key, label=existing.label, builtin=False, active=True)
    area = UserLifeArea(user_id=user.id, key=key, label=label)
    db.add(area)
    _set_area_active(user, db, key, True)
    db.commit()
    return AreaOut(key=area.key, label=area.label, builtin=False, active=True)


@router.patch("/{key}", response_model=AreaOut)
def update_area(
    key: str,
    body: AreaUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if key not in _all_area_keys(user, db):
        raise HTTPException(status_code=404, detail="Area not found")
    _set_area_active(user, db, key, body.active)
    db.commit()
    label = BUILT_IN_LIFE_AREAS.get(key)
    builtin = label is not None
    if label is None:
        area = db.scalar(
            select(UserLifeArea).where(UserLifeArea.user_id == user.id, UserLifeArea.key == key)
        )
        if area is None:
            raise HTTPException(status_code=404, detail="Area not found")
        label = area.label
    return AreaOut(key=key, label=label, builtin=builtin, active=body.active)


@router.delete("/{key}", status_code=204)
def delete_area(
    key: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Move a custom area out of the main cloud; thoughts remain retrievable as memory."""
    if key in BUILT_IN_LIFE_AREAS:
        raise HTTPException(status_code=422, detail="Built-in areas can't be removed")
    area = db.scalar(
        select(UserLifeArea).where(UserLifeArea.user_id == user.id, UserLifeArea.key == key)
    )
    if not area:
        raise HTTPException(status_code=404, detail="Area not found")
    _set_area_active(user, db, key, False)
    db.commit()
