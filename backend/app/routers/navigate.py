"""Place search and walking routes, passed through our server so outside services never see her.
Owner: see backend/README.md.

GET /api/places/search?q=Piassa&lat=9.01&lng=38.76  → forward to Nominatim, return the list
GET /api/routes/walk?from=38.76,9.01&to=38.75,9.03  → forward to the OSRM foot router
"""
from fastapi import APIRouter, Query

from app.stubs import not_built

router = APIRouter(tags=["Navigate"])


@router.get("/api/places/search")
def search_places(q: str, lat: float | None = None, lng: float | None = None):
    not_built("places search")


@router.get("/api/routes/walk")
def walk_route(from_: str = Query(alias="from"), to: str = ""):
    not_built("walking route")
