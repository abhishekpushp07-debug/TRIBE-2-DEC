"""Safety staff routes (Tribe 19 P3a-1, CS-135; REQ-138-REQ-141, REQ-148; D-72, D-74), under `/api/v1/safety`:

    GET    /staff/me                 the caller's grant (role, lanes, scope)
    GET    /queues                   per queue: open, oldest age, due within 1 h, past due (counts only)
    POST   /claims                   claim the next case (the most severe lane first, then the earliest due)
    POST   /claims/{case_id}/renew   renew my live claim for another 15 minutes
    DELETE /claims/{case_id}         release my live claim
    GET    /cases/{case_id}          the audited case read, for the live claimant only (note count, no note text)
    POST   /cases/{case_id}/evidence the purpose-coded, audited evidence read (T20 P1): the reporters' notes

Every route is behind `safety.console` (on in preview, off in production) and a live `safety_staff` grant, read on
every request. Both gates run before the body is read, and each refusal is the canonical 404, byte-identical to an
unknown route (REQ-139). That covers a signed-out caller, a member without a grant, someone else's claim and an
unknown case alike, so none of them is an oracle.
"""
from __future__ import annotations

from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import JSONResponse, Response
from fastapi.encoders import jsonable_encoder
from pydantic import BaseModel

from modules.identity.actor import IdentityRoute, actor_context
from modules.identity.routes import NO_STORE, _actor_scope, db
from modules.platform_api import idempotency
from modules.platform_api import budgets
from modules.platform_flags.guard import FlagOff, flag_gate, problem_404, require_flag

from . import actions, appeal_decisions, cases, staff

KEY = "safety.console"


async def _staff(request: Request) -> None:
    a = await actor_context(request)
    g = await staff.live_grant(db(), a.account_id if a.authenticated else None)
    if g is None:
        raise FlagOff(KEY)  # the canonical 404: not staff looks exactly like no such route
    request.state.staff = g


_staff.__name__ = "require_staff[safety.console]"


async def _key_gate(request: Request) -> bool:
    """T11 key handling only for an on-flag live staff caller; everyone else reaches the canonical 404 (REQ-139)."""
    try:
        await require_flag(KEY)(request)
        await _staff(request)
    except (FlagOff, HTTPException):
        return False
    return True
router = APIRouter(prefix="/api/v1/safety", route_class=IdentityRoute, tags=["safety-staff"],
                   dependencies=[Depends(require_flag(KEY)), Depends(flag_gate(_staff))])


def _ok(body, status: int = 200) -> JSONResponse:
    return JSONResponse(jsonable_encoder(body), status_code=status, headers=NO_STORE)


def _404(request: Request) -> JSONResponse:
    return problem_404(request.url.path)  # the same bytes as an unknown route


class StaffMe(BaseModel):
    role: str
    lanes: list[str]
    scope: str


class Queue(BaseModel):
    open: int
    oldest_age_s: int | None
    due_within_1h: int
    past_due: int
    escalated_p50: int = 0  # T20 P3a-2 (REQ-178): open cases past 50% of their clock (the console banner)
    escalated_p80: int = 0


class Queues(BaseModel):
    queues: dict[str, Queue]


class ClaimHold(BaseModel):
    fence: int
    until: datetime


class Claim(BaseModel):
    case_id: str
    severity: str
    due_at: datetime
    rev: int
    claim: ClaimHold


class ClaimNext(BaseModel):
    claim: Claim | None


class Due(BaseModel):
    category: str
    received_at: datetime
    due_at: datetime


class Note(BaseModel):
    category: str
    note: str
    received_at: datetime


class CaseSubject(BaseModel):
    fields: dict
    profile_rev: int  # T19 P3a-R2 (D-79): send it back as `expected_profile_rev`


class Vocab(BaseModel):
    """T19 P3a-R2 (D-79): the console's choices, from `safety/policy.py` (actions filtered by the caller's role)."""
    reason_codes: list[str]
    actions: list[str]
    clearable_fields: list[str]
    escalate_lanes: list[str]
    restrict_capabilities: list[str] = []  # T21 P1 (REQ-190): additive
    restrict_durations: list[str] = []
    action_reasons: dict[str, list[str]] = {}  # T21 P4c (D-109): additive, the reasons each action allows


class LegalCase(BaseModel):  # T20 P3a-1 (REQ-176, REQ-181): no reference here (it is legal evidence)
    authority: str
    instruction: str
    verification: str
    state: str  # received | applied | released
    received_at: datetime
    received_at_ist: str


class LegalInstruction(BaseModel):  # T20 P3a-1 (REQ-180): purpose `legal` evidence only
    authority: str
    reference: str
    received_at: datetime
    verification: str
    verifier: str
    instruction: str
    state: str


class ActiveRestriction(BaseModel):  # T21 P4a (REQ-198): IDs, capabilities and until only
    restriction_id: str
    capabilities: list[str]
    until: datetime


class Case(BaseModel):
    case_id: str
    state: str
    severity: str
    due_at: datetime
    rev: int
    report_count: int
    categories: dict[str, int]
    dues: list[Due]
    notes: list[Note]  # T20 P1 (REQ-161): always empty; kept for N-1 clients. The text is behind /evidence
    note_count: int
    first_received_at: datetime | None
    policy: str | None
    claim: ClaimHold
    subject: CaseSubject
    vocab: Vocab
    due_at_ist: str | None = None  # T20 P3a-1 (REQ-181): display only; every clock is UTC
    legal: LegalCase | None = None
    restrictions: list[ActiveRestriction] = []  # T21 P4a (REQ-198): the subject's active ones, for the lead's Lift


@router.get("/staff/me", response_model=StaffMe)
async def me(request: Request):
    g = request.state.staff
    return _ok({"role": g["role"], "lanes": g["lanes"], "scope": g["scope"]})


@router.get("/queues", response_model=Queues)
async def queues(request: Request):
    return _ok({"queues": await cases.queues(db())})


@router.post("/claims", response_model=ClaimNext)
async def claim_next(request: Request):
    return _ok({"claim": await staff.claim_next(db(), request.state.staff)})


@router.post("/claims/{case_id}/renew", response_model=Claim)
async def renew(case_id: str, request: Request):
    c = await staff.renew(db(), request.state.staff["_id"], case_id)
    if c is None:
        return _404(request)
    return _ok(c)


@router.delete("/claims/{case_id}", status_code=204)
async def release(case_id: str, request: Request):
    if not await staff.release(db(), request.state.staff["_id"], case_id):
        return _404(request)
    return Response(status_code=204, headers=NO_STORE)


@router.get("/cases/{case_id}", response_model=Case)
async def read_case(case_id: str, request: Request):
    c = await staff.read_case(db(), request.state.staff, case_id)
    if c is None:
        return _404(request)
    return _ok(c)


class EvidenceIn(BaseModel):
    purpose: str  # review, appeal_review or legal; anything else is the canonical 404 (REQ-160)


class Evidence(BaseModel):
    case_id: str
    purpose: str
    kinds: list[str]
    notes: list[Note]
    instruction: LegalInstruction | None = None  # T20 P3a-1: a legal case's instruction, purpose `legal` only


@router.post("/cases/{case_id}/evidence", response_model=Evidence)
async def read_evidence(case_id: str, body: EvidenceIn, request: Request):
    """T20 P1 (REQ-162, REQ-164): decided live for this purpose; one access row before any content."""
    e = await staff.read_evidence(db(), request.state.staff, case_id, body.purpose)
    if e is None:
        return _404(request)
    return _ok(e)


class ActionIn(BaseModel):
    action: str
    reason_code: str
    note: str | None = None
    expected_rev: int
    expected_profile_rev: int
    fields: list[str] | None = None  # clear_fields: headline, pronouns, display_name
    lane: str | None = None  # escalate: L or S0
    capabilities: list[str] | None = None  # T21 P1 restrict_account: keys from vocab.restrict_capabilities
    duration: str | None = None  # T21 P1 restrict_account: 24h | 7d | 30d


class ActionOut(BaseModel):
    case_id: str
    rev: int
    state: str
    action: str
    decision_id: str
    profile_rev: int


class LiftIn(BaseModel):
    reason_code: str


class LiftOut(BaseModel):
    restriction_id: str
    state: str
    log_id: str
    lifted_at: datetime | None


@router.post("/restrictions/{restriction_id}/lift", response_model=LiftOut)
async def lift_restriction(restriction_id: str, body: LiftIn, request: Request):
    """T21 P1 (REQ-190): a lead lifts a restriction early; the lift is logged in the decision log."""
    try:
        return _ok(await actions.lift_restriction(db(), request.state.staff, restriction_id, body.reason_code))
    except actions.Refused as e:
        if e.status == 404:
            return _404(request)
        return JSONResponse({"type": "about:blank", "title": e.code, "status": e.status, "code": e.code},
                            status_code=e.status, headers=NO_STORE, media_type="application/problem+json")


@router.post("/cases/{case_id}/actions", response_model=ActionOut)
async def act(case_id: str, body: ActionIn, request: Request):
    """T19 P3a-2 (REQ-142-REQ-147): one moderation action by the live claimant, under a T11 Idempotency-Key."""
    if not request.headers.get("Idempotency-Key"):
        return JSONResponse({"type": "about:blank", "title": "idempotency_key_required", "status": 428,
                             "code": "idempotency_key_required"},
                            status_code=428, headers=NO_STORE, media_type="application/problem+json")
    try:
        return _ok(await actions.apply(db(), request.state.staff, case_id, body.model_dump(),
                                       request.headers.get("Idempotency-Key")))
    except actions.Refused as e:
        if e.status == 404:
            return _404(request)
        return JSONResponse({"type": "about:blank", "title": e.code, "status": e.status, "code": e.code},
                            status_code=e.status, headers=NO_STORE, media_type="application/problem+json")


class AppealOriginal(BaseModel):
    decision_id: str
    action: str
    reason_code: str
    decided_at: datetime
    fields: list[str]


class AppealEvidence(BaseModel):
    fields: dict
    avatar: dict | None
    reason_code: str | None
    at: datetime | None


class AppealSubject(BaseModel):
    profile_rev: int
    changed_since_decision: bool  # a reversed clear_fields then only records


class AppealVocab(BaseModel):
    decisions: list[str]
    reason_codes: list[str]


class AppealCase(BaseModel):
    case_id: str
    kind: str
    state: str
    rev: int
    due_at: datetime
    received_at: datetime
    lead_only: bool
    claim: ClaimHold
    statement: str
    original: AppealOriginal
    evidence: AppealEvidence
    subject: AppealSubject
    vocab: AppealVocab


class AppealDecisionIn(BaseModel):
    decision: str  # uphold | reverse
    reason_code: str
    note: str | None = None
    expected_rev: int


class AppealDecisionOut(BaseModel):
    case_id: str
    rev: int
    state: str
    decision: str
    outcome: str  # upheld | reversed
    effect: str  # unhidden | restored | recorded | lifted | none
    decision_id: str


@router.get("/appeals/{case_id}", response_model=AppealCase)
async def read_appeal(case_id: str, request: Request):
    """T20 P2a2-2 (REQ-170, REQ-175 data): the appeal case for its admitted claimant; the canonical 404 else."""
    c = await appeal_decisions.read_appeal(db(), request.state.staff, case_id)
    return _404(request) if c is None else _ok(c)


@router.post("/appeals/{case_id}/decisions", response_model=AppealDecisionOut)
async def decide_appeal(case_id: str, body: AppealDecisionIn, request: Request):
    """T20 P2a2-2 (REQ-171, REQ-172): uphold or reverse, once, under a T11 Idempotency-Key."""
    if not request.headers.get("Idempotency-Key"):
        return JSONResponse({"type": "about:blank", "title": "idempotency_key_required", "status": 428,
                             "code": "idempotency_key_required"},
                            status_code=428, headers=NO_STORE, media_type="application/problem+json")
    try:
        return _ok(await appeal_decisions.decide(db(), request.state.staff, case_id, body.model_dump(),
                                                 request.headers.get("Idempotency-Key")))
    except actions.Refused as e:
        if e.status == 404:
            return _404(request)
        return JSONResponse({"type": "about:blank", "title": e.code, "status": e.status, "code": e.code},
                            status_code=e.status, headers=NO_STORE, media_type="application/problem+json")


actions.install()
idempotency.register("safety.appeal_decision", "POST", f"{router.prefix}/appeals/{{case_id}}/decisions", _actor_scope,
                     db, gate=_key_gate)
idempotency.register("safety.action", "POST", f"{router.prefix}/cases/{{case_id}}/actions", _actor_scope, db,
                     gate=_key_gate)  # claims stay key-free
budgets.register(router.prefix, "safety")
