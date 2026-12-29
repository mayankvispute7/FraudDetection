from secrets import compare_digest
from typing import Annotated

from fastapi import Header, HTTPException, Request

from app.core.config import settings

OperatorHeader = Annotated[str | None, Header(alias="X-Operator-Token")]


def require_operator(token: OperatorHeader = None) -> None:
    configured = settings.OPERATOR_TOKEN
    expected = configured.get_secret_value() if configured else ""
    if not expected:
        raise HTTPException(403, "Operator actions are disabled on this deployment.")
    if not token or not compare_digest(token.encode(), expected.encode()):
        raise HTTPException(401, "A valid operator token is required.")


def protect_preview_writes(request: Request, token: OperatorHeader = None) -> None:
    if settings.PUBLIC_PREVIEW and request.method not in {"GET", "HEAD", "OPTIONS"}:
        require_operator(token)
