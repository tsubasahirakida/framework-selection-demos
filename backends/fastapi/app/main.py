from fastapi import FastAPI

from app.errors import register_error_handlers
from app.routers import faqs, tickets

app = FastAPI()
register_error_handlers(app)
app.include_router(faqs.router)
app.include_router(tickets.router)
