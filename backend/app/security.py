from datetime import datetime, timedelta, timezone
import bcrypt
import jwt
from fastapi import Request, Response
from .config import JWT_SECRET, JWT_EXPIRES_MINUTES, COOKIE_NAME, IS_PROD

BCRYPT_COST = 12
DUMMY_HASH = bcrypt.hashpw(b"no-existe", bcrypt.gensalt(rounds=BCRYPT_COST)).decode()

def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt(rounds=BCRYPT_COST)).decode()

def verify_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except Exception:
        return False

def create_token(user_id: int) -> str:
    now = datetime.now(timezone.utc)
    payload = {"sub": str(user_id), "iat": int(now.timestamp()), "exp": int((now + timedelta(minutes=JWT_EXPIRES_MINUTES)).timestamp())}
    return jwt.encode(payload, JWT_SECRET, algorithm="HS256")

def decode_token(token: str) -> dict:
    return jwt.decode(token, JWT_SECRET, algorithms=["HS256"])

def cookie_options() -> dict:
    return {
        "key": COOKIE_NAME,
        "httponly": True,
        "samesite": "strict",
        "secure": IS_PROD,
        "max_age": JWT_EXPIRES_MINUTES * 60,
        "path": "/",
    }

def set_session_cookie(response: Response, user_id: int) -> None:
    response.set_cookie(value=create_token(user_id), **cookie_options())

def clear_session_cookie(response: Response) -> None:
    opts = cookie_options().copy()
    opts.pop("max_age", None)
    response.delete_cookie(key=opts.pop("key"), **opts)

def get_token(request: Request) -> str | None:
    return request.cookies.get(COOKIE_NAME)
