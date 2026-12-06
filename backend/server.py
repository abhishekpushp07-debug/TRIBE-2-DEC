import asyncio
from contextlib import suppress
from fastapi import FastAPI, APIRouter, Query
from fastapi.openapi.docs import get_swagger_ui_html
from fastapi.responses import JSONResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import ASCENDING, DESCENDING, IndexModel
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict
from typing import List
import uuid
from datetime import datetime, timezone
import boto3

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# One entry per collection: every field a route filters, sorts or dedupes on. Add the index in the same edit as the query.
INDEXES: dict[str, list[IndexModel]] = {
    "status_checks": [
        IndexModel([("id", ASCENDING)], name="id", unique=True),
        IndexModel([("timestamp", DESCENDING)], name="timestamp_desc"),
    ],
}


async def ensure_indexes() -> None:
    for collection, models in INDEXES.items():
        for model in models:  # one at a time so a bad spec skips only itself
            try:
                await db[collection].create_indexes([model])
            except Exception as exc:  # never block boot on an index; the log line names what to fix
                logging.getLogger(__name__).error("ensure_indexes(%s.%s): %s", collection, model.document["name"], exc)

# Tigris S3-compatible client
s3_client = boto3.client(
    's3',
    endpoint_url=os.environ.get('TIGRIS_ENDPOINT', 'http://localhost:8085'),
    aws_access_key_id=os.environ.get('TIGRIS_ACCESS_KEY_ID', ''),
    aws_secret_access_key=os.environ.get('TIGRIS_SECRET_ACCESS_KEY', ''),
    region_name='auto',
)
TIGRIS_BUCKET = os.environ.get('TIGRIS_BUCKET', 'default-bucket')

# Create the main app without a prefix. No slash redirect (T8-C3x, REQ-35): a 307 to the slash variant would
# reveal a hidden route; the export page owns its own preview-only redirect (decision 0003, REQ-36).
app = FastAPI(redirect_slashes=False)

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")


# Define Models
class StatusCheck(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    client_name: str
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class StatusCheckCreate(BaseModel):
    client_name: str


# Add your routes to the router instead of directly to app
@api_router.get("/")
async def root():
    return {"message": "Hello World"}

@api_router.post("/status", response_model=StatusCheck)
async def create_status_check(input: StatusCheckCreate):
    status_dict = input.model_dump()
    status_obj = StatusCheck(**status_dict)

    # Convert to dict and serialize datetime to ISO string for MongoDB
    doc = status_obj.model_dump()
    doc['timestamp'] = doc['timestamp'].isoformat()

    _ = await db.status_checks.insert_one(doc)
    return status_obj

@api_router.get("/status", response_model=List[StatusCheck])
async def get_status_checks(limit: int = Query(20, ge=1, le=100)):
    # Exclude MongoDB's _id field from the query results
    status_checks = await db.status_checks.find({}, {"_id": 0}).sort("timestamp", -1).limit(limit).to_list(limit)

    # Convert ISO string timestamps back to datetime objects
    for check in status_checks:
        if isinstance(check['timestamp'], str):
            check['timestamp'] = datetime.fromisoformat(check['timestamp'])

    return status_checks

# Include the router in the main app
app.include_router(api_router)
from modules.platform_export.router import router as export_router; app.include_router(export_router, include_in_schema=False)  # noqa: E402,E702  U-01, docs/decisions/0003
from modules.platform_probe.routes import router as probe_router; app.include_router(probe_router, include_in_schema=False)  # noqa: E402,E702  Tribe 3 P3, docs/decisions/0004
from modules.platform_flags.routes import router as flags_router; app.include_router(flags_router)  # noqa: E402,E702  Tribe 5 P2, docs/decisions/0007
from modules.platform_release.routes import router as release_router; app.include_router(release_router)  # noqa: E402,E702  Tribe 6 P2, docs/decisions/0008
from modules.integrations.routes import router as integrations_router; app.include_router(integrations_router)  # noqa: E402,E702  Tribe 7 P2, docs/decisions/0009
from modules.identity.routes import router as identity_router; app.include_router(identity_router)  # noqa: E402,E702  Tribe 8 P2, docs/decisions/0010
from modules.platform_storage.routes import router as storage_router; app.include_router(storage_router)  # noqa: E402,E702  Tribe 16 P1, D-56
from modules.profile.routes import router as profile_router; app.include_router(profile_router)  # noqa: E402,E702  Tribe 17 P1, D-59
from modules.profile.routes import cards as cards_router; app.include_router(cards_router)  # noqa: E402,E702  Tribe 17 P2
from modules.relationships.routes import router as blocks_router; app.include_router(blocks_router)  # noqa: E402,E702  Tribe 18 P1, D-63
from modules.relationships.mute_routes import router as mutes_router; app.include_router(mutes_router)  # noqa: E402,E702  Tribe 18 P2, D-64
from modules.identity.deletion_routes import router as deletion_router; app.include_router(deletion_router)  # noqa: E402,E702  Tribe 18 P3a, D-65
from modules.safety.routes import router as reports_router; app.include_router(reports_router)  # noqa: E402,E702  Tribe 19 P1, D-72
from modules.safety.staff_routes import router as safety_staff_router; app.include_router(safety_staff_router)  # noqa: E402,E702  Tribe 19 P3a-1, CS-135
from modules.safety.appeal_routes import router as appeals_router; app.include_router(appeals_router)  # noqa: E402,E702  Tribe 20 P2a2-1, CS-137

# OpenAPI under /api (ingress routes only /api/* here). Additive: root /openapi.json and /docs stay. See docs/decisions/0002.
@app.get("/api/openapi.json", include_in_schema=False)
async def api_openapi():
    return JSONResponse(app.openapi())

@app.get("/api/docs", include_in_schema=False)
async def api_docs():
    return get_swagger_ui_html(openapi_url="/api/openapi.json", title=app.title)

from fastapi.exception_handlers import http_exception_handler  # noqa: E402
from starlette.exceptions import HTTPException as StarletteHTTPException  # noqa: E402
from modules.platform_flags.guard import problem_404  # noqa: E402

async def api_not_here(request, exc):
    """T8-C2 (REQ-31-34, D-33): under /api an unknown path, a wrong method (405) or a plain 404 is the one canonical
    404 a flag-off route gives, so hidden routes can't be told from missing ones. Every other status: FastAPI's default."""
    path = request.url.path
    if exc.status_code in (404, 405) and (path == "/api" or path.startswith("/api/")):
        return problem_404(path)
    if path == "/api" or path.startswith("/api/"):  # Tribe 12 REQ-9: every other /api error is a problem too
        return http_problem(exc.status_code, exc.detail, getattr(exc, "headers", None))
    return await http_exception_handler(request, exc)

app.add_exception_handler(StarletteHTTPException, api_not_here)
from fastapi.exceptions import RequestValidationError  # noqa: E402
from modules.platform_api.problems import http_problem, patch_openapi, validation_problem  # noqa: E402
app.add_exception_handler(RequestValidationError, validation_problem)  # Tribe 12 REQ-9: 422 is RFC 9457 + errors
_base_openapi = app.openapi
app.openapi = lambda: patch_openapi(_base_openapi())  # the documented 422 is the problem actually served

from modules.platform_api.idempotency import IdempotencyMiddleware  # noqa: E402  Tribe 11 CS-157 (REQ-1-5)
app.add_middleware(IdempotencyMiddleware)  # added before CORS, so it runs inside it: preflights and CORS headers are unchanged
from modules.platform_api.budgets import BudgetMiddleware  # noqa: E402  Tribe 11 CS-159 (REQ-12-15)
app.add_middleware(BudgetMiddleware)  # outside idempotency (a shed request claims no key), inside CORS
from modules.platform_config.origins import allowed_origins  # noqa: E402  REQ-29: the one canonical allowlist
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=list(allowed_origins()),  # never "*" with credentials (docs/decisions/0010, REQ-29)
    allow_methods=["*"],
    allow_headers=["*"],
    # T12-R1: let cross-origin web clients read the protocol headers (Tribe 11 retry and replay, Tribe 12 builds)
    expose_headers=["Retry-After", "Idempotent-Replayed", "Deprecation", "Sunset"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)
# T17-R1: the Mongo drivers echo whole commands, values included, at DEBUG (pymongo.command, .connection,
# .serverSelection, motor). Pin them to INFO or above whatever the root level is, in every environment.
DRIVER_LOGGERS = ("pymongo", "motor")
for _name in DRIVER_LOGGERS:
    logging.getLogger(_name).setLevel(max(logging.INFO, logging.getLogger().getEffectiveLevel()))

@app.on_event("startup")
async def start_index_build():
    app.state.index_task = asyncio.create_task(ensure_indexes())  # background: a big index build must not block boot

from modules.platform_schema.startup import start as start_schema_runner  # noqa: E402  Tribe 10 REQ-23

@app.on_event("startup")
async def schema_runner():  # the one Tribe 10 hook: runs only when platform.schema_runner is on, under a lease
    app.state.schema_task = asyncio.create_task(start_schema_runner())

from modules.platform_events.worker import run_forever as run_events_relay  # noqa: E402  Tribe 13 CS-163

@app.on_event("startup")
async def events_relay():  # the one Tribe 13 hook: idles unless platform.events_workers is on, under a lease
    app.state.events_task = asyncio.create_task(run_events_relay())

from modules.platform_storage.reconcile import run_forever as run_storage_sweeper  # noqa: E402  Tribe 16 P3

@app.on_event("startup")
async def storage_sweeper():  # idles (reads only) unless platform.storage_uploads is on and there is work, under a lease
    app.state.storage_sweeper_task = asyncio.create_task(run_storage_sweeper())

@app.on_event("shutdown")
async def shutdown_db_client():
    app.state.index_task.cancel()  # stop a build still running before its client closes
    with suppress(asyncio.CancelledError):
        await app.state.index_task
    client.close()
