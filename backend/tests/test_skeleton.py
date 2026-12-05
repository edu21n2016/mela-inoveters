"""The skeleton: server starts, tables exist, unbuilt endpoints answer 501 (phone keeps the data)."""
from app.db import connect, insert_once


def test_health(client):
    assert client.get("/api/health").json() == {"ok": True}


def test_tables_created(client):
    with connect() as db:
        names = {r["name"] for r in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    assert {"alerts", "reports", "items", "trips", "staff", "audit"} <= names


def test_insert_once_ignores_a_resend(client):
    row = {"id": "a1", "source": "sos", "created_at": "2026-12-05T09:30:00Z"}
    with connect() as db:
        assert insert_once(db, "alerts", row) is True
        assert insert_once(db, "alerts", row) is False
        assert db.execute("SELECT COUNT(*) FROM alerts").fetchone()[0] == 1


def test_unbuilt_endpoint_answers_501(client):
    res = client.post("/api/alerts", json={"source": "sos"})
    assert res.status_code == 501
