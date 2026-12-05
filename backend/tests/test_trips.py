"""Check-in: the 4 endpoints, the timer and the SMS text (docs/BACKEND.md §3.4)."""
from dataclasses import replace

import pytest

from app import checkin, sms, timer
from app.db import connect


def trip(id="t1", deadline="2020-01-01T07:30:00.000Z", **extra):
    body = {
        "id": id, "mode": "car", "plate": "3-A12345", "colour": "white", "vehicleType": "vtTaxi",
        "place": "", "person": "", "note": "", "contacts": [{"name": "Hana", "phone": "0911000001"}],
        "minutes": 60, "startedAt": "2020-01-01T06:30:00.000Z", "deadlineAt": deadline,
        "location": {"lat": 9.0108, "lng": 38.7613, "accuracy": 20}, "lang": "en", "deviceId": "dev1",
    }
    return {**body, **extra}


def row(id):
    with connect() as db:
        return db.execute("SELECT * FROM trips WHERE id = ?", (id,)).fetchone()


@pytest.fixture(autouse=True)
def clean(client, monkeypatch):  # after `client`: each test has its own fresh database
    sms.sent.clear()
    monkeypatch.setattr(checkin, "settings", replace(checkin.settings, police_alert_phone="0911999999"))
    with connect() as db:
        db.execute("DELETE FROM trips")
        db.execute("DELETE FROM alerts")


def test_start_saves_once(client):
    assert client.post("/api/trips", json=trip()).json() == {}
    assert client.post("/api/trips", json=trip()).status_code == 200  # resend: fine, still one row
    r = row("t1")
    assert r["status"] == "active" and r["deadline_at"] == "2020-01-01T07:30:00Z"  # milliseconds removed
    assert (r["last_lat"], r["last_lng"]) == (9.0108, 38.7613)


def test_bad_body_is_rejected(client):
    assert client.post("/api/trips", json=trip(deadline="soon")).status_code == 422
    assert client.post("/api/trips", json={"id": "x"}).status_code == 422


def test_timer_sends_once_when_time_runs_out(client):
    client.post("/api/trips", json=trip("due"))
    client.post("/api/trips", json=trip("later", deadline="2999-01-01T00:00:00Z"))
    assert timer.check_due_trips() == 1
    assert timer.check_due_trips() == 0  # never twice
    assert [m["phone"] for m in sms.sent] == ["0911000001", "0911999999"]  # her contact, then the police (own text)
    assert row("due")["status"] == "alerted" and row("later")["status"] == "active"
    with connect() as db:
        assert db.execute("SELECT source FROM alerts WHERE id = 'trip-due'").fetchone()["source"] == "trip"


def test_sms_without_a_name_stays_anonymous(client):
    client.post("/api/trips", json=trip())
    client.post("/api/trips/t1/location", json={"location": {"lat": 9.03, "lng": 38.74}})
    timer.check_due_trips()
    assert sms.sent[0]["text"] == (
        "Mela safety check: someone who chose you as a trusted contact did not check in by 10:30 as planned. "
        "They were in this vehicle: Taxi, plate 3-A12345, white. Last known place: osm.org/?mlat=9.03000&mlon=38.74000. "
        "Please check that they are OK. "
        "If you can't reach them and think they may not be safe, call the police on 991.")
    assert "Hana" not in sms.sent[0]["text"]  # a contact's name is never in it; 07:30Z is 10:30 in Addis


def test_sms_with_her_name_and_phone(client):
    client.post("/api/trips", json=trip(myName="Selam", myPhone="0911223344"))
    timer.check_due_trips()
    text = sms.sent[0]["text"]
    assert text.startswith("Mela safety check: Selam did not check in by 10:30 as planned. She was in this vehicle")
    assert "call her on 0911223344 or reach her another way." in text
    assert text.endswith("(Selam chose you as a trusted contact in Mela, a safety app.)")


def test_police_get_their_own_text(client):
    client.post("/api/trips", json=trip(myName="Selam", myPhone="0911223344"))
    timer.check_due_trips()
    police = sms.sent[1]
    assert police["phone"] == "0911999999"
    assert police["text"].startswith("የመላ ማሳወቂያ ለፖሊስ፦ Selam") and "ስልኳ፦ 0911223344።" in police["text"]
    assert "trusted contact" not in police["text"]


def test_sms_in_her_language_for_a_place(client):
    client.post("/api/trips", json=trip(mode="place", place="Piassa", person="Abel", lang="am", location=None))
    timer.check_due_trips()
    text = sms.sent[0]["text"]
    assert text.startswith("የመላ የደህንነት ማሳወቂያ") and "በPiassa፣ ከAbel ጋር" in text and "አይታወቅም" in text


def test_extend_sets_the_new_time_and_is_safe_twice(client):
    client.post("/api/trips", json=trip())
    for _ in range(2):
        client.post("/api/trips/t1/extend", json={"deadlineAt": "2999-01-01T00:00:00Z", "minutes": 30})
    assert row("t1")["deadline_at"] == "2999-01-01T00:00:00Z"
    assert timer.check_due_trips() == 0


def test_cancel_stops_the_alert(client):
    client.post("/api/trips", json=trip())
    assert client.post("/api/trips/t1/cancel", json={"duress": False}).json() == {}
    assert timer.check_due_trips() == 0 and sms.sent == []
    assert row("t1")["status"] == "cancelled"
    # Late messages for an ended trip change nothing.
    client.post("/api/trips/t1/extend", json={"deadlineAt": "2999-01-01T00:00:00Z"})
    assert row("t1")["status"] == "cancelled"


def test_emergency_pin_cancel_alerts_now(client):
    client.post("/api/trips", json=trip(deadline="2999-01-01T00:00:00Z"))
    client.post("/api/trips/t1/cancel", json={"duress": True, "location": {"lat": 9.05, "lng": 38.76}})
    assert len(sms.sent) == 2 and "mlat=9.05000" in sms.sent[0]["text"] and "mlat=9.05000" in sms.sent[1]["text"]
    assert row("t1")["status"] == "alerted"
    client.post("/api/trips/t1/cancel", json={"duress": True})  # resent: no second SMS
    assert len(sms.sent) == 2


def test_unknown_trip_answers_200(client):
    for path, body in [("cancel", {"duress": False}), ("extend", {"deadlineAt": "2999-01-01T00:00:00Z"}),
                       ("location", {"location": {"lat": 9.0, "lng": 38.7}})]:
        assert client.post(f"/api/trips/nope/{path}", json=body).status_code == 200


def test_failed_sms_is_retried(client, monkeypatch):
    client.post("/api/trips", json=trip())

    def broken(phone, text):
        raise RuntimeError("gateway down")

    monkeypatch.setattr(checkin, "send_sms", broken)
    assert timer.check_due_trips() == 0
    assert row("t1")["status"] == "active"  # not lost: tried again on the next round
    monkeypatch.setattr(checkin, "send_sms", sms.send_sms)
    assert timer.check_due_trips() == 1


def test_checking_in_after_the_alert_sends_an_all_clear_once(client):
    client.post("/api/trips", json=trip(myName="Selam", myPhone="0911223344"))
    timer.check_due_trips()
    sms.sent.clear()
    for _ in range(2):  # resent by the phone: still one all-clear
        assert client.post("/api/trips/t1/cancel", json={"duress": False}).status_code == 200
    assert [m["phone"] for m in sms.sent] == ["0911000001", "0911999999"]
    assert sms.sent[0]["text"].startswith("Mela update: Selam checked in at ") and "says she is safe" in sms.sent[0]["text"]
    assert "You can call her on 0911223344 to be sure she is OK." in sms.sent[0]["text"]
    assert sms.sent[1]["text"].startswith("የመላ ማሻሻያ ለፖሊስ፦ Selam")
    assert row("t1")["status"] == "safe"


def test_emergency_pin_after_the_alert_sends_no_all_clear(client):
    client.post("/api/trips", json=trip())
    timer.check_due_trips()
    sms.sent.clear()
    client.post("/api/trips/t1/cancel", json={"duress": True})
    assert sms.sent == [] and row("t1")["status"] == "alerted"  # the alert stands


def test_new_trip_refused_when_daily_sms_limit_cannot_cover_it(client, monkeypatch):
    from app.routers import trips as trips_router
    monkeypatch.setattr(trips_router, "settings", replace(trips_router.settings, police_alert_phone="0911999999"))
    monkeypatch.setattr(sms, "settings", replace(sms.settings, sms_daily_limit=3))
    with connect() as db:
        db.execute("DELETE FROM sms_count")
        db.execute("INSERT INTO sms_count (day, sent) VALUES (strftime('%Y-%m-%d','now'), 2)")
    # 1 left, but Hana + the police number need 2: refused, nothing saved.
    res = client.post("/api/trips", json=trip("lim1"))
    assert res.status_code == 429 and res.json()["detail"] == "sms_limit"
    assert row("lim1") is None
    with connect() as db:
        db.execute("DELETE FROM sms_count")
    assert client.post("/api/trips", json=trip("lim1")).status_code == 200
    # A resend of a trip the server already has is never refused.
    with connect() as db:
        db.execute("INSERT INTO sms_count (day, sent) VALUES (strftime('%Y-%m-%d','now'), 3)")
    assert client.post("/api/trips", json=trip("lim1")).status_code == 200
    with connect() as db:
        db.execute("DELETE FROM sms_count")


def test_gateway_with_daily_limit_texts_each_person_once(client, monkeypatch):
    """The bug seen live: in gateway mode the SMS counter waited for the trip's write lock,
    'failed', and the same contact got the Check-in SMS every 30 s. Fictional numbers only."""
    calls = []

    class Ok:
        status_code = 200
        def raise_for_status(self): pass

    monkeypatch.setattr(sms.httpx, "post", lambda url, json, auth, timeout: calls.append(json["phoneNumbers"][0]) or Ok())
    gw = replace(sms.settings, sms_mode="gateway", sms_gateway_url="https://gateway.test/message", sms_daily_limit=10)
    monkeypatch.setattr(sms, "settings", gw)
    monkeypatch.setattr("app.db.settings", replace(gw))  # same database as the test
    client.post("/api/trips", json=trip())
    assert timer.check_due_trips() == 1
    for _ in range(3):
        assert timer.check_due_trips() == 0
    assert calls == ["+251911000001", "+251911999999"]  # her contact once, the police once
    assert row("t1")["status"] == "alerted"


def test_partial_failure_retries_only_who_is_missing(client, monkeypatch):
    sent = []
    fail_police = {"on": True}

    def fake(phone, text):
        if phone == "0911999999" and fail_police["on"]:
            raise RuntimeError("gateway busy")
        sent.append(phone)
        return True

    monkeypatch.setattr(checkin, "send_sms", fake)
    client.post("/api/trips", json=trip())
    assert timer.check_due_trips() == 0  # police failed: trip goes back to active
    assert timer.check_due_trips() == 0
    assert sent == ["0911000001"]  # the contact was NOT texted again on the retry
    fail_police["on"] = False
    assert timer.check_due_trips() == 1
    assert sent == ["0911000001", "0911999999"]
    assert timer.check_due_trips() == 0
