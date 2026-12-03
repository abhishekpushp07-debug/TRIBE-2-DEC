"""A probe-only API process for a separate port (never the shared backend): `uvicorn modules.platform_probe.probe_app:app`."""
from fastapi import FastAPI

from .routes import router

app = FastAPI()
app.include_router(router, include_in_schema=False)
