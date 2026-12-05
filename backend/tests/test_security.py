"""Staff security (Turkeet): passwords, token, partner check, audit, request limits."""
import time
from dataclasses import replace

import pytest
from fastapi import HTTPException
from starlette.requests import Request

from app.config import settings
from app.db import connect
from app.security import (
    LOGIN_LIMIT,
    TOKEN_TTL_SECONDS,
    audit,
    check_password,
    clear_limits,
    hash_password,
    make_token,
    require_staff,
)


def _request(token: str | None) -> Request:
    headers = []
    if token is not None:
        headers.append((b"authorization", f"Bearer {token}".encode()))
    return Request({
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": "GET",
        "scheme": "http",
        "path": "/api/staff/reports",
        "raw_path": b"/api/staff/reports",
        "query_string": b"",
        "headers": headers,
        "client": ("127.0.0.1", 5000),
        "server": ("test", 80),
    })


def test_password_matches_only_the_one_that_was_hashed():
    stored = hash_password("correct-horse")
    assert check_password("correct-horse", stored) is True
    assert check_password("wrong-horse", stored) is False
    # No such user: still False, and the caller passes None so the check is not skipped.
    assert check_password("correct-horse", None) is False


def test_hash_password_refuses_an_empty_or_too_long_password():
    with pytest.raises(ValueError):
        hash_password("")
    with pytest.raises(ValueError):
        hash_password("x" * 73)


def test_make_token_refuses_when_secret_key_is_empty(monkeypatch):
    monkeypatch.setattr("app.security.settings", replace(settings, secret_key=""))
    with pytest.raises(HTTPException) as exc:
        make_token("staff-1", "ewla")
    assert exc.value.status_code == 503


def test_token_opens_only_the_partner_it_was_made_for():
    token = make_token("staff-1", "ewla")
    assert require_staff("ewla")(_request(token)) == {"id": "staff-1", "partner": "ewla"}
    assert require_staff("ewla", "police")(_request(token))["partner"] == "ewla"
    with pytest.raises(HTTPException) as wrong_desk:
        require_staff("police")(_request(token))
    assert wrong_desk.value.status_code == 403


def test_missing_or_tampered_token_is_refused():
    with pytest.raises(HTTPException) as missing:
        require_staff("ewla")(_request(None))
    assert missing.value.status_code == 401

    token = make_token("staff-1", "ewla")
    payload, sig = token.split(".", 1)
    flipped = ("A" if payload[-1] != "A" else "B")
    tampered = payload[:-1] + flipped + "." + sig
    with pytest.raises(HTTPException) as bad:
        require_staff("ewla")(_request(tampered))
    assert bad.value.status_code == 401


def test_expired_token_is_refused(monkeypatch):
    token = make_token("staff-1", "ewla")
    later = time.time() + TOKEN_TTL_SECONDS + 5
    monkeypatch.setattr("app.security.time.time", lambda: later)
    with pytest.raises(HTTPException) as exc:
        require_staff("ewla")(_request(token))
    assert exc.value.status_code == 401


def test_require_staff_needs_a_partner():
    with pytest.raises(RuntimeError):
        require_staff()


def test_audit_writes_one_row_and_not_the_case(client):
    audit("staff-1", "view_report", "report-9")
    with connect() as db:
        rows = db.execute(
            "SELECT staff_id, action, target_id FROM audit WHERE target_id = ?",
            ("report-9",),
        ).fetchall()
    assert len(rows) == 1
    assert dict(rows[0]) == {"staff_id": "staff-1", "action": "view_report", "target_id": "report-9"}


def test_a_normal_post_still_reaches_the_route(client):
    res = client.post("/api/alerts", json={
        "id": "6f1c", "source": "sos", "deviceId": "b2a9",
        "location": {"lat": 9.01, "lng": 38.76, "accuracy": 20},
        "at": "2026-12-05T09:30:00Z",
    })
    assert res.status_code == 200
    assert res.json() == {"id": "6f1c"}


def test_login_is_rate_limited(client):
    clear_limits()
    codes = [client.post("/api/staff/login", json={"username": "a", "password": "b"}).status_code
             for _ in range(LOGIN_LIMIT)]
    # Staff login is implemented: a fictional unknown account must fail authentication with 401
    # until the middleware begins rejecting requests after the configured number of attempts.
    assert codes == [401] * LOGIN_LIMIT
    blocked = client.post("/api/staff/login", json={"username": "a", "password": "b"})
    assert blocked.status_code == 429
    assert blocked.json()["detail"] == "Too many requests"


def test_json_body_over_the_limit_is_refused(client, monkeypatch):
    monkeypatch.setattr("app.security.JSON_MAX_BYTES", 100)
    too_big = client.post("/api/alerts", content=b"x" * 101)
    assert too_big.status_code == 413
    # A file upload uses the larger cap, so this body reaches the built route; the unknown item
    # then gets a 404 instead of the old 501 placeholder response.
    upload = client.post("/api/reports/r1/files/i1", content=b"x" * 101)
    assert upload.status_code == 404


def test_health_is_not_limited(client):
    assert client.get("/api/health").json() == {"ok": True}
