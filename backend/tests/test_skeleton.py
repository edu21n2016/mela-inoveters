"""The skeleton: server starts, tables exist, unbuilt endpoints answer 501 (phone keeps the data)."""
from app.db import connect, insert_once


def test_health(client):
    assert client.get("/api/health").json() == {"ok": True}


def test_tables_created(client):
    with connect() as db:
        names = {r["name"] for r in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    assert {"alerts", "reports", "items", "trips", "staff", "audit"} <= names


def test_insert_once_ignores_a_resend(client):
    row = {"id": "insert-once-test", "source": "sos", "at": "2026-12-05T09:30:00Z", "created_at": "2026-12-05T09:30:00Z"}
    with connect() as db:
        assert insert_once(db, "alerts", row) is True
        assert insert_once(db, "alerts", row) is False
        assert db.execute("SELECT COUNT(*) FROM alerts WHERE id = 'insert-once-test'").fetchone()[0] == 1


def test_alert_endpoint_accepts_the_current_app_payload(client):
    res = client.post("/api/alerts", json={
        "id": "skeleton-sos", "source": "sos", "deviceId": "demo-device",
        "location": {"lat": 9.01, "lng": 38.76, "accuracy": 20},
        "at": "2026-12-05T09:30:00Z",
    })
    assert res.status_code == 200
    assert res.json() == {"id": "skeleton-sos"}
