"""Settings, read once from environment variables (and backend/.env if it exists)."""
import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BACKEND_DIR / ".env")


def _path(name: str, default: str) -> Path:
    p = Path(os.getenv(name, default))
    return p if p.is_absolute() else BACKEND_DIR / p


@dataclass(frozen=True)
class Settings:
    sms_mode: str = os.getenv("SMS_MODE", "console")  # console | gateway
    # SMS_MODE=gateway: "SMS Gateway for Android" (github.com/capcom6/android-sms-gateway) on a phone with a SIM.
    sms_gateway_url: str = os.getenv("SMS_GATEWAY_URL", "")  # e.g. http://192.168.1.20:8080/message
    sms_gateway_user: str = os.getenv("SMS_GATEWAY_USER", "")
    sms_gateway_password: str = os.getenv("SMS_GATEWAY_PASSWORD", "")
    sms_gateway_sim: str = os.getenv("SMS_GATEWAY_SIM", "")  # 1 or 2 = which SIM sends (dual-SIM); empty = phone default
    sms_daily_limit: int = int(os.getenv("SMS_DAILY_LIMIT", "0") or 0)  # 0 = no limit; a public demo should set one
    police_sms_lang: str = os.getenv("POLICE_SMS_LANG", "am")  # en | am | om | ti: language of the police SMS
    police_alert_phone: str = os.getenv("POLICE_ALERT_PHONE", "")
    secret_key: str = os.getenv("SECRET_KEY", "")
    voice_secret: str = os.getenv("VOICE_SECRET", "")  # voice.py refuses 731 webhooks when this is empty
    db_path: Path = _path("DB_PATH", "data/mela.db")
    files_dir: Path = _path("FILES_DIR", "data/files")


settings = Settings()
