# 仕様を出すためだけの、最小の FastAPI のアプリ
from fastapi import FastAPI
from pydantic import BaseModel


class Ticket(BaseModel):
    id: int
    subject: str


app = FastAPI()


@app.get("/tickets", response_model=list[Ticket], operation_id="list_tickets")
def list_tickets() -> list[Ticket]:
    return [Ticket(id=1, subject="ログインできない")]
