import os
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response

from app.db import SessionDep
from app.dependencies import CurrentUser, session_cookie
from app.models import Login, User, UserOut
from app.security import authenticate, end_session, session_seconds, start_session

router = APIRouter(tags=["auth"])

Token = Annotated[str | None, Depends(session_cookie)]


@router.post("/login", response_model=UserOut)
def login(form: Login, response: Response, session: SessionDep, old: Token) -> User:
    user = authenticate(session, form.email, form.password)
    if user is None or user.id is None:
        raise HTTPException(401)
    end_session(session, old)
    response.set_cookie(
        "session",
        start_session(session, user.id),
        max_age=session_seconds,
        httponly=True,
        samesite="lax",
        secure=os.environ.get("COOKIE_SECURE") == "1",
    )
    return user


@router.post("/logout", status_code=204)
def logout(response: Response, session: SessionDep, token: Token) -> None:
    end_session(session, token)
    response.delete_cookie("session")


@router.get("/me", response_model=UserOut)
def me(user: CurrentUser) -> User:
    return user
