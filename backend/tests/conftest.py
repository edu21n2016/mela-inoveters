"""Every test gets a fresh, empty database in a temp folder, and SMS in console mode."""
import pytest
from fastapi.testclient import TestClient


@pytest.fixture
def client(tmp_path, monkeypatch):
    from app import config, sms

    test_settings = config.Settings(sms_mode="console", db_path=tmp_path / "test.db", files_dir=tmp_path / "files")
    monkeypatch.setattr(config, "settings", test_settings)
    for mod in ("app.db", "app.sms"):
        monkeypatch.setattr(f"{mod}.settings", test_settings)
    sms.sent.clear()

    from app.main import app

    with TestClient(app) as c:
        yield c
