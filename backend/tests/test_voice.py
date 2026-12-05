"""731 silent line (Turkeet). The demo phone calls these two webhooks. Numbers here are fictional."""
import json
from pathlib import Path

from app import sms
from app import config
from app.db import connect

SECRET = {"X-Voice-Secret": "test-only-voice-secret"}
AUDIO = b"fictional-731-recording"
CALLER = "0911555666"
AT = "2026-12-05T10:02:00Z"


def _incoming(client, call_id, caller=CALLER):
    return client.post("/api/voice/incoming", headers=SECRET, json={
        "id": call_id, "caller": caller, "at": AT,
    })


def _recording(client, call_id, data=AUDIO, content_type="audio/mpeg"):
    return client.post(
        f"/api/voice/recording?callId={call_id}",
        headers={**SECRET, "Content-Type": content_type},
        content=data,
    )


def test_a_call_is_saved_and_no_sms_is_sent_yet(client):
    sms.sent.clear()
    res = _incoming(client, "call-save")
    assert res.status_code == 200
    assert res.json() == {"id": "call-save"}
    with connect() as db:
        row = db.execute("SELECT * FROM calls WHERE id = 'call-save'").fetchone()
    assert row["caller_phone"] == CALLER
    assert row["started_at"] == AT
    assert row["alert_id"] is None
    assert sms.sent == []


def test_the_same_call_twice_is_still_one_row(client):
    sms.sent.clear()
    assert _incoming(client, "call-twice").status_code == 200
    assert _incoming(client, "call-twice", caller="0911999888").status_code == 200
    with connect() as db:
        count = db.execute("SELECT COUNT(*) FROM calls WHERE id = 'call-twice'").fetchone()[0]
        caller = db.execute("SELECT caller_phone FROM calls WHERE id = 'call-twice'").fetchone()[0]
    assert count == 1
    assert caller == CALLER
    assert sms.sent == []


def test_a_bad_caller_is_refused(client):
    res = client.post("/api/voice/incoming", headers=SECRET, json={
        "id": "call-bad", "caller": "not-a-number", "at": AT,
    })
    assert res.status_code == 422
    assert "not-a-number" not in res.text
    with connect() as db:
        assert db.execute("SELECT id FROM calls WHERE id = 'call-bad'").fetchone() is None


def test_a_missing_or_wrong_secret_is_refused(client):
    sms.sent.clear()
    missing = client.post("/api/voice/incoming", json={"id": "call-secret", "caller": CALLER, "at": AT})
    wrong = client.post(
        "/api/voice/incoming",
        headers={"X-Voice-Secret": "nope"},
        json={"id": "call-secret", "caller": CALLER, "at": AT},
    )
    assert missing.status_code == 401
    assert wrong.status_code == 401
    assert CALLER not in missing.text
    assert CALLER not in wrong.text
    with connect() as db:
        assert db.execute("SELECT id FROM calls WHERE id = 'call-secret'").fetchone() is None
    assert sms.sent == []


def test_recording_before_the_call_is_kept_for_later(client):
    sms.sent.clear()
    res = _recording(client, "call-not-yet")
    assert res.status_code == 404
    assert sms.sent == []


def test_recording_saves_an_alert_a_report_and_one_sms(client):
    sms.sent.clear()
    assert _incoming(client, "call-rec").status_code == 200
    res = _recording(client, "call-rec")
    assert res.status_code == 200
    body = res.json()
    assert body["id"] == "call-rec"
    assert body["alertId"] == "line-call-rec"
    assert body["reportId"] == "line-call-rec"
    assert body["caseCode"].startswith("MEL-")
    with connect() as db:
        alert = db.execute("SELECT * FROM alerts WHERE id = 'line-call-rec'").fetchone()
        report = db.execute("SELECT * FROM reports WHERE id = 'line-call-rec'").fetchone()
        item = db.execute("SELECT * FROM items WHERE id = 'line-call-rec-audio'").fetchone()
        call = db.execute("SELECT * FROM calls WHERE id = 'call-rec'").fetchone()
    assert alert["source"] == "line731"
    assert alert["status"] == "open"
    assert alert["lat"] is None
    assert json.loads(report["receivers"]) == ["police", "ewla"]
    assert CALLER in report["description"]
    assert item["type"] == "audio"
    assert Path(item["file_path"]).read_bytes() == AUDIO
    assert call["alert_id"] == "line-call-rec"
    assert call["recording_path"] == item["file_path"]
    assert len(sms.sent) == 1
    assert sms.sent[0]["phone"] == "0911000000"
    text = sms.sent[0]["text"]
    assert text == f"Mela 731 silent call from {CALLER} at {AT}. Recording in the dashboard."


def test_the_same_recording_twice_is_still_one_sms(client):
    sms.sent.clear()
    assert _incoming(client, "call-retry").status_code == 200
    first = _recording(client, "call-retry")
    second = _recording(client, "call-retry")
    assert first.status_code == 200
    assert second.status_code == 200
    assert second.json() == first.json()
    with connect() as db:
        alerts = db.execute("SELECT COUNT(*) FROM alerts WHERE id = 'line-call-retry'").fetchone()[0]
        reports = db.execute("SELECT COUNT(*) FROM reports WHERE id = 'line-call-retry'").fetchone()[0]
    assert alerts == 1
    assert reports == 1
    assert len(sms.sent) == 1


def test_a_different_recording_does_not_replace_the_file(client):
    sms.sent.clear()
    assert _incoming(client, "call-swap").status_code == 200
    assert _recording(client, "call-swap").status_code == 200
    swapped = _recording(client, "call-swap", data=b"other-bytes")
    assert swapped.status_code == 400
    with connect() as db:
        path = db.execute("SELECT file_path FROM items WHERE id = 'line-call-swap-audio'").fetchone()[0]
    assert Path(path).read_bytes() == AUDIO
    assert len(sms.sent) == 1


def test_a_recording_uses_the_file_size_cap_not_the_json_cap(client, monkeypatch):
    monkeypatch.setattr("app.security.JSON_MAX_BYTES", 120)
    assert _incoming(client, "call-cap").status_code == 200
    res = _recording(client, "call-cap", data=b"x" * 200)
    assert res.status_code == 200
    assert config.settings.files_dir.joinpath("line-call-cap-audio.evidence").read_bytes() == b"x" * 200  # this test's own folder
