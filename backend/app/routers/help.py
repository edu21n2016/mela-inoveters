"""Places near her: hospitals, health centres, police. Owner: see backend/README.md."""
from fastapi import APIRouter

from app.stubs import not_built

router = APIRouter(prefix="/api/help", tags=["Help"])


@router.get("/nearby")
def nearby(lat: float, lng: float):
    not_built("help nearby")
