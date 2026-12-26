from typing import Annotated

from fastapi import Depends, HTTPException, Path

from app.db import SessionDep
from app.models import Ticket


# パスの ticket_id の問い合わせを返す。ないときは 404
def find_ticket(ticket_id: Annotated[int, Path(gt=0, lt=2**63)], session: SessionDep) -> Ticket:
    ticket = session.get(Ticket, ticket_id)
    if ticket is None:
        raise HTTPException(404)
    return ticket


TicketDep = Annotated[Ticket, Depends(find_ticket)]
