"""Authenticated EWLA and police portal APIs (FR-6.3 and FR-6.4).

Every route derives its partner from the signed staff token, never from a caller-controlled query
parameter. Police staff can view/acknowledge/close alerts and read police-addressed reports. EWLA
staff can view only EWLA-addressed reports. Private content is deliberately omitted from logs.
"""
import json
import sqlite3
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import FileResponse

from app.config import settings
from app.db import connect, now
from app.models import AlertAcknowledgeIn, AlertCloseIn, ReportStatusIn, StaffLoginIn
from app.security import audit, check_password, make_token, require_staff

router = APIRouter(prefix="/api/staff", tags=["Staff dashboards"])


@router.post("/login")
def login(body: StaffLoginIn):
    """Authenticate a provisioned staff account and return a signed 12-hour bearer token.

    The same bcrypt check is performed for an unknown username and a bad password, and the
    response deliberately does not reveal which part of the credentials was incorrect.
    """
    with connect() as db:
        row = db.execute(
            "SELECT id, username, password_hash, partner FROM staff WHERE username = ?",
            (body.username.strip(),),
        ).fetchone()
    stored_hash = row["password_hash"] if row else None
    if not check_password(body.password, stored_hash):
        raise HTTPException(status_code=401, detail="Invalid username or password")
    try:
        token = make_token(str(row["id"]), row["partner"])
    except ValueError:
        raise HTTPException(status_code=403, detail="Staff partner is not configured")
    return {"token": token, "partner": row["partner"], "expiresIn": 43200}


@router.get("/alerts")
def list_alerts(
    status: Literal["pending", "dispatched", "closed", "all"] = "pending",
    limit: int = Query(default=50, ge=1, le=100),
    staff: dict = Depends(require_staff("police")),
):
    """List police alerts newest first; status is the dispatch workflow state, not app status.

    An app-side PIN false-alarm cancellation remains visible with appStatus=cancelled and a pending
    dispatch state. It must not silently erase the Police Portal's chance to complete its safety check.
    """
    with connect() as db:
        if status == "all":
            rows = db.execute(
                "SELECT * FROM alerts ORDER BY created_at DESC LIMIT ?",
                (limit,),
            ).fetchall()
        else:
            rows = db.execute(
                "SELECT * FROM alerts WHERE dispatch_state = ? ORDER BY created_at DESC LIMIT ?",
                (status, limit),
            ).fetchall()
    alerts = [_alert_json(row) for row in rows]
    # The audit trail records which alert records were opened without duplicating their location.
    for row in rows:
        audit(staff["id"], "view_alert", row["id"])
    return {"alerts": alerts}


@router.post("/alerts/{alert_id}/acknowledge")
def acknowledge_alert(
    alert_id: str,
    body: AlertAcknowledgeIn,
    staff: dict = Depends(require_staff("police")),
):
    """Accept a pending alert and assign it to the authenticated dispatcher and a unit.

    Conditional update prevents two dispatchers from accepting the same pending alert at once.
    A retry by the same dispatcher with the same unit returns success without a second event.
    """
    stamp = now()
    with connect() as db:
        row = db.execute("SELECT * FROM alerts WHERE id = ?", (alert_id,)).fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail="Alert not found")
        if row["dispatch_state"] == "dispatched":
            if row["assigned_officer"] == staff["id"] and row["assigned_unit"] == body.unitId:
                return _alert_json(row)
            raise HTTPException(status_code=409, detail="Alert has already been assigned")
        if row["dispatch_state"] != "pending":
            raise HTTPException(status_code=409, detail="Alert is no longer pending")
        changed = db.execute(
            "UPDATE alerts SET dispatch_state = 'dispatched', assigned_officer = ?, assigned_unit = ?, "
            "acknowledged_at = ? WHERE id = ? AND dispatch_state = 'pending'",
            (staff["id"], body.unitId, stamp, alert_id),
        ).rowcount
        if not changed:
            raise HTTPException(status_code=409, detail="Alert was assigned by another dispatcher")
        db.execute(
            "INSERT INTO alert_events (alert_id, event_type, staff_id, unit_id, created_at) "
            "VALUES (?, 'acknowledged', ?, ?, ?)", (alert_id, staff["id"], body.unitId, stamp),
        )
        updated = db.execute("SELECT * FROM alerts WHERE id = ?", (alert_id,)).fetchone()
    audit(staff["id"], "acknowledge_alert", alert_id)
    return _alert_json(updated)


@router.get("/alerts/{alert_id}/history")
def alert_history(alert_id: str, staff: dict = Depends(require_staff("police"))):
    """Let police review the immutable acknowledgement/closure record for an alert."""
    with connect() as db:
        alert = db.execute("SELECT id FROM alerts WHERE id = ?", (alert_id,)).fetchone()
        if alert is None:
            raise HTTPException(status_code=404, detail="Alert not found")
        rows = db.execute(
            "SELECT id, event_type, staff_id, unit_id, verification_method, verification_reference, "
            "cancellation_reason, created_at FROM alert_events WHERE alert_id = ? ORDER BY id",
            (alert_id,),
        ).fetchall()
    audit(staff["id"], "view_alert_history", alert_id)
    return {"alertId": alert_id, "events": [{
        "eventId": row["id"], "eventType": row["event_type"], "staffId": row["staff_id"],
        "unitId": row["unit_id"], "verificationMethod": row["verification_method"],
        "verificationReference": row["verification_reference"],
        "cancellationReason": row["cancellation_reason"], "createdAt": row["created_at"],
    } for row in rows]}


@router.post("/alerts/{alert_id}/close")
def close_alert(
    alert_id: str,
    body: AlertCloseIn,
    staff: dict = Depends(require_staff("police")),
):
    """Close a dispatched alert only with a safety-check attestation and required reason.

    The API records a police dispatcher attestation; it cannot independently verify an in-person
    safety check or validate a survivor PIN. The event table is append-only so closure evidence
    cannot be silently edited or deleted through this service.
    """
    if not body.safetyVerified:
        raise HTTPException(status_code=422, detail="A verified safety check is required")
    stamp = now()
    with connect() as db:
        row = db.execute("SELECT * FROM alerts WHERE id = ?", (alert_id,)).fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail="Alert not found")
        if row["dispatch_state"] == "closed":
            # A repeated request cannot replace the first reason or verification record.
            event = db.execute(
                "SELECT * FROM alert_events WHERE alert_id = ? AND event_type = 'closed' ORDER BY id LIMIT 1",
                (alert_id,),
            ).fetchone()
            return {"alertId": alert_id, "dispatchState": "closed", "closedAt": row["closed_at"],
                    "eventId": event["id"] if event else None}
        if row["dispatch_state"] != "dispatched":
            raise HTTPException(status_code=409, detail="Alert must be acknowledged before closure")
        if row["assigned_officer"] != staff["id"]:
            raise HTTPException(status_code=403, detail="Only the assigned dispatcher may close this alert")
        changed = db.execute(
            "UPDATE alerts SET dispatch_state = 'closed', closed_at = ? "
            "WHERE id = ? AND dispatch_state = 'dispatched'", (stamp, alert_id),
        ).rowcount
        if not changed:
            raise HTTPException(status_code=409, detail="Alert state changed; reload before closing")
        cursor = db.execute(
            "INSERT INTO alert_events (alert_id, event_type, staff_id, unit_id, verification_method, "
            "verification_reference, cancellation_reason, created_at) "
            "VALUES (?, 'closed', ?, ?, ?, ?, ?, ?)",
            (alert_id, staff["id"], row["assigned_unit"], body.verificationMethod,
             body.verificationReference.strip(), body.cancellationReason.strip(), stamp),
        )
        event_id = cursor.lastrowid
    audit(staff["id"], "close_alert", alert_id)
    return {"alertId": alert_id, "dispatchState": "closed", "closedAt": stamp, "eventId": event_id}


@router.get("/reports")
def list_reports(
    status: Literal["new", "accepted", "closed", "all"] = "new",
    limit: int = Query(default=50, ge=1, le=100),
    staff: dict = Depends(require_staff("ewla", "police")),
):
    """List only reports addressed to the token's partner; any receiver query is ignored."""
    with connect() as db:
        rows = db.execute("SELECT * FROM reports ORDER BY created_at DESC").fetchall()
        # Receivers are a JSON list. Filter after decoding so the authority is always the token,
        # not an HTTP query parameter supplied by the dashboard.
        selected = [r for r in rows if staff["partner"] in _json_list(r["receivers"])]
        if status != "all":
            selected = [r for r in selected if r["status"] == status]
        selected = selected[:limit]
    for row in selected:
        audit(staff["id"], "list_report", row["id"])
    return {"reports": [_report_summary(row) for row in selected]}


@router.get("/reports/{report_id}")
def get_report(report_id: str, staff: dict = Depends(require_staff("ewla", "police"))):
    """Read report detail and evidence metadata only for a selected receiver partner."""
    with connect() as db:
        row = db.execute("SELECT * FROM reports WHERE id = ?", (report_id,)).fetchone()
        _require_receiver(row, staff["partner"])
        items = db.execute(
            "SELECT id, type, mime, note, captured_at, time_zone, lat, lng, accuracy, sha256, size, imported_at, "
            "file_path FROM items WHERE report_id = ? ORDER BY captured_at", (report_id,),
        ).fetchall()
        events = db.execute(
            "SELECT status, note, created_at FROM report_events WHERE report_id = ? ORDER BY id",
            (report_id,),
        ).fetchall()
    audit(staff["id"], "view_report", report_id)
    return {
        **_report_summary(row),
        "description": row["description"],
        "contact": _json_object(row["contact_json"]),
        "items": [{
            "id": item["id"], "type": item["type"], "mime": item["mime"], "note": item["note"],
            "capturedAt": item["captured_at"], "timeZone": item["time_zone"],
            "location": _location(item), "sha256": item["sha256"], "size": item["size"],
            "importedAt": item["imported_at"], "uploaded": bool(item["file_path"]),
        } for item in items],
        "handlingHistory": [dict(event) for event in events],
    }


@router.patch("/reports/{report_id}")
def update_report(
    report_id: str,
    body: ReportStatusIn,
    staff: dict = Depends(require_staff("ewla", "police")),
):
    """Record partner acceptance/closure and append the staff note to handling history."""
    stamp = now()
    with connect() as db:
        row = db.execute("SELECT * FROM reports WHERE id = ?", (report_id,)).fetchone()
        _require_receiver(row, staff["partner"])
        # A closed legal report is terminal: an accidental/replayed request cannot reopen it.
        if row["status"] == "closed" and body.status != "closed":
            raise HTTPException(status_code=409, detail="A closed report cannot be reopened")
        db.execute("UPDATE reports SET status = ? WHERE id = ?", (body.status, report_id))
        db.execute(
            "INSERT INTO report_events (report_id, staff_id, status, note, created_at) VALUES (?, ?, ?, ?, ?)",
            (report_id, staff["id"], body.status, body.note.strip(), stamp),
        )
    audit(staff["id"], f"report_{body.status}", report_id)
    return {"reportId": report_id, "status": body.status, "updatedAt": stamp}


@router.get("/trips")
def find_trips(phone: str, staff: dict = Depends(require_staff("police"))):
    """Find active/recent trips by a contact number; only police can run this sensitive lookup."""
    wanted = _normalize_phone(phone)
    if len(wanted) < 9 or len(wanted) > 15:
        raise HTTPException(status_code=422, detail="Provide a valid contact phone number")
    with connect() as db:
        rows = db.execute("SELECT * FROM trips ORDER BY started_at DESC LIMIT 500").fetchall()
    matches = []
    for row in rows:
        contacts = _json_list_objects(row["contacts_json"])
        if any(_normalize_phone(c.get("phone", "")) == wanted for c in contacts):
            matches.append({
                "id": row["id"], "mode": row["mode"], "details": _json_object(row["details_json"]),
                "contacts": contacts, "startedAt": row["started_at"], "deadlineAt": row["deadline_at"],
                "lastLocation": {"lat": row["last_lat"], "lng": row["last_lng"], "at": row["last_at"]}
                if row["last_lat"] is not None else None,
                "status": row["status"],
            })
    # Do not persist even a digest of a low-entropy phone number: it can be dictionary-attacked.
    audit(staff["id"], "search_trip_by_contact")
    return {"trips": matches}


@router.get("/files/{item_id}")
def download_file(item_id: str, staff: dict = Depends(require_staff("ewla", "police"))):
    """Stream an uploaded evidence file only if this staff partner receives its parent report."""
    with connect() as db:
        row = db.execute(
            "SELECT i.file_path, i.mime, i.report_id, r.receivers FROM items i "
            "JOIN reports r ON r.id = i.report_id WHERE i.id = ?", (item_id,),
        ).fetchone()
        if row is None or staff["partner"] not in _json_list(row["receivers"]):
            # Use the same response for missing and forbidden evidence to reduce ID probing.
            raise HTTPException(status_code=404, detail="Evidence not found")
        file_path = Path(row["file_path"]).resolve() if row["file_path"] else None
        files_root = settings.files_dir.resolve()
        if file_path is not None and not file_path.is_relative_to(files_root):
            raise HTTPException(status_code=404, detail="Evidence not found")
        if file_path is None or not file_path.is_file():
            raise HTTPException(status_code=404, detail="Evidence has not been uploaded")
        mime = row["mime"] or "application/octet-stream"
    audit(staff["id"], "download_file", item_id)
    return FileResponse(file_path, media_type=mime, filename="evidence")


def _alert_json(row: sqlite3.Row) -> dict:
    """Select explicit response fields so internal database columns never leak by accident."""
    return {
        "id": row["id"], "source": row["source"], "at": row["at"], "createdAt": row["created_at"],
        "appStatus": row["status"], "dispatchState": row["dispatch_state"],
        "location": _location(row), "assignedOfficerId": row["assigned_officer"],
        "assignedUnitId": row["assigned_unit"], "acknowledgedAt": row["acknowledged_at"],
        "closedAt": row["closed_at"],
    }


def _report_summary(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"], "caseCode": row["case_code"], "receivers": _json_list(row["receivers"]),
        "alertId": row["alert_id"],
        "status": row["status"], "createdAt": row["created_at"],
    }


def _require_receiver(row: sqlite3.Row | None, partner: str) -> None:
    """Return 404 for a missing or partner-forbidden report to avoid cross-partner enumeration."""
    if row is None or partner not in _json_list(row["receivers"]):
        raise HTTPException(status_code=404, detail="Report not found")


def _json_list(value: str | None) -> list:
    try:
        result = json.loads(value or "[]")
        return result if isinstance(result, list) else []
    except (TypeError, json.JSONDecodeError):
        return []


def _json_list_objects(value: str | None) -> list[dict]:
    return [x for x in _json_list(value) if isinstance(x, dict)]


def _json_object(value: str | None) -> dict | None:
    try:
        result = json.loads(value) if value else None
        return result if isinstance(result, dict) else None
    except (TypeError, json.JSONDecodeError):
        return None


def _location(row: sqlite3.Row) -> dict | None:
    if row["lat"] is None or row["lng"] is None:
        return None
    return {"lat": row["lat"], "lng": row["lng"], "accuracy": row["accuracy"]}


def _digits(value: str) -> str:
    return "".join(ch for ch in value if ch.isdigit())


def _normalize_phone(value: str) -> str:
    """Compare common local/E.164 forms without retaining the queried number in audit storage."""
    digits = _digits(value)
    if digits.startswith("251") and len(digits) == 12:
        return "0" + digits[3:]
    if len(digits) == 9 and digits.startswith("9"):
        return "0" + digits
    return digits
