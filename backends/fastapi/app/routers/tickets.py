from collections.abc import Sequence

from fastapi import APIRouter
from sqlmodel import col, select

from app.db import SessionDep
from app.dependencies import TicketDep
from app.models import (
    Author,
    Message,
    MessageOut,
    NewReply,
    NewTicket,
    Status,
    Ticket,
    TicketDetail,
    TicketOut,
    TicketUpdate,
)

router = APIRouter(prefix="/tickets", tags=["tickets"])


@router.post("", status_code=201, response_model=TicketOut)
def create_ticket(new: NewTicket, session: SessionDep) -> Ticket:
    ticket = Ticket(subject=new.subject, customer_email=new.customer_email)
    ticket.messages.append(Message(author=Author.customer, body=new.body))
    session.add(ticket)
    session.commit()
    return ticket


@router.get("", response_model=list[TicketOut])
def list_tickets(session: SessionDep, status: Status | None = None) -> Sequence[Ticket]:
    query = select(Ticket).order_by(col(Ticket.created_at).desc(), col(Ticket.id).desc())
    if status:
        query = query.where(Ticket.status == status)
    return session.exec(query).all()


@router.get("/{ticket_id}", response_model=TicketDetail)
def read_ticket(ticket: TicketDep) -> Ticket:
    return ticket


@router.post("/{ticket_id}/messages", status_code=201, response_model=MessageOut)
def reply(ticket: TicketDep, new: NewReply, session: SessionDep) -> Message:
    message = Message(author=Author.staff, body=new.body)
    ticket.messages.append(message)
    ticket.status = Status.answered
    session.commit()
    return message


@router.patch("/{ticket_id}", response_model=TicketOut)
def update_ticket(ticket: TicketDep, update: TicketUpdate, session: SessionDep) -> Ticket:
    ticket.sqlmodel_update(update.model_dump(exclude_unset=True))
    session.commit()
    return ticket
