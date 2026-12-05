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
    sms_gateway_url: str = os.getenv("SMS_GATEWAY_URL", "")
    sms_gateway_user: str = os.getenv("SMS_GATEWAY_USER", "")
    sms_gateway_password: str = os.getenv("SMS_GATEWAY_PASSWORD", "")
    police_alert_phone: str = os.getenv("POLICE_ALERT_PHONE", "")
    secret_key: str = os.getenv("SECRET_KEY", "")
    db_path: Path = _path("DB_PATH", "data/mela.db")
    files_dir: Path = _path("FILES_DIR", "data/files")


settings = Settings()
