# テーブル（SQLModel）と、API の入出力（Pydantic）の型
from datetime import UTC, datetime
from enum import StrEnum
from typing import Annotated

from pydantic import BaseModel, ConfigDict, EmailStr, StringConstraints, field_validator
from pydantic.alias_generators import to_camel
from sqlmodel import Field, Relationship, SQLModel


class Status(StrEnum):
    open = "open"
    answered = "answered"
    closed = "closed"


class Priority(StrEnum):
    low = "low"
    normal = "normal"
    high = "high"


class Author(StrEnum):
    customer = "customer"
    staff = "staff"


def now() -> str:
    return datetime.now(UTC).isoformat()


class Faq(SQLModel, table=True):
    slug: str = Field(primary_key=True)
    title: str
    body: str


class Ticket(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    subject: str
    customer_email: str
    status: Status = Status.open
    priority: Priority = Priority.normal
    created_at: str = Field(default_factory=now)
    messages: list["Message"] = Relationship(
        sa_relationship_kwargs={"order_by": "Message.created_at, Message.id"}
    )


class Message(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    # 親に append して保存するので、作るときは指定しない
    ticket_id: int | None = Field(default=None, foreign_key="ticket.id", nullable=False)
    author: Author
    body: str
    created_at: str = Field(default_factory=now)


# JSON のキーを camelCase にするのは約束のため
class Input(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel)


class Output(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, from_attributes=True, validate_by_name=True)


def text(max_length: int) -> StringConstraints:
    return StringConstraints(strip_whitespace=True, min_length=1, max_length=max_length)


Subject = Annotated[str, text(200)]
Body = Annotated[str, text(10_000)]


class NewTicket(Input):
    subject: Subject
    customer_email: EmailStr
    body: Body


class NewReply(Input):
    body: Body


class TicketUpdate(Input):
    status: Status | None = None
    priority: Priority | None = None

    # 省略はできるが、null は送れない（既定値には、この検証は走らない）
    @field_validator("status", "priority")
    @classmethod
    def not_null(cls, value: object) -> object:
        if value is None:
            raise ValueError("null は指定できない")
        return value


class FaqSummary(Output):
    slug: str
    title: str


class FaqOut(FaqSummary):
    body: str


class MessageOut(Output):
    id: int
    ticket_id: int
    author: Author
    body: str
    created_at: str


class TicketOut(Output):
    id: int
    subject: str
    customer_email: str
    status: Status
    priority: Priority
    created_at: str


class TicketDetail(TicketOut):
    messages: list[MessageOut]
