"""Password hashing, JWT session cookies, and at-rest encryption of thought text."""
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt
from cryptography.fernet import Fernet, InvalidToken
from fastapi import Cookie, Depends, HTTPException
from sqlalchemy.orm import Session

from .config import get_settings
from .database import get_db
from .models import User

COOKIE_NAME = "thoughtverse_session"

_settings = get_settings()
# Dev convenience: generate ephemeral secrets when unset so first run works out of the
# box. Sessions/thoughts won't survive a restart until real values are in .env.
_jwt_secret = _settings.jwt_secret or Fernet.generate_key().decode()
_fernet = Fernet(
    _settings.thought_encryption_key.encode()
    if _settings.thought_encryption_key
    else Fernet.generate_key()
)


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(password: str, password_hash: str) -> bool:
    return bcrypt.checkpw(password.encode(), password_hash.encode())


def encrypt_text(text: str) -> str:
    return _fernet.encrypt(text.encode()).decode()


def decrypt_text(token: str) -> str:
    try:
        return _fernet.decrypt(token.encode()).decode()
    except InvalidToken:
        return "[unreadable — encryption key changed]"


def create_session_token(user_id: str) -> str:
    payload = {
        "sub": user_id,
        "exp": datetime.now(timezone.utc) + timedelta(hours=_settings.jwt_expires_hours),
    }
    return jwt.encode(payload, _jwt_secret, algorithm="HS256")


def session_max_age_seconds() -> int:
    return _settings.jwt_expires_hours * 60 * 60


def get_current_user(
    session: str | None = Cookie(default=None, alias=COOKIE_NAME),
    db: Session = Depends(get_db),
) -> User:
    if not session:
        raise HTTPException(status_code=401, detail="Not signed in")
    try:
        payload = jwt.decode(session, _jwt_secret, algorithms=["HS256"])
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Session expired")
    user = db.get(User, payload.get("sub"))
    if not user:
        raise HTTPException(status_code=401, detail="Account not found")
    return user
