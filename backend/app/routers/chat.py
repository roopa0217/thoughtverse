from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import User
from ..schemas import ChatRequest, ChatResponse
from ..security import get_current_user
from ..services.companion import companion_reply

router = APIRouter(prefix="/api/chat", tags=["chat"])


@router.post("", response_model=ChatResponse)
def chat(
    body: ChatRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """One companion turn. Conversation state lives in the client; nothing is stored."""
    try:
        reply = companion_reply(user, db, [m.model_dump() for m in body.messages])
    except Exception:
        raise HTTPException(
            status_code=502, detail="The companion is unreachable right now — try again shortly."
        )
    if not reply:
        raise HTTPException(status_code=502, detail="The companion returned an empty reply.")
    return ChatResponse(reply=reply)
