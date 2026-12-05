"""Integration checks for the police/EWLA staff APIs and current app payloads.

These tests create records through the same public endpoints used by the survivor app, then
exercise the authenticated partner endpoints that consume those records. That catches contract
drift between the frontend report/alert payloads and the staff portal backend.
"""
import hashlib
import uuid

from app.db import connect
from app.security import hash_password, make_token


def _staff(partner: str, suffix: str) -> tuple[str, str]:
    """Provision a uniquely named demo staff row under either supported ID schema."""
    username = f"{partner}-{suffix}-{uuid.uuid4().hex[:8]}"
    with connect() as db:
        id_column = next(row for row in db.execute("PRAGMA table_info(staff)") if row["name"] == "id")
        password_hash = hash_password("correct-horse-battery")
        if str(id_column["type"]).upper() == "INTEGER" and id_column["pk"]:
            cursor = db.execute(
                "INSERT INTO staff (username, password_hash, partner) VALUES (?, ?, ?)",
                (username, password_hash, partner),
            )
            staff_id = str(cursor.lastrowid)
        else:
            staff_id = f"{partner}-{uuid.uuid4()}"
            db.execute(
                "INSERT INTO staff (id, username, password_hash, partner) VALUES (?, ?, ?, ?)",
                (staff_id, username, password_hash, partner),
            )
    return staff_id, username
def _auth(staff_id: str, partner: str) -> dict[str, str]:
    """Build the same bearer header returned by /api/staff/login."""
    return {"Authorization": f"Bearer {make_token(staff_id, partner)}"}


def test_police_can_receive_acknowledge_and_audit_close_of_app_alert(client):
    """An app SOS flows into the police queue and follows FR-6.3/FR-6.4."""
    staff_id, _ = _staff("police", "dispatch")
    alert_id = f"staff-alert-{uuid.uuid4()}"
    created = client.post("/api/alerts", json={
        "id": alert_id,
        "source": "sos",
        "deviceId": "frontend-device-id",
        "location": {"lat": 9.0108, "lng": 38.7613, "accuracy": 20},
        "at": "2026-12-05T09:30:00Z",
    })
    assert created.status_code == 200

    headers = _auth(staff_id, "police")
    queued = client.get("/api/staff/alerts?status=pending", headers=headers)
    assert queued.status_code == 200
    alert = next(row for row in queued.json()["alerts"] if row["id"] == alert_id)
    assert alert["dispatchState"] == "pending"
    assert alert["location"] == {"lat": 9.0108, "lng": 38.7613, "accuracy": 20.0}

    accepted = client.post(
        f"/api/staff/alerts/{alert_id}/acknowledge",
        headers=headers,
        json={"unitId": "unit-12"},
    )
    assert accepted.status_code == 200
    assert accepted.json()["dispatchState"] == "dispatched"
    assert accepted.json()["assignedOfficerId"] == staff_id

    # Acknowledgement retries are idempotent for the same dispatcher and assigned unit.
    retry = client.post(
        f"/api/staff/alerts/{alert_id}/acknowledge",
        headers=headers,
        json={"unitId": "unit-12"},
    )
    assert retry.status_code == 200
    assert retry.json()["dispatchState"] == "dispatched"

    closed = client.post(
        f"/api/staff/alerts/{alert_id}/close",
        headers=headers,
        json={
            "safetyVerified": True,
            "verificationMethod": "responder",
            "verificationReference": "field-check-123",
            "cancellationReason": "Survivor reached and confirmed safe at the clinic.",
        },
    )
    assert closed.status_code == 200
    assert closed.json()["dispatchState"] == "closed"

    history = client.get(f"/api/staff/alerts/{alert_id}/history", headers=headers)
    assert history.status_code == 200
    events = history.json()["events"]
    assert [event["eventType"] for event in events] == ["acknowledged", "closed"]
    assert events[-1]["cancellationReason"] == "Survivor reached and confirmed safe at the clinic."


def test_police_report_access_matches_the_frontend_receiver_selection(client):
    """Only the explicitly selected report recipient can read detail and evidence."""
    police_id, police_username = _staff("police", "reports")
    ewla_id, _ = _staff("ewla", "reports")
    report_id = f"staff-report-{uuid.uuid4()}"
    file_bytes = b"fictional evidence for the staff integration test"
    digest = hashlib.sha256(file_bytes).hexdigest()
    item_id = f"staff-item-{uuid.uuid4()}"

    # This body mirrors frontend/src/lib/reports.js: unknown local-only fields are allowed,
    # while the receiver list is the survivor's explicit submission consent.
    submitted = client.post("/api/reports", json={
        "id": report_id,
        "createdAt": "2026-12-05T09:40:00Z",
        "receivers": ["police"],
        "description": "Fictional report body",
        "items": [{
            "id": item_id,
            "type": "photo",
            "mime": "image/jpeg",
            "note": "",
            "capturedAt": "2026-12-05T09:35:00Z",
            "timeZone": "Africa/Addis_Ababa",
            "location": {"lat": 9.02, "lng": 38.75, "accuracy": 12},
            "sha256": digest,
            "size": len(file_bytes),
            "imported": None,
        }],
        "contact": {"method": "app", "phone": "", "safeTime": "anytime", "visitDate": "", "codeWord": ""},
        "deviceId": "frontend-device-id",
        "status": "waiting",
        "caseCode": None,
    })
    assert submitted.status_code == 200
    case_code = submitted.json()["caseCode"]
    assert case_code.startswith("MEL-")

    # Ensure a real password login returns a token in the same shape the staff client consumes.
    login = client.post("/api/staff/login", json={
        "username": police_username,
        "password": "correct-horse-battery",
    })
    assert login.status_code == 200
    assert login.json()["partner"] == "police"
    police_headers = {"Authorization": f"Bearer {login.json()['token']}"}

    queue = client.get("/api/staff/reports?status=new", headers=police_headers)
    assert queue.status_code == 200
    row = next(report for report in queue.json()["reports"] if report["id"] == report_id)
    assert row["receivers"] == ["police"]
    assert row["caseCode"] == case_code

    detail = client.get(f"/api/staff/reports/{report_id}", headers=police_headers)
    assert detail.status_code == 200
    assert detail.json()["items"][0]["location"]["accuracy"] == 12.0

    uploaded = client.post(
        f"/api/reports/{report_id}/files/{item_id}",
        content=file_bytes,
        headers={"Content-Type": "image/jpeg"},
    )
    assert uploaded.status_code == 200
    downloaded = client.get(f"/api/staff/files/{item_id}", headers=police_headers)
    assert downloaded.status_code == 200
    assert downloaded.content == file_bytes

    # EWLA credentials cannot enumerate a report the survivor addressed only to police.
    forbidden = client.get(
        f"/api/staff/reports/{report_id}",
        headers=_auth(ewla_id, "ewla"),
    )
    assert forbidden.status_code == 404
    forbidden_file = client.get(
        f"/api/staff/files/{item_id}",
        headers=_auth(ewla_id, "ewla"),
    )
    assert forbidden_file.status_code == 404

    updated = client.patch(
        f"/api/staff/reports/{report_id}",
        headers=police_headers,
        json={"status": "accepted", "note": "Assigned for review."},
    )
    assert updated.status_code == 200
    assert updated.json()["status"] == "accepted"
    with connect() as db:
        saved = db.execute("SELECT status FROM reports WHERE id = ?", (report_id,)).fetchone()
        history = db.execute("SELECT staff_id, status, note FROM report_events WHERE report_id = ?", (report_id,)).fetchall()
    assert saved["status"] == "accepted"
    assert len(history) == 1
    assert dict(history[0]) == {"staff_id": police_id, "status": "accepted", "note": "Assigned for review."}
