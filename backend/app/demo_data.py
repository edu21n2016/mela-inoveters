"""Fictional demo cases for the judges, so the partner portal is not empty on a fresh server.

Only when DEMO_DATA=1 (set in render.yaml for the hackathon demo; never in a real release).
Every name, place, phone number and story here is invented. Rows are added once: if a demo row
already exists it is left alone, so staff actions on it (accept, close) are kept until a restart.
"""
import datetime as dt
import json
import os

from app.db import connect
from app.routers.reports import _case_code

ADDIS = {"bole": (9.0108, 38.7613), "piassa": (9.0336, 38.7547), "megenagna": (9.0203, 38.8017), "merkato": (9.0107, 38.7369)}


def _ago(now: dt.datetime, minutes: int) -> str:
    return (now - dt.timedelta(minutes=minutes)).strftime("%Y-%m-%dT%H:%M:%SZ")


def seed_demo() -> bool:
    if os.getenv("DEMO_DATA") != "1":
        return False
    now = dt.datetime.now(dt.timezone.utc)
    alerts = [  # id, source, place, minutes ago, app status
        ("demo-a1", "sos", "bole", 4, "open"),
        ("demo-a2", "duress_pin", "megenagna", 12, "open"),
        ("demo-a3", "trip", "piassa", 26, "open"),
        ("demo-a4", "line731", None, 41, "open"),
        ("demo-a5", "sos", "merkato", 95, "cancelled"),
    ]
    reports = [  # id, receivers, minutes ago, description, contact, items, alert id
        ("demo-r1", ["ewla", "police"], 35,
         "Demo case (fictional): my husband hit me last night at home. My neighbour heard it. I want to know my rights.",
         {"method": "call", "phone": "0911000000", "safeTime": "morning", "codeWord": "Bread"},
         [("demo-i1", "note", "He took my phone for two hours and read my messages.", "bole"),
          ("demo-i2", "photo", "", "bole")], None),
        ("demo-r2", ["ewla"], 180,
         "Demo case (fictional): he keeps my salary and does not let me visit my family.",
         {"method": "visit", "visitDate": (now + dt.timedelta(days=2)).strftime("%Y-%m-%d")},
         [("demo-i3", "note", "This has happened every month since March.", None)], None),
        ("demo-r3", ["police"], 30, "Demo case (fictional): a man followed me from work to my house twice this week.",
         {"method": "sms", "phone": "0911000001", "safeTime": "evening"}, [("demo-i4", "audio", "", "piassa")], "demo-a1"),
        ("demo-r4", ["ewla"], 600, "", {"method": "app"}, [], None),
    ]
    with connect() as db:
        for aid, source, place, mins, status in alerts:
            lat, lng = ADDIS.get(place, (None, None))
            db.execute(
                "INSERT OR IGNORE INTO alerts (id, source, device_id, lat, lng, accuracy, at, status, created_at) "
                "VALUES (?, ?, 'demo-device', ?, ?, ?, ?, ?, ?)",
                (aid, source, lat, lng, 25 if lat else None, _ago(now, mins), status, _ago(now, mins)),
            )
        report_cols = {r["name"] for r in db.execute("PRAGMA table_info(reports)")}
        for rid, receivers, mins, text, contact, items, alert_id in reports:
            cols = {"id": rid, "case_code": _case_code(rid), "receivers": json.dumps(receivers), "description": text,
                    "contact_json": json.dumps(contact), "device_id": "demo-device", "created_at": _ago(now, mins)}
            if alert_id and "alert_id" in report_cols:
                cols["alert_id"] = alert_id
            db.execute(f"INSERT OR IGNORE INTO reports ({', '.join(cols)}) VALUES ({', '.join('?' * len(cols))})",
                       tuple(cols.values()))
            for iid, kind, note, place in items:
                lat, lng = ADDIS.get(place, (None, None))
                db.execute(
                    "INSERT OR IGNORE INTO items (id, report_id, type, mime, note, captured_at, time_zone, lat, lng, accuracy, size) "
                    "VALUES (?, ?, ?, ?, ?, ?, 'Africa/Addis_Ababa', ?, ?, ?, ?)",
                    (iid, rid, kind, {"photo": "image/jpeg", "audio": "audio/webm"}.get(kind), note,
                     _ago(now, mins + 600), lat, lng, 15 if lat else None, 48_000 if kind != "note" else None),
                )
    print("[demo] fictional demo cases ready", flush=True)
    return True
