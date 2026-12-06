"""T8-C2 (REQ-31-34, Q-6, D-33): how two "not here" answers are compared. Only the value of `instance` (the path)
may differ; `strict=True` also requires the `instance` key itself to be present in both or neither."""

PROBLEM = "application/problem+json"
NONEXISTENT = "/api/v1/__nonexistent__"


def canonical(path: str) -> dict:
    return {"type": "about:blank", "title": "Not Found", "status": 404, "instance": path}


def shape(r, strict: bool = False) -> tuple:
    body = r.json() if r.content else None
    if isinstance(body, dict) and "instance" in body:
        body = {**body, "instance": "<path>"} if strict else {k: v for k, v in body.items() if k != "instance"}
    return r.status_code, r.headers.get("content-type"), body
