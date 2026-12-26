from collections.abc import Sequence

from fastapi import APIRouter, HTTPException
from sqlmodel import col, select

from app.db import SessionDep
from app.models import Faq, FaqOut, FaqSummary

router = APIRouter(prefix="/faqs", tags=["faqs"])


@router.get("", response_model=list[FaqSummary])
def list_faqs(session: SessionDep) -> Sequence[Faq]:
    return session.exec(select(Faq).order_by(col(Faq.slug))).all()


@router.get("/{slug}", response_model=FaqOut)
def read_faq(slug: str, session: SessionDep) -> Faq:
    faq = session.get(Faq, slug)
    if faq is None:
        raise HTTPException(404)
    return faq
