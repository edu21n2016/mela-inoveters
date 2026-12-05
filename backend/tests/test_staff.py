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

def test_ewla_and_police_queues_follow_each_report_receiver_selection(client):
    """EWLA and police each receive only reports explicitly addressed to them."""
    police_id, _ = _staff("police", "scope")
    ewla_id, _ = _staff("ewla", "scope")
    ids = {
        "ewla": f"ewla-only-{uuid.uuid4()}",
        "police": f"police-only-{uuid.uuid4()}",
        "shared": f"shared-{uuid.uuid4()}",
    }
    for key, receivers in (("ewla", ["ewla"]), ("police", ["police"]), ("shared", ["ewla", "police"])):
        response = client.post("/api/reports", json={
            "id": ids[key],
            "createdAt": "2026-12-05T09:40:00Z",
            "receivers": receivers,
            "description": "Fictional receiver-scope case",
            "items": [],
            "contact": None,
            "deviceId": "fictional-device",
        })
        assert response.status_code == 200

    police_queue = client.get("/api/staff/reports?status=all", headers=_auth(police_id, "police"))
    ewla_queue = client.get("/api/staff/reports?status=all", headers=_auth(ewla_id, "ewla"))
    assert police_queue.status_code == ewla_queue.status_code == 200
    police_ids = {report["id"] for report in police_queue.json()["reports"]}
    ewla_ids = {report["id"] for report in ewla_queue.json()["reports"]}
    assert ids["police"] in police_ids and ids["shared"] in police_ids
    assert ids["ewla"] not in police_ids
    assert ids["ewla"] in ewla_ids and ids["shared"] in ewla_ids
    assert ids["police"] not in ewla_ids


def test_closed_report_cannot_be_reopened_by_a_partner(client):
    """Partner workflow preserves terminal closure instead of silently reopening a case."""
    police_id, _ = _staff("police", "terminal")
    report_id = f"closed-report-{uuid.uuid4()}"
    client.post("/api/reports", json={
        "id": report_id,
        "createdAt": "2026-12-05T09:40:00Z",
        "receivers": ["police"],
        "description": "Fictional closed case",
        "items": [],
        "deviceId": "fictional-device",
    })
    headers = _auth(police_id, "police")
    closed = client.patch(
        f"/api/staff/reports/{report_id}",
        headers=headers,
        json={"status": "closed", "note": "Review complete."},
    )
    assert closed.status_code == 200
    reopened = client.patch(
        f"/api/staff/reports/{report_id}",
        headers=headers,
        json={"status": "accepted", "note": "Accidental reopen attempt."},
    )
    assert reopened.status_code == 409
def test_ewla_receives_and_processes_a_survivor_selected_submission_end_to_end(client):
    """Exercise the complete report-to-EWLA workflow over the real API routes.

    The survivor sends only evidence selected for formal submission. EWLA authenticates, reads
    only the report addressed to it, downloads a hash-verified file, and records handling actions.
    """
    ewla_id, ewla_username = _staff("ewla", "end-to-end")
    police_id, _ = _staff("police", "end-to-end")
    report_id = f"ewla-e2e-{uuid.uuid4()}"
    item_id = f"ewla-evidence-{uuid.uuid4()}"
    evidence = b"fictional, consented report attachment"
    digest = hashlib.sha256(evidence).hexdigest()

    # This is the survivor app's report contract. An EWLA-only receiver selection is the consent
    # boundary: the API must not make it visible to police staff.
    submitted = client.post("/api/reports", json={
        "id": report_id,
        "createdAt": "2026-12-05T10:15:00Z",
        "receivers": ["ewla"],
        "description": "Fictional incident summary selected for EWLA review.",
        "items": [{
            "id": item_id,
            "type": "audio",
            "mime": "audio/webm",
            "note": "",
            "capturedAt": "2026-12-05T10:10:00Z",
            "timeZone": "Africa/Addis_Ababa",
            "location": {"lat": 9.03, "lng": 38.74, "accuracy": 18},
            "sha256": digest,
            "size": len(evidence),
            "imported": None,
        }],
        "contact": {
            "method": "call",
            "phone": "0911000042",
            "safeTime": "14:00-16:00",
            "visitDate": "",
            "codeWord": "clinic",
        },
        "alertId": None,
        "deviceId": "fictional-survivor-device",
        "status": "waiting",
        "caseCode": None,
    })
    assert submitted.status_code == 200
    case_code = submitted.json()["caseCode"]

    # Staff login returns a role-bound bearer token; it never uses survivor credentials or PINs.
    login = client.post("/api/staff/login", json={
        "username": ewla_username,
        "password": "correct-horse-battery",
    })
    assert login.status_code == 200
    assert login.json()["partner"] == "ewla"
    ewla_headers = {"Authorization": f"Bearer {login.json()['token']}"}

    # The new report arrives in EWLA's queue and the detail response includes safe-contact
    # instructions so staff can plan a discreet response rather than calling at an unsafe time.
    queue = client.get("/api/staff/reports?status=new", headers=ewla_headers)
    assert queue.status_code == 200
    queued = next(row for row in queue.json()["reports"] if row["id"] == report_id)
    assert queued["caseCode"] == case_code
    assert queued["receivers"] == ["ewla"]

    detail = client.get(f"/api/staff/reports/{report_id}", headers=ewla_headers)
    assert detail.status_code == 200
    data = detail.json()
    assert data["description"] == "Fictional incident summary selected for EWLA review."
    assert data["contact"]["safeTime"] == "14:00-16:00"
    assert data["contact"]["codeWord"] == "clinic"
    assert data["items"][0]["sha256"] == digest
    assert data["items"][0]["location"]["accuracy"] == 18.0

    # The raw bytes are sent as a separate request. The server checks the seal before EWLA can
    # download them; a corrupted transfer is refused and does not become the stored evidence.
    upload_path = f"/api/reports/{report_id}/files/{item_id}"
    assert client.post(
        upload_path,
        content=evidence,
        headers={"Content-Type": "audio/webm"},
    ).status_code == 200
    assert client.get(
        f"/api/staff/files/{item_id}",
        headers=ewla_headers,
    ).content == evidence
    corrupted = client.post(
        upload_path,
        content=evidence + b"tampered",
        headers={"Content-Type": "audio/webm"},
    )
    assert corrupted.status_code == 400

    # The police partner cannot read a report whose receiver list contains EWLA only.
    police_headers = _auth(police_id, "police")
    assert client.get(
        f"/api/staff/reports/{report_id}",
        headers=police_headers,
    ).status_code == 404
    assert client.get(
        f"/api/staff/files/{item_id}",
        headers=police_headers,
    ).status_code == 404

    accepted = client.patch(
        f"/api/staff/reports/{report_id}",
        headers=ewla_headers,
        json={"status": "accepted", "note": "EWLA counselor assigned for safe-time follow-up."},
    )
    assert accepted.status_code == 200
    closed = client.patch(
        f"/api/staff/reports/{report_id}",
        headers=ewla_headers,
        json={"status": "closed", "note": "Fictional review completed."},
    )
    assert closed.status_code == 200

    history = client.get(f"/api/staff/reports/{report_id}", headers=ewla_headers)
    assert history.status_code == 200
    assert history.json()["status"] == "closed"
    assert [event["status"] for event in history.json()["handlingHistory"]] == ["accepted", "closed"]
    with connect() as db:
        audit_actions = {
            row["action"] for row in db.execute(
                "SELECT action FROM audit WHERE staff_id = ?", (ewla_id,)
            )
        }
    assert {"list_report", "view_report", "download_file", "report_accepted", "report_closed"} <= audit_actions
