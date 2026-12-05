"""Check-in: she says where she is going and for how long. Owner: see backend/README.md.

POST /api/trips                  body TripIn → save once; the timer sends SMS if not cancelled by deadlineAt
POST /api/trips/{id}/extend      body TripExtend → set deadlineAt to the value sent (not +=: may arrive twice)
POST /api/trips/{id}/location    body TripLocation → keep as last known place
POST /api/trips/{id}/cancel      body TripCancel → duress false: stop, no SMS. duress true: SMS now
All answer 200 {} even for an unknown or already-cancelled trip.
"""
from fastapi import APIRouter

from app.models import TripCancel, TripExtend, TripIn, TripLocation
from app.stubs import not_built

router = APIRouter(prefix="/api/trips", tags=["Check-in"])


@router.post("")
def start_trip(body: TripIn):
    not_built("trips")


@router.post("/{trip_id}/extend")
def extend_trip(trip_id: str, body: TripExtend):
    not_built("trip extend")


@router.post("/{trip_id}/location")
def trip_location(trip_id: str, body: TripLocation):
    not_built("trip location")


@router.post("/{trip_id}/cancel")
def cancel_trip(trip_id: str, body: TripCancel):
    not_built("trip cancel")
