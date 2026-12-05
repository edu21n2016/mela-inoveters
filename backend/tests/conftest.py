"""Every test gets a fresh database; staff auth and SMS use fictional test-only settings."""
import os

# Set before any app imports so direct security unit tests use a test key, never a real secret.
os.environ.setdefault("SECRET_KEY", "test-only-secret-key-0123456789abcdef")
os.environ.setdefault("POLICE_ALERT_PHONE", "0911000000")
# Shared secret for the 731 webhooks. A real one belongs in backend/.env, never in git.
os.environ.setdefault("VOICE_SECRET", "test-only-voice-secret")

import pytest
from fastapi.testclient import TestClient


@pytest.fixture
def client(tmp_path, monkeypatch):
    from app import config, sms
    from app.security import clear_limits
    clear_limits()

    # Each test gets a truly isolated DB/files directory so report and alert rows cannot leak
    # between test cases. The key and police phone are fictional and never leave the test process.
    test_settings = config.Settings(
        sms_mode="console",
        police_alert_phone="0911000000",
        secret_key="test-only-secret-key-0123456789abcdef",
        voice_secret="test-only-voice-secret",
        db_path=tmp_path / "test.db",
        files_dir=tmp_path / "files",
    )
    monkeypatch.setattr(config, "settings", test_settings)
    for mod in ("app.db", "app.sms", "app.security", "app.checkin", "app.routers.trips", "app.routers.voice"):
        monkeypatch.setattr(f"{mod}.settings", test_settings)
    sms.sent.clear()

    from app.main import app

    with TestClient(app) as c:
        yield c