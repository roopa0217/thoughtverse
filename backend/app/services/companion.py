from sqlalchemy.orm import Session

from ..ai.agent import agent
from ..models import User


def companion_reply(user: User, db: Session, messages: list[dict]) -> str:
    return agent.respond_to_chat(user, db, messages)
