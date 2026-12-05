"""Check-in timer: sends the SMS when she doesn't check in.   OWNER: Eden   docs/BACKEND.md §3.4

main.py runs run_forever() in the background. Every 30 seconds it calls check_due_trips().

Build check_due_trips():
    trips with status 'active' and deadline_at <= now()  → send_sms() to every contact and the police
    number (last known place, never her name) → status 'alerted', alerted_at = now().
deadline_at lives in the database, so a server restart loses nothing.
"""
import asyncio
import logging

from app.checkin import send_trip_alert
from app.db import connect, now

log = logging.getLogger("mela.timer")
EVERY_SECONDS = 30


def check_due_trips() -> int:
    """Send the SMS for every trip whose time ran out. Returns how many were sent."""
    with connect() as db:
        due = [r["id"] for r in db.execute(
            "SELECT id FROM trips WHERE status = 'active' AND deadline_at <= ?", (now(),))]
        sent = sum(send_trip_alert(db, trip_id) for trip_id in due)
    if sent:
        log.info("check-in alerts sent: %d", sent)  # a count only: never numbers or text
    return sent


async def run_forever() -> None:
    while True:
        try:
            check_due_trips()
        except Exception:  # one bad trip must never stop the timer for everyone else
            log.exception("check_due_trips failed")
        await asyncio.sleep(EVERY_SECONDS)
