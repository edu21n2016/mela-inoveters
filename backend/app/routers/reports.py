"""Survivor-controlled reports and evidence uploads.

The client selects recipients and retries requests, so report/item IDs are idempotency keys.
Private descriptions, contact details, and file bytes are never written to application logs.
"""
import hashlib
import json
import re

from fastapi import APIRouter, HTTPException, Request

from app.config import settings
from app.db import connect, insert_once
from app.models import ReportContactIn, ReportIn

router = APIRouter(prefix="/api/reports", tags=["Reports"])


@router.post("")
def create_report(body: ReportIn):
    """Persist a report and its chosen item metadata, returning a stable case code.

    The frontend sends only the recipients that the survivor confirmed. A duplicate report ID
    is a normal retry: preserve the original row and return its original case code.
    """
    if len(set(body.receivers)) != len(body.receivers):
        raise HTTPException(status_code=422, detail="Duplicate receiver")
    with connect() as db:
        case_code = _case_code(body.id, db)
        created = insert_once(db, "reports", {
            "id": body.id, "case_code": case_code, "receivers": json.dumps(body.receivers),
            "description": body.description,
            "contact_json": body.contact.model_dump_json() if body.contact else None,
            "alert_id": body.alertId,
            "device_id": body.deviceId, "created_at": body.createdAt,
        })
        # Metadata is persisted alongside the report; content bytes only arrive in the separate,
        # explicitly requested upload endpoint. No local evidence is deleted by this server.
        if created:
            for item in body.items:
                insert_once(db, "items", {
                    "id": item.id, "report_id": body.id, "type": item.type, "mime": item.mime,
                    # Text notes are evidence content too; keep them out of logs just like descriptions.
                    "note": item.note or "",
                    "captured_at": item.capturedAt, "time_zone": item.timeZone,
                    "lat": item.location.lat if item.location else None,
                    "lng": item.location.lng if item.location else None,
                    # Keep the capture accuracy alongside coordinates so partner staff can judge
                    # how approximate the survivor-approved location is.
                    "accuracy": item.location.accuracy if item.location else None,
                    "sha256": item.sha256, "size": item.size, "imported_at": item.imported,
                    "file_path": None,
                })
        else:
            existing = db.execute("SELECT case_code FROM reports WHERE id = ?", (body.id,)).fetchone()
            case_code = existing["case_code"]
    return {"caseCode": case_code}


@router.post("/{report_id}/contact")
def add_contact(report_id: str, body: ReportContactIn):
    """Update optional safe-contact preferences without exposing them in logs."""
    with connect() as db:
        db.execute("UPDATE reports SET contact_json = ? WHERE id = ?",
                   (body.contact.model_dump_json(), report_id))
    # A missing report is acknowledged so an offline client does not retry forever.
    return {}


@router.post("/{report_id}/files/{item_id}")
async def upload_file(report_id: str, item_id: str, request: Request):
    """Accept raw evidence bytes only when they match the capture-time SHA-256 seal."""
    data = await request.body()
    digest = hashlib.sha256(data).hexdigest()
    safe_id = re.sub(r"[^A-Za-z0-9_-]", "_", item_id)
    with connect() as db:
        item = db.execute(
            "SELECT i.sha256, i.file_path, i.size, i.mime FROM items i WHERE i.id = ? AND i.report_id = ?",
            (item_id, report_id),
        ).fetchone()
        if item is None:
            raise HTTPException(status_code=404, detail="Report item not found")
        if not item["sha256"] or not re.fullmatch(r"[a-fA-F0-9]{64}", item["sha256"]):
            raise HTTPException(status_code=422, detail="Item has no valid SHA-256 seal")
        if digest.lower() != item["sha256"].lower():
            raise HTTPException(status_code=400, detail="File seal does not match")
        if item["size"] is not None and len(data) != item["size"]:
            raise HTTPException(status_code=400, detail="File size does not match report metadata")
        supplied_type = request.headers.get("content-type", "").split(";", 1)[0].strip().lower()
        if item["mime"] and supplied_type and supplied_type != item["mime"].lower():
            raise HTTPException(status_code=415, detail="File type does not match report metadata")
        if not item["file_path"]:
            settings.files_dir.mkdir(parents=True, exist_ok=True)
            path = settings.files_dir / f"{safe_id}.evidence"
            path.write_bytes(data)
            db.execute("UPDATE items SET file_path = ? WHERE id = ? AND report_id = ?",
                       (str(path), item_id, report_id))
    return {}


def _case_code(report_id: str, db) -> str:
    """Return a stable short reference, resolving the rare four-digit collision safely.

    The code is a display/lookup reference, never an authentication secret. The database unique
    constraint is still the final guard; this probe avoids turning an unrelated collision into a
    failed survivor submission.
    """
    seed = int(hashlib.sha256(report_id.encode("utf-8")).hexdigest()[:8], 16) % 10000
    for offset in range(10000):
        candidate = f"MEL-{(seed + offset) % 10000:04d}"
        occupied = db.execute("SELECT id FROM reports WHERE case_code = ?", (candidate,)).fetchone()
        if occupied is None or occupied["id"] == report_id:
            return candidate
    raise HTTPException(status_code=503, detail="No report reference is available")
