"""CS-161 (REQ-9) · every error is RFC 9457 problem+json.

- **Validation** (422): `{"type", "title", "status", "code": "validation_failed", "errors": [{"field", "reason"}]}`.
  `field` is the dotted location without the `body.` prefix (for example `label`, `query.limit`). `reason` is
  pydantic's message. The input value is never echoed.
- **Any other HTTPException** under `/api` that isn't the one canonical 404 (D-33): the same shape with its status.
- **OpenAPI:** the documented 422 schema is this problem, so the published contract matches what is served.
"""
from __future__ import annotations

from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

PROBLEM = "application/problem+json"
TITLES = {400: "Bad request", 401: "Sign in again", 403: "Not allowed", 409: "Conflict", 413: "Too large",
          415: "Unsupported media type", 422: "Check the highlighted fields", 429: "Too many requests"}


def problem(status: int, code: str | None = None, title: str | None = None, **extra) -> JSONResponse:
    body = {"type": "about:blank", "title": title or TITLES.get(status, "Request failed"), "status": status}
    if code:
        body["code"] = code
    return JSONResponse({**body, **extra}, status_code=status, media_type=PROBLEM,
                        headers={"Cache-Control": "no-store"})


def _field(loc) -> str:
    parts = [str(p) for p in loc]
    if parts and parts[0] == "body":
        parts = parts[1:]
    return ".".join(parts) or "body"


async def validation_problem(request, exc: RequestValidationError) -> JSONResponse:
    errors = [{"field": _field(e.get("loc", ())), "reason": str(e.get("msg", "invalid"))} for e in exc.errors()]
    return problem(422, "validation_failed", errors=errors)


def http_problem(status: int, detail, headers=None) -> JSONResponse:
    r = problem(status, title=detail if isinstance(detail, str) and detail else None)
    for k, v in (headers or {}).items():
        r.headers[k] = v
    return r


PROBLEM_SCHEMA = {
    "title": "Problem", "type": "object", "required": ["type", "title", "status"],
    "properties": {"type": {"type": "string"}, "title": {"type": "string"}, "status": {"type": "integer"},
                   "code": {"type": "string"},
                   "errors": {"type": "array", "items": {"type": "object", "required": ["field", "reason"],
                                                         "properties": {"field": {"type": "string"},
                                                                        "reason": {"type": "string"}}}}},
}


def patch_openapi(spec: dict) -> dict:
    """The documented 422 is the problem shape (FastAPI documents its own `HTTPValidationError`)."""
    schemas = spec.setdefault("components", {}).setdefault("schemas", {})
    schemas.pop("HTTPValidationError", None)
    schemas.pop("ValidationError", None)
    schemas["Problem"] = PROBLEM_SCHEMA
    for item in spec.get("paths", {}).values():
        for op in item.values():
            r = op.get("responses", {}).get("422") if isinstance(op, dict) else None
            if r is not None:
                r["description"] = "Validation error (RFC 9457)"
                r["content"] = {PROBLEM: {"schema": {"$ref": "#/components/schemas/Problem"}}}
    return spec
