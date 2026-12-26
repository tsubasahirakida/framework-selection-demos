# パスワードとセッションの扱い、別オリジンの判定
import hashlib
import secrets
import time
from urllib.parse import urlsplit

from fastapi import Request
from pwdlib import PasswordHash
from sqlmodel import Session, select

from app.models import LoginSession, User

session_seconds = 8 * 60 * 60
password_hash = PasswordHash.recommended()
# いないメールでもハッシュの計算を1回動かして、応答の時間に差が出にくくする
dummy_hash = password_hash.hash("dummy")


def seed_staff(session: Session) -> None:
    for email, password in [("alice@example.com", "alice-password"), ("bob@example.com", "bob-password")]:
        if session.exec(select(User).where(User.email == email)).first() is None:
            session.add(User(email=email, password_hash=password_hash.hash(password)))
    session.commit()


def authenticate(session: Session, email: str, password: str) -> User | None:
    user = session.exec(select(User).where(User.email == email)).first()
    matched = password_hash.verify(password, user.password_hash if user else dummy_hash)
    return user if matched else None


# DB にはトークンそのものではなく、ハッシュを持つ
def digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def start_session(session: Session, user_id: int) -> str:
    token = secrets.token_urlsafe(32)
    expires_at = int(time.time()) + session_seconds
    session.add(LoginSession(token_hash=digest(token), user_id=user_id, expires_at=expires_at))
    session.commit()
    return token


def end_session(session: Session, token: str | None) -> None:
    row = session.get(LoginSession, digest(token)) if token else None
    if row:
        session.delete(row)
        session.commit()


def session_user(session: Session, token: str) -> User | None:
    row = session.get(LoginSession, digest(token))
    if row is None or row.expires_at <= time.time():
        return None
    return session.get(User, row.user_id)


# 別オリジンから来た状態変更か（CSRF 対策）
def is_cross_origin(request: Request) -> bool:
    if request.method in ("GET", "HEAD", "OPTIONS"):
        return False
    site = request.headers.get("sec-fetch-site")
    if site:
        return site not in ("same-origin", "none")
    origin = request.headers.get("origin")
    if not origin:
        return False
    return urlsplit(origin).netloc != request.headers.get("host")
