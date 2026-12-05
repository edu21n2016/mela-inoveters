"""SOS and emergency-PIN alerts (Turkeet). The phone already sends these."""
from app import sms
from app.db import connect

NOTE = {
    "id": "6f1c",
    "source": "sos",
    "deviceId": "b2a9",
    "location": {"lat": 9.0108, "lng": 38.7613, "accuracy": 20},
    "at": "2026-12-05T09:30:00Z",
}


def _row(alert_id="6f1c"):
    with connect() as db:
        return db.execute("SELECT * FROM alerts WHERE id = ?", (alert_id,)).fetchone()


def test_sos_is_saved_and_one_sms_is_printed(client):
    sms.sent.clear()
    res = client.post("/api/alerts", json=NOTE)
    assert res.status_code == 200
    assert res.json() == {"id": "6f1c"}
    row = _row()
    assert row["source"] == "sos"
    assert row["status"] == "open"
    assert row["device_id"] == "b2a9"
    assert row["lat"] == 9.0108
    assert row["lng"] == 38.7613
    assert len(sms.sent) == 1
    assert sms.sent[0]["phone"] == "0911000000"
    assert "SOS" in sms.sent[0]["text"]
    assert "9.01080, 38.76130" in sms.sent[0]["text"]


def test_the_same_sos_twice_is_still_one_row_and_one_sms(client):
    sms.sent.clear()
    note = {**NOTE, "id": "same-twice"}
    first = client.post("/api/alerts", json=note)
    second = client.post("/api/alerts", json=note)
    assert first.status_code == 200
    assert second.status_code == 200
    assert second.json() == {"id": "same-twice"}
    with connect() as db:
        count = db.execute("SELECT COUNT(*) FROM alerts WHERE id = 'same-twice'").fetchone()[0]
    assert count == 1
    assert len(sms.sent) == 1


def test_a_missing_id_is_filled_in(client):
    body = {k: v for k, v in NOTE.items() if k != "id"}
    res = client.post("/api/alerts", json=body)
    assert res.status_code == 200
    assert res.json()["id"]
    assert _row(res.json()["id"])["source"] == "sos"


def test_emergency_pin_is_saved_like_sos(client):
    sms.sent.clear()
    body = {**NOTE, "id": "duress-1", "source": "duress_pin", "location": None}
    res = client.post("/api/alerts", json=body)
    assert res.status_code == 200
    row = _row("duress-1")
    assert row["source"] == "duress_pin"
    assert row["lat"] is None
    assert len(sms.sent) == 1
    assert "emergency PIN" in sms.sent[0]["text"]
    assert "Location unknown" in sms.sent[0]["text"]


def test_a_broken_note_is_refused(client):
    res = client.post("/api/alerts", json={"id": "bad", "source": "hello"})
    assert res.status_code == 422
    assert _row("bad") is None


def test_cancel_marks_the_note_and_sends_no_sms(client):
    sms.sent.clear()
    client.post("/api/alerts", json={**NOTE, "id": "to-cancel"})
    assert len(sms.sent) == 1
    res = client.post("/api/alerts/cancel", json={"id": "to-cancel", "at": "2026-12-05T09:31:10Z"})
    assert res.status_code == 200
    assert res.json() == {"id": "to-cancel"}
    assert _row("to-cancel")["status"] == "cancelled"
    assert len(sms.sent) == 1
    again = client.post("/api/alerts/cancel", json={"id": "to-cancel", "at": "2026-12-05T09:31:10Z"})
    assert again.status_code == 200
    assert _row("to-cancel")["status"] == "cancelled"


def test_cancel_before_the_note_exists_is_kept_for_later(client):
    res = client.post("/api/alerts/cancel", json={"id": "not-yet", "at": "2026-12-05T09:31:10Z"})
    assert res.status_code == 404
