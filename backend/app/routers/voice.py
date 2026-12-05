"""731 silent line.                           OWNER: Turkeet       docs/BACKEND.md §3.5

The server does not answer the phone. The demo phone (or a provider) records, then calls:

POST /api/voice/incoming
    JSON {"id", "caller", "at"}. Saves one calls row. The same id twice changes nothing.
    No SMS. A missing id is filled in. Never log the number.

POST /api/voice/recording?callId=
    Raw audio bytes. Saves one alert (source line731), one report to police and EWLA,
    and the file. One SMS: "Mela 731 silent call from <caller> at <at>. Recording in the dashboard."
    The same bytes again are still one SMS. A different recording does not replace the file.
    No call row yet: 404, so the phone keeps the recording and retries.

Both routes need the header X-Voice-Secret to match VOICE_SECRET. Empty secret: 503.
The recording URL stays exactly /api/voice/recording so the 32 MB body cap applies.
"""
import hashlib
import hmac
import re
import uuid

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, ConfigDict, ValidationError

from app.config import settings
from app.db import connect, insert_once, now
from app.models import ReportIn, ReportItem
from app.routers.reports import create_report
from app.sms import send_sms

router = APIRouter(prefix="/api/voice", tags=["731 line (Turkeet)"])

_PHONE = re.compile(r"\+?[0-9]{7,20}")
_WHEN = re.compile(r"[0-9TZ:.\-+]{1,40}")
_CALL_ID = re.compile(r"[A-Za-z0-9_-]{1,80}")


class CallBody(BaseModel):
    """The demo phone's start-of-call note. Extra fields are ignored."""
    model_config = ConfigDict(extra="ignore")
    id: str | None = None
    caller: str = ""
    at: str = ""


async def _call_body(request: Request) -> CallBody:
    """Read the JSON without echoing it back. A phone number must not appear in the error."""
    try:
        payload = await request.json()
    except Exception:
        raise HTTPException(status_code=422, detail="Call body is not valid") from None
    if not isinstance(payload, dict):
        raise HTTPException(status_code=422, detail="Call body is not valid")
    try:
        return CallBody.model_validate(payload)
    except ValidationError:
        raise HTTPException(status_code=422, detail="Call body is not valid") from None


def _check_secret(request: Request) -> None:
    """Refuse fake calls. The same answer for a missing or a wrong secret."""
    secret = settings.voice_secret
    if not secret:
        raise HTTPException(status_code=503, detail="Voice line is not configured")
    given = request.headers.get("x-voice-secret", "")
    try:
        ok = bool(given) and hmac.compare_digest(given.encode("utf-8"), secret.encode("utf-8"))
    except (TypeError, ValueError):
        ok = False
    if not ok:
        raise HTTPException(status_code=401, detail="Voice secret is missing or wrong")


def _phone(value: str) -> str:
    text = (value or "").strip()
    if not _PHONE.fullmatch(text):
        raise HTTPException(status_code=422, detail="Caller number is not valid")
    return text


def _when(value: str) -> str:
    text = (value or "").strip()
    if not _WHEN.fullmatch(text):
        raise HTTPException(status_code=422, detail="Call time is not valid")
    return text


def _call_id(value: str | None) -> str:
    if not value:
        return str(uuid.uuid4())
    text = value.strip()
    if not _CALL_ID.fullmatch(text):
        raise HTTPException(status_code=422, detail="Call id is not valid")
    return text


def _mime(request: Request) -> str:
    supplied = request.headers.get("content-type", "")
    mime = supplied.split(";", 1)[0].strip().lower()
    return mime or "audio/octet-stream"


def _sms(caller: str, at: str) -> str:
    """The police text from the plan. The number is hers to call back. No name."""
    return f"Mela 731 silent call from {caller} at {at}. Recording in the dashboard."


def _ids(call_id: str) -> tuple[str, str, str]:
    return f"line-{call_id}", f"line-{call_id}", f"line-{call_id}-audio"


def _answer(call_id: str, alert_id: str, report_id: str) -> dict:
    with connect() as db:
        row = db.execute("SELECT case_code FROM reports WHERE id = ?", (report_id,)).fetchone()
    return {
        "id": call_id,
        "alertId": alert_id,
        "reportId": report_id,
        "caseCode": row["case_code"] if row else None,
    }


def _save_recording(item_id: str, report_id: str, data: bytes, digest: str, mime: str) -> str:
    """Write the bytes once, and only when they match the seal stored with the report."""
    safe_id = re.sub(r"[^A-Za-z0-9_-]", "_", item_id)
    with connect() as db:
        item = db.execute(
            "SELECT sha256, file_path, size, mime FROM items WHERE id = ? AND report_id = ?",
            (item_id, report_id),
        ).fetchone()
        if item is None:
            raise HTTPException(status_code=404, detail="Report item not found")
        if digest.lower() != (item["sha256"] or "").lower() or (
            item["size"] is not None and len(data) != item["size"]
        ):
            raise HTTPException(status_code=400, detail="Recording does not match the saved call")
        if item["mime"] and mime != item["mime"].lower():
            raise HTTPException(status_code=415, detail="Recording type does not match the saved call")
        path = item["file_path"]
        if not path:
            settings.files_dir.mkdir(parents=True, exist_ok=True)
            dest = settings.files_dir / f"{safe_id}.evidence"
            dest.write_bytes(data)
            path = str(dest)
            db.execute(
                "UPDATE items SET file_path = ? WHERE id = ? AND report_id = ?",
                (path, item_id, report_id),
            )
    return path


@router.post("/incoming")
async def call_incoming(request: Request):
    _check_secret(request)
    body = await _call_body(request)
    caller = _phone(body.caller)
    at = _when(body.at)
    call_id = _call_id(body.id)
    with connect() as db:
        insert_once(db, "calls", {
            "id": call_id,
            "caller_phone": caller,
            "started_at": at,
            "recording_path": None,
            "alert_id": None,
            "report_id": None,
        })
    return {"id": call_id}


@router.post("/recording")
async def call_recording(request: Request, callId: str = ""):
    _check_secret(request)
    if not callId.strip():
        raise HTTPException(status_code=422, detail="Call id is missing")
    call_id = _call_id(callId)
    data = await request.body()
    if not data:
        raise HTTPException(status_code=400, detail="Recording is empty")
    mime = _mime(request)
    digest = hashlib.sha256(data).hexdigest()
    with connect() as db:
        call = db.execute("SELECT * FROM calls WHERE id = ?", (call_id,)).fetchone()
        if call is None:
            raise HTTPException(status_code=404, detail="Call not found")
        caller = call["caller_phone"]
        at = call["started_at"]
        already_saved = call["alert_id"] is not None
    alert_id, report_id, item_id = _ids(call_id)
    if not already_saved:
        with connect() as db:
            insert_once(db, "alerts", {
                "id": alert_id,
                "source": "line731",
                "device_id": None,
                "lat": None,
                "lng": None,
                "accuracy": None,
                "at": at,
                "created_at": now(),
            })
        create_report(ReportIn(
            id=report_id,
            createdAt=at,
            receivers=["police", "ewla"],
            description=f"731 silent call from {caller} at {at}.",
            items=[ReportItem(
                id=item_id,
                type="audio",
                mime=mime,
                sha256=digest,
                size=len(data),
                capturedAt=at,
            )],
        ))
    path = _save_recording(item_id, report_id, data, digest, mime)
    with connect() as db:
        cur = db.execute(
            """UPDATE calls
               SET recording_path = ?, alert_id = ?, report_id = ?
               WHERE id = ? AND alert_id IS NULL""",
            (path, alert_id, report_id, call_id),
        )
        finished_now = cur.rowcount == 1
    if finished_now and settings.police_alert_phone:
        send_sms(settings.police_alert_phone, _sms(caller, at))
    return _answer(call_id, alert_id, report_id)
