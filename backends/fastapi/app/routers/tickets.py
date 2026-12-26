from collections.abc import Sequence

from fastapi import APIRouter
from sqlmodel import col, or_, select

from app.db import SessionDep
from app.dependencies import CurrentUser, TicketDep
from app.errors import Invalid
from app.models import (
    Author,
    MailJob,
    Message,
    MessageOut,
    NewReply,
    NewTicket,
    Priority,
    Status,
    Ticket,
    TicketDetail,
    TicketOut,
    TicketUpdate,
    User,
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
def list_tickets(
    session: SessionDep,
    user: CurrentUser,
    status: Status | None = None,
    priority: Priority | None = None,
) -> Sequence[Ticket]:
    query = (
        select(Ticket)
        # 見えるのは、自分の担当と未担当だけ
        .where(or_(col(Ticket.assignee_id).is_(None), Ticket.assignee_id == user.id))
        .order_by(col(Ticket.created_at).desc(), col(Ticket.id).desc())
    )
    if status:
        query = query.where(Ticket.status == status)
    if priority:
        query = query.where(Ticket.priority == priority)
    return session.exec(query).all()


@router.get("/{ticket_id}", response_model=TicketDetail)
def read_ticket(ticket: TicketDep) -> Ticket:
    return ticket


@router.post("/{ticket_id}/messages", status_code=201, response_model=MessageOut)
def reply(ticket: TicketDep, new: NewReply, session: SessionDep) -> Message:
    message = Message(author=Author.staff, body=new.body)
    ticket.messages.append(message)
    ticket.status = Status.answered
    # 返信と同じトランザクションで積むので、片方だけが残ることはない
    session.add(MailJob(recipient=ticket.customer_email, subject=f"Re: {ticket.subject}", body=new.body))
    session.commit()
    return message


@router.patch("/{ticket_id}", response_model=TicketOut)
def update_ticket(ticket: TicketDep, update: TicketUpdate, session: SessionDep) -> Ticket:
    changes = update.model_dump(exclude_unset=True)
    if not changes:
        raise Invalid(["status", "priority", "assigneeId"])
    if update.assignee_id is not None and session.get(User, update.assignee_id) is None:
        raise Invalid(["assigneeId"])
    ticket.sqlmodel_update(changes)
    session.commit()
    return ticket
