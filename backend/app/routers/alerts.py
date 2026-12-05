"""SOS and emergency-PIN alerts. Owner: see backend/README.md.

POST /api/alerts         body AlertIn   → save once (by id), SMS to POLICE_ALERT_PHONE → {"id": ...}
POST /api/alerts/cancel  body AlertCancel → mark 'cancelled' (keep it), no more SMS → {}
duress_* sources mean she was forced to type her PIN: treat them like SOS.
"""
from fastapi import APIRouter

from app.models import AlertCancel, AlertIn
from app.stubs import not_built

router = APIRouter(prefix="/api/alerts", tags=["Alerts"])


@router.post("")
def create_alert(body: AlertIn):
    not_built("alerts")


@router.post("/cancel")
def cancel_alert(body: AlertCancel):
    not_built("alerts cancel")
