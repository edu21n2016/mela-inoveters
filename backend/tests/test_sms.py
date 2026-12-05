"""SMS: phone number format and the real gateway request (no real SMS is sent here)."""
from dataclasses import replace

import pytest

from app import sms


def test_ethiopian_numbers_become_international():
    for typed in ["0911223344", "0911 22 33 44", "911223344", "251911223344", "+251911223344", "00251911223344"]:
        assert sms.to_e164(typed) == "+251911223344", typed
    assert sms.to_e164("0711223344") == "+251711223344"  # Safaricom


def test_gateway_sends_the_right_request(monkeypatch):
    calls = []

    class Ok:
        def raise_for_status(self):
            pass

    monkeypatch.setattr(sms, "settings", replace(sms.settings, sms_mode="gateway", sms_gateway_url="http://phone:8080/message",
                                                 sms_gateway_user="u", sms_gateway_password="p", sms_gateway_sim=""))
    monkeypatch.setattr(sms.httpx, "post", lambda url, **kw: calls.append((url, kw)) or Ok())
    assert sms.send_sms("0911223344", "hello") is True
    url, kw = calls[0]
    assert url == "http://phone:8080/message" and kw["auth"] == ("u", "p")
    assert kw["json"] == {"textMessage": {"text": "hello"}, "phoneNumbers": ["+251911223344"]}


def test_gateway_without_url_fails_loudly(monkeypatch):
    monkeypatch.setattr(sms, "settings", replace(sms.settings, sms_mode="gateway", sms_gateway_url=""))
    with pytest.raises(RuntimeError):
        sms.send_sms("0911223344", "hello")


def test_gateway_can_choose_the_sim(monkeypatch):
    calls = []

    class Ok:
        def raise_for_status(self):
            pass

    monkeypatch.setattr(sms, "settings", replace(sms.settings, sms_mode="gateway", sms_gateway_url="http://phone:8080/message",
                                                 sms_gateway_sim="2"))
    monkeypatch.setattr(sms.httpx, "post", lambda url, **kw: calls.append(kw) or Ok())
    sms.send_sms("0911223344", "hello")
    assert calls[0]["json"]["simNumber"] == 2


def test_daily_limit_stops_sending(client, monkeypatch):
    class Ok:
        def raise_for_status(self):
            pass

    monkeypatch.setattr(sms, "settings", replace(sms.settings, sms_mode="gateway", sms_gateway_url="http://phone:8080/message",
                                                 sms_gateway_sim="", sms_daily_limit=2))
    monkeypatch.setattr(sms.httpx, "post", lambda url, **kw: Ok())
    from app.db import connect
    with connect() as db:
        db.execute("DELETE FROM sms_count")
    assert sms.send_sms("0911223344", "1") and sms.send_sms("0911223344", "2")
    with pytest.raises(sms.DailyLimitReached):
        sms.send_sms("0911223344", "3")


def test_failed_send_does_not_use_the_daily_limit(client, monkeypatch):
    class Bad:
        def raise_for_status(self):
            raise httpx_error

    import httpx
    httpx_error = httpx.HTTPStatusError("401", request=httpx.Request("POST", "http://x"), response=httpx.Response(401))
    monkeypatch.setattr(sms, "settings", replace(sms.settings, sms_mode="gateway", sms_gateway_url="http://phone:8080/message",
                                                 sms_gateway_sim="", sms_daily_limit=2))
    monkeypatch.setattr(sms.httpx, "post", lambda url, **kw: Bad())
    from app.db import connect
    with connect() as db:
        db.execute("DELETE FROM sms_count")
    for _ in range(5):
        with pytest.raises(httpx.HTTPStatusError):
            sms.send_sms("0911223344", "x")
    assert sms.sms_left_today() == 2
