"""Passwords and login tokens. This file does not touch the database."""

import logging
import os
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional

import bcrypt
import jwt

logger = logging.getLogger(__name__)

TOKEN_DAYS = 7
ALGORITHM = "HS256"

# The secret signs the login tokens. In production it comes from the SECRET_KEY
# environment variable. Without one we make a random secret, which works for local
# development, but everyone gets logged out whenever the server restarts.
SECRET_KEY = os.getenv("SECRET_KEY")
if not SECRET_KEY:
    SECRET_KEY = secrets.token_urlsafe(32)
    logger.warning("SECRET_KEY is not set, using a random one. Logins reset on restart.")


def hash_password(password: str) -> str:
    """Turn a password into a salted bcrypt hash. The password itself is never saved."""
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except ValueError:
        return False


def create_token(user_id: int, days: int = TOKEN_DAYS) -> str:
    expires = datetime.now(timezone.utc) + timedelta(days=days)
    return jwt.encode({"sub": str(user_id), "exp": expires}, SECRET_KEY, algorithm=ALGORITHM)


def read_token(token: str) -> Optional[int]:
    """Return the user id inside a valid token, or None if it is bad or expired."""
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        return int(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        return None
