"""Check-in.                                  OWNER: Eden          docs/BACKEND.md §3.4

- POST /api/trips                  save a new check-in (status 'active').
- POST /api/trips/{id}/extend      set deadline_at to the NEW time sent (absolute: safe to receive twice).
- POST /api/trips/{id}/location    keep her last known place.
- POST /api/trips/{id}/cancel      duress false → stop, no SMS (after an alert: an all-clear SMS).
                                   duress true (emergency PIN) → SMS now.
The timer that sends the SMS when time runs out is in app/timer.py; the SMS itself in app/checkin.py.

A NEW check-in is refused with 429 "sms_limit" when today's SMS_DAILY_LIMIT can't cover its alert.
Every answer is 200 {} once saved, also for a duplicate, an unknown trip or a trip that already
ended: the phone then deletes its copy and stops retrying (BACKEND §2).
"""
import json

from fastapi import APIRouter, HTTPException

from app.checkin import send_all_clear, send_trip_alert, to_utc
from app.config import settings
from app.db import connect, insert_once, now
from app.models import TripCancelIn, TripExtendIn, TripIn, TripLocationIn
from app.sms import sms_left_today

router = APIRouter(prefix="/api/trips", tags=["Check-in (Eden)"])


def _utc(value: str) -> str:
    try:
        return to_utc(value)
    except ValueError:
        raise HTTPException(status_code=422, detail="deadlineAt is not a valid time")


@router.post("")
def start_trip(body: TripIn):
    loc = body.location
    details = {k: getattr(body, k) for k in ("plate", "colour", "vehicleType", "place", "person", "note", "lang", "minutes", "myName", "myPhone")}
    with connect() as db:
        known = db.execute("SELECT 1 FROM trips WHERE id = ?", (body.id,)).fetchone()
    if not known:
        # Public demo (SMS_DAILY_LIMIT): if today's SMS can't cover this alert, say so now,
        # instead of starting a timer whose SMS could never go out. The phone tells her (429).
        phones = [c.phone for c in body.contacts[:5] if c.phone]
        needed = len(set(phones)) + (1 if settings.police_alert_phone and settings.police_alert_phone not in phones else 0)
        left = sms_left_today()
        if left is not None and left < needed:
            raise HTTPException(status_code=429, detail="sms_limit")
    with connect() as db:
        is_new = insert_once(db, "trips", {
            "id": body.id, "device_id": body.deviceId, "mode": body.mode,
            "details_json": json.dumps(details, ensure_ascii=False),
            "contacts_json": json.dumps([c.model_dump() for c in body.contacts[:5]], ensure_ascii=False),  # the app allows 5
            "started_at": _utc(body.startedAt), "deadline_at": _utc(body.deadlineAt),
            # The start place is the "last known place" until a newer one arrives.
            "last_lat": loc.lat if loc else None, "last_lng": loc.lng if loc else None,
            "last_at": _utc(body.startedAt) if loc else None,
        })
    if is_new:  # so you can see it arrive in the terminal; the id and time only, never her details
        print(f"[Check-in] trip {body.id[:8]} started, alert at {_utc(body.deadlineAt)} UTC", flush=True)
    return {}


@router.post("/{trip_id}/extend")
def extend_trip(trip_id: str, body: TripExtendIn):
    deadline = _utc(body.deadlineAt)
    with connect() as db:
        db.execute("UPDATE trips SET deadline_at = ? WHERE id = ? AND status = 'active'", (deadline, trip_id))
    return {}


@router.post("/{trip_id}/location")
def trip_location(trip_id: str, body: TripLocationIn):
    with connect() as db:
        db.execute("UPDATE trips SET last_lat = ?, last_lng = ?, last_at = ? WHERE id = ? AND status = 'active'",
                   (body.location.lat, body.location.lng, now(), trip_id))
    return {}


@router.post("/{trip_id}/cancel")
def cancel_trip(trip_id: str, body: TripCancelIn):
    with connect() as db:
        if body.duress:
            # Emergency PIN: it looks like a normal check-in on her phone, but the alert goes out NOW.
            send_trip_alert(db, trip_id, body.location.model_dump() if body.location else None)
        else:
            db.execute("UPDATE trips SET status = 'cancelled' WHERE id = ? AND status = 'active'", (trip_id,))
            # Too late: the alert already went out. Her PIN means she is safe: tell the same people.
            send_all_clear(db, trip_id)
    return {}
