"""Contract tests for survivor-controlled report storage and evidence integrity.

All payloads and phone numbers here are fictional. These tests exercise retry behavior and make
sure the server never acknowledges a corrupted or mismatched evidence upload as successful.
"""
import hashlib

from app.db import connect


def _payload(report_id="report-test-01", content=b"fictional evidence"):
    return {
        "id": report_id,
        "createdAt": "2026-12-05T09:40:00Z",
        "receivers": ["ewla"],
        "description": "Fictional demo description",
        "items": [{
            "id": f"{report_id}-item", "type": "note", "mime": "text/plain",
            "note": content.decode(), "capturedAt": "2026-12-05T09:30:00Z",
            "timeZone": "Africa/Addis_Ababa", "location": None,
            "sha256": hashlib.sha256(content).hexdigest(), "size": len(content), "imported": None,
        }],
        "contact": {"method": "app", "phone": "", "safeTime": "anytime", "visitDate": "", "codeWord": ""},
        "deviceId": "fictional-device",
    }


def test_report_submission_is_idempotent_and_keeps_selected_receiver(client):
    body = _payload()
    first = client.post("/api/reports", json=body)
    second = client.post("/api/reports", json=body)
    assert first.status_code == second.status_code == 200
    assert first.json()["caseCode"] == second.json()["caseCode"]
    with connect() as db:
        assert db.execute("SELECT COUNT(*) FROM reports WHERE id = ?", (body["id"],)).fetchone()[0] == 1
        saved = db.execute("SELECT receivers FROM reports WHERE id = ?", (body["id"],)).fetchone()
        assert saved["receivers"] == '["ewla"]'
        assert db.execute("SELECT note FROM items WHERE id = ?", (body["items"][0]["id"],)).fetchone()["note"] == "fictional evidence"


def test_report_file_upload_checks_hash_size_and_mime_and_accepts_retry(client):
    body = _payload("report-test-02")
    assert client.post("/api/reports", json=body).status_code == 200
    url = f"/api/reports/{body['id']}/files/{body['items'][0]['id']}"
    content = b"fictional evidence"
    headers = {"Content-Type": "text/plain"}
    assert client.post(url, content=content, headers=headers).status_code == 200
    assert client.post(url, content=content, headers=headers).status_code == 200
    assert client.post(url, content=b"tampered", headers=headers).status_code == 400
    assert client.post(url, content=content + b"x", headers=headers).status_code == 400
    assert client.post(url, content=content, headers={"Content-Type": "image/png"}).status_code == 415


def test_report_contact_is_optional_and_update_is_repeatable(client):
    body = _payload("report-test-03")
    assert client.post("/api/reports", json=body).status_code == 200
    contact = {"contact": {"method": "call", "phone": "0911000000", "safeTime": "evening", "visitDate": "", "codeWord": "clinic"}}
    path = f"/api/reports/{body['id']}/contact"
    assert client.post(path, json=contact).status_code == 200
    assert client.post(path, json=contact).status_code == 200
    with connect() as db:
        import json
        saved = json.loads(db.execute("SELECT contact_json FROM reports WHERE id = ?", (body["id"],)).fetchone()["contact_json"])
        assert saved["phone"] == "0911000000"
