# エラーの形を約束に合わせる。FastAPI の既定は {"detail": ...} と、検証の失敗の 422
from fastapi import FastAPI, Request, Response
from fastapi.exception_handlers import http_exception_handler
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

codes = {401: "unauthorized", 404: "not_found"}


class Invalid(Exception):
    def __init__(self, fields: list[str]) -> None:
        self.fields = fields


def invalid_response(fields: list[str]) -> JSONResponse:
    return JSONResponse({"error": "invalid", "fields": fields}, status_code=400)


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(HTTPException)
    async def on_http_error(request: Request, exc: HTTPException) -> Response:
        if exc.status_code in codes:
            return JSONResponse({"error": codes[exc.status_code]}, status_code=exc.status_code)
        return await http_exception_handler(request, exc)

    @app.exception_handler(RequestValidationError)
    async def on_validation_error(request: Request, exc: RequestValidationError) -> Response:
        locations = [error["loc"] for error in exc.errors()]
        # パスの値がおかしいときは、約束では「ない」
        if any(location[0] == "path" for location in locations):
            return JSONResponse({"error": "not_found"}, status_code=404)
        # ("body", "subject") のような場所の2番目が項目名。本文全体の不正では項目名がない
        names = [location[1] for location in locations if len(location) > 1]
        return invalid_response(list(dict.fromkeys(n for n in names if isinstance(n, str))))

    @app.exception_handler(Invalid)
    async def on_invalid(request: Request, exc: Invalid) -> Response:
        return invalid_response(exc.fields)
