from typing import Annotated

from fastapi import Depends, HTTPException, Path
from fastapi.security import APIKeyCookie

from app.db import SessionDep
from app.models import Ticket, User
from app.security import session_user

# Cookie を読むだけ。中身が正しいかは自分で調べる。OpenAPI にも認証の方式として載る
session_cookie = APIKeyCookie(name="session", auto_error=False)


def current_user(token: Annotated[str | None, Depends(session_cookie)], session: SessionDep) -> User:
    user = session_user(session, token) if token else None
    if user is None:
        raise HTTPException(401)
    return user


CurrentUser = Annotated[User, Depends(current_user)]


# パスの ticket_id の問い合わせを返す。ない、または見えないときは 404
def find_ticket(
    ticket_id: Annotated[int, Path(gt=0, lt=2**63)], session: SessionDep, user: CurrentUser
) -> Ticket:
    ticket = session.get(Ticket, ticket_id)
    if ticket is None or ticket.assignee_id not in (None, user.id):
        raise HTTPException(404)
    return ticket


TicketDep = Annotated[Ticket, Depends(find_ticket)]
