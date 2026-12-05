"""One place that sends SMS. Everyone calls send_sms(); nobody talks to an SMS service directly.

SMS_MODE=console → print to the terminal (coding and tests). The number is masked.
SMS_MODE=gateway → send through "SMS Gateway for Android" on a phone with a SIM (to build).
"""
from app.config import settings

sent: list[tuple[str, str]] = []  # tests read this to check what would have gone out


def mask(phone: str) -> str:
    return phone[:3] + "…" + phone[-2:] if len(phone) > 5 else "…"


def send_sms(phone: str, text: str) -> bool:
    """Returns True if the SMS really went out (or was printed in console mode)."""
    if not phone:
        return False
    if settings.sms_mode == "console":
        sent.append((phone, text))
        print(f"[SMS to {mask(phone)}] {text}")
        return True
    # TODO(gateway): POST to settings.sms_gateway_url with user/password; return True on 2xx.
    return False
