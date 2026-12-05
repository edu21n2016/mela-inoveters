"""731 silent line: answer silently, record 3 minutes, alert police and EWLA. Owner: see backend/README.md.

The phone provider (or the demo phone) calls these webhooks. Bodies depend on the provider chosen.
"""
from fastapi import APIRouter, Request

from app.stubs import not_built

router = APIRouter(prefix="/api/voice", tags=["731 line"])


@router.post("/incoming")
async def incoming(request: Request):
    not_built("voice incoming")


@router.post("/recording")
async def recording(request: Request):
    not_built("voice recording")
