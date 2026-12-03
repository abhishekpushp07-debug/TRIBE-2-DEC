"""T6-DUMMY: a throwaway pocket for the rollback rehearsal (Tribe 6 P5). Reverted by the rehearsal itself."""
from datetime import datetime, timezone

from fastapi import APIRouter, Depends

from modules.platform_flags import store
from modules.platform_flags.guard import FlagRoute, require_flag

router = APIRouter(prefix="/test/dummy", route_class=FlagRoute)


@router.get("", include_in_schema=False, dependencies=[Depends(require_flag("platform.flag_probe"))])
async def dummy_read():
    return {"ok": True, "pocket": "T6-DUMMY"}


@router.post("", include_in_schema=False, dependencies=[Depends(require_flag("platform.flag_probe"))])
async def dummy_write():
    await store.db().release_dummy_writes.insert_one({"at": datetime.now(timezone.utc)})
    return {"ok": True, "wrote": 1}
