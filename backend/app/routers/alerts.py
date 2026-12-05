"""SOS and emergency-PIN alerts.            OWNER: Turkeet       docs/BACKEND.md §3.1

POST /api/alerts
    Save the note and answer {"id": "..."}. The same id twice is still one row and one SMS.
    source duress_* means she was forced to type her PIN: saved and texted like SOS.
    No id in the body: make one. Never log the body.

POST /api/alerts/cancel
    She stopped the SOS with her PIN. Status becomes 'cancelled'. The row stays.
    No SMS. The same cancel twice is still 200.

The police and EWLA pages that list these rows are Tsio's. This file only saves them.
"""
import uuid

from fastapi import APIRouter, HTTPException

from app.config import settings
from app.db import connect, insert_once, now
from app.models import AlertCancelIn, AlertIn
from app.sms import send_sms

router = APIRouter(prefix="/api/alerts", tags=["Alerts (Turkeet)"])


@router.post("")
def create_alert(body: AlertIn):
    alert_id = body.id or str(uuid.uuid4())
    loc = body.location
    with connect() as db:
        is_new = insert_once(db, "alerts", {
            "id": alert_id,
            "source": body.source,
            "device_id": body.deviceId,
            "lat": loc.lat if loc else None,
            "lng": loc.lng if loc else None,
            "accuracy": loc.accuracy if loc else None,
            "at": body.at,
            "created_at": now(),
        })
    if is_new and settings.police_alert_phone:
        send_sms(settings.police_alert_phone, _sms(body))
    return {"id": alert_id}


@router.post("/cancel")
def cancel_alert(body: AlertCancelIn):
    with connect() as db:
        row = db.execute("SELECT status FROM alerts WHERE id = ?", (body.id,)).fetchone()
        if row is None:
            # Not 200: the phone would delete its copy. It retries until the SOS note is saved.
            raise HTTPException(status_code=404, detail="Alert not found")
        if row["status"] == "open":
            db.execute("UPDATE alerts SET status = 'cancelled' WHERE id = ?", (body.id,))
    return {"id": body.id}


def _sms(body: AlertIn) -> str:
    """Short text for the police number. No name."""
    kind = "SOS" if body.source == "sos" else "emergency PIN"
    if body.location is None:
        where = "Location unknown"
    else:
        where = f"Location {body.location.lat:.5f}, {body.location.lng:.5f}"
    return f"Mela {kind}. {where}. At {body.at}."
