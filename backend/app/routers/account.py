"""Privacy surface: export everything, delete everything."""
from fastapi import APIRouter, Depends, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Thought, User
from ..security import COOKIE_NAME, decrypt_text, get_current_user

router = APIRouter(prefix="/api/account", tags=["account"])


@router.get("/export")
def export_thoughts(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(Thought).where(Thought.user_id == user.id).order_by(Thought.created_at)
    ).all()
    return {
        "email": user.email,
        "exported_thoughts": [
            {
                "text": decrypt_text(t.text_encrypted),
                "gloss": decrypt_text(t.gloss_encrypted) if t.gloss_encrypted else None,
                "life_area": t.life_area,
                "thought_type": t.thought_type.value,
                "confidence": t.confidence,
                "source": t.source,
                "created_at": t.created_at.isoformat(),
            }
            for t in rows
        ],
    }


@router.delete("", status_code=204)
def delete_account(
    response: Response,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.delete(user)  # cascade removes all thoughts
    db.commit()
    response.delete_cookie(COOKIE_NAME)
