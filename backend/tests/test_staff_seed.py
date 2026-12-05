"""STAFF_ACCOUNTS makes partner logins at start-up (Render has no shell). Fictional accounts only."""
from app.staff_seed import seed_staff


def test_seeded_accounts_can_sign_in_and_are_not_made_twice(client):
    raw = "police.test:police:fictional-pass-1234; ewla.test:EWLA:fictional-pass-5678"
    assert seed_staff(raw) == ["police.test", "ewla.test"]
    assert seed_staff(raw) == []  # already there: left alone
    r = client.post("/api/staff/login", json={"username": "ewla.test", "password": "fictional-pass-5678"})
    assert r.status_code == 200
    assert client.post("/api/staff/login", json={"username": "ewla.test", "password": "wrong-password-0"}).status_code == 401


def test_bad_entries_are_skipped_without_printing_passwords(client, capsys):
    assert seed_staff("nopartner;x:judge:long-enough-pass;short:police:short;a:b") == []
    out = capsys.readouterr().out
    assert "long-enough-pass" not in out and "short:police" not in out


def test_demo_cases_show_in_the_portal_only_when_asked(client, monkeypatch):
    from app.demo_data import seed_demo
    assert seed_demo() is False  # DEMO_DATA not set
    monkeypatch.setenv("DEMO_DATA", "1")
    assert seed_demo() is True and seed_demo() is True  # second run adds nothing
    seed_staff("police.test:police:fictional-pass-1234;ewla.test:ewla:fictional-pass-5678")
    def token(u, p):
        return client.post("/api/staff/login", json={"username": u, "password": p}).json()["token"]
    police = {"Authorization": f"Bearer {token('police.test', 'fictional-pass-1234')}"}
    ewla = {"Authorization": f"Bearer {token('ewla.test', 'fictional-pass-5678')}"}
    alerts = client.get("/api/staff/alerts?status=all", headers=police).json()["alerts"]
    assert len([a for a in alerts if a["id"].startswith("demo-")]) == 5
    ewla_reports = client.get("/api/staff/reports?status=all", headers=ewla).json()["reports"]
    assert {r["id"] for r in ewla_reports} == {"demo-r1", "demo-r2", "demo-r4"}  # never the police-only case
    detail = client.get("/api/staff/reports/demo-r1", headers=ewla).json()
    assert detail["caseCode"].startswith("MEL-") and len(detail["items"]) == 2
