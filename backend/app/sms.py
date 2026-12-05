"""Sending SMS. Everyone calls send_sms(); only SMS_MODE decides what really happens.

- SMS_MODE=console (default): prints the SMS in the terminal and keeps it in `sent`, for tests.
- SMS_MODE=gateway: really sends it through "SMS Gateway for Android" (free, open source:
  github.com/capcom6/android-sms-gateway) running on a phone with an Ethio telecom or Safaricom SIM.
  The SMS comes from that phone's number. Set SMS_GATEWAY_URL / _USER / _PASSWORD in backend/.env
  (see docs/BACKEND.md §4.3).
"""
import re
from datetime import datetime, timezone

import httpx

from app.config import settings
from app.db import connect


class DailyLimitReached(RuntimeError):
    """SMS_DAILY_LIMIT reached: the public demo link can't be used to spend all the airtime."""


def _check_limit() -> None:
    """Refuse if today's limit is reached (SMS_DAILY_LIMIT, 0 = none)."""
    if sms_left_today() == 0:
        raise DailyLimitReached(f"SMS_DAILY_LIMIT ({settings.sms_daily_limit}) reached for today")


def _count_one() -> None:
    """Count one SMS that really went out (a failed try costs no airtime, so it doesn't count)."""
    if not settings.sms_daily_limit:
        return
    day = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    with connect() as db:
        db.execute("INSERT INTO sms_count (day, sent) VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET sent = sent + 1", (day,))

def sms_left_today() -> int | None:
    """How many SMS can still go out today (SMS_DAILY_LIMIT), or None if there is no limit."""
    if not settings.sms_daily_limit:
        return None
    day = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    with connect() as db:
        row = db.execute("SELECT sent FROM sms_count WHERE day = ?", (day,)).fetchone()
    return max(0, settings.sms_daily_limit - (row["sent"] if row else 0))


sent: list[dict] = []  # console mode only: what would have been sent (tests check this)


def to_e164(phone: str) -> str:
    """Ethiopian numbers the way she types them → international: 0911223344 → +251911223344."""
    p = re.sub(r"[\s\-()]", "", phone)
    if p.startswith("+"):
        return p
    if p.startswith("00"):
        return "+" + p[2:]
    if p.startswith("251"):
        return "+" + p
    if p.startswith("0"):
        return "+251" + p[1:]
    return "+251" + p  # 911223344


def send_sms(phone: str, text: str) -> bool:
    if settings.sms_mode == "console":
        sent.append({"phone": phone, "text": text})
        print(f"[SMS console] to {phone}: {text}", flush=True)  # flush: shows at once, even in a log file
        return True
    if settings.sms_mode == "gateway":
        if not settings.sms_gateway_url:
            raise RuntimeError("SMS_MODE=gateway but SMS_GATEWAY_URL is empty (backend/.env)")
        _check_limit()
        body = {"textMessage": {"text": text}, "phoneNumbers": [to_e164(phone)]}
        if settings.sms_gateway_sim:
            body["simNumber"] = int(settings.sms_gateway_sim)  # dual-SIM phone: send with this SIM
        res = httpx.post(
            settings.sms_gateway_url,
            json=body,
            auth=(settings.sms_gateway_user, settings.sms_gateway_password),
            timeout=15,
        )
        res.raise_for_status()  # not 2xx → error → the Check-in alert is retried 30 s later
        try:
            _count_one()
        except Exception:  # the SMS DID go out: a counting problem must never make it look failed (= sent again)
            print("[SMS gateway] sent, but could not count it for the daily limit", flush=True)
        print("[SMS gateway] sent 1 SMS", flush=True)  # never the number or the text
        return True
    raise ValueError(f"Unknown SMS_MODE: {settings.sms_mode!r} (use console or gateway)")


if __name__ == "__main__":
    # Try the setup with one SMS:  .venv/bin/python -m app.sms 0911223344
    import sys

    number = sys.argv[1] if len(sys.argv) > 1 else ""
    if not number:
        sys.exit("Usage: .venv/bin/python -m app.sms <phone number>")
    send_sms(number, "Mela test: if you can read this, Mela can send SMS.")
    print(f"Done (SMS_MODE={settings.sms_mode}).")
