import asyncio
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, Response
from fastapi.responses import JSONResponse
from sqlmodel import Session

from app.db import engine
from app.errors import register_error_handlers
from app.mail import run_worker
from app.routers import auth, faqs, tickets
from app.security import is_cross_origin, seed_staff


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    with Session(engine) as session:
        seed_staff(session)
    worker = asyncio.create_task(run_worker())
    yield
    worker.cancel()


app = FastAPI(lifespan=lifespan)
register_error_handlers(app)


# どのルートよりも先に、別オリジンからの状態変更を断る
@app.middleware("http")
async def block_cross_origin(
    request: Request, call_next: Callable[[Request], Awaitable[Response]]
) -> Response:
    if is_cross_origin(request):
        return JSONResponse({"error": "forbidden"}, status_code=403)
    return await call_next(request)


app.include_router(auth.router)
app.include_router(faqs.router)
app.include_router(tickets.router)
