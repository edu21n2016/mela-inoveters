"""SQLite database: the tables from docs/BACKEND.md §5 and two small helpers.

Use it like this in a router:

    from app.db import connect, insert_once

    with connect() as db:
        is_new = insert_once(db, "alerts", {"id": body.id, "source": body.source, ...})

`with connect()` saves (commits) at the end of the block, or undoes everything if an error happens.
Add your own columns or tables to SCHEMA; tell the team in the pull request.
"""
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone

from app.config import settings

SCHEMA = """
CREATE TABLE IF NOT EXISTS alerts (
    id          TEXT PRIMARY KEY,
    source      TEXT NOT NULL,          -- sos | duress_pin | duress_pin_files | duress_pin_recheck | line731 | trip
    device_id   TEXT,
    lat REAL, lng REAL, accuracy REAL,
    at          TEXT NOT NULL,          -- when it happened on the phone (ISO 8601, UTC)
    status      TEXT NOT NULL DEFAULT 'open',   -- app status: open | cancelled | handled
    dispatch_state TEXT NOT NULL DEFAULT 'pending', -- police workflow: pending | dispatched | closed
    assigned_officer TEXT,                      -- authenticated police staff ID, never user supplied
    assigned_unit TEXT,
    acknowledged_at TEXT,
    closed_at   TEXT,
    created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reports (
    id           TEXT PRIMARY KEY,
    case_code    TEXT UNIQUE,
    receivers    TEXT NOT NULL,         -- JSON list: ["ewla"] or ["police","ewla"]
    description  TEXT NOT NULL DEFAULT '',
    contact_json TEXT,
    device_id    TEXT,
    status       TEXT NOT NULL DEFAULT 'new',   -- new | accepted | closed
    created_at   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS items (
    id           TEXT PRIMARY KEY,
    report_id    TEXT NOT NULL REFERENCES reports(id),
    type         TEXT NOT NULL,         -- photo | audio | video | note
    mime         TEXT,
    note         TEXT NOT NULL DEFAULT '', -- captured text evidence; may itself be sensitive
    captured_at  TEXT,
    time_zone    TEXT,
    lat REAL, lng REAL, accuracy REAL,
    sha256       TEXT,                  -- seal made on the phone: proves the file was not changed
    size         INTEGER,
    imported_at  TEXT,
    file_path    TEXT                   -- set when the file itself is uploaded
);

CREATE TABLE IF NOT EXISTS trips (
    id            TEXT PRIMARY KEY,
    device_id     TEXT,
    mode          TEXT,                 -- car | place
    details_json  TEXT,
    contacts_json TEXT,
    started_at    TEXT,
    deadline_at   TEXT,
    last_lat REAL, last_lng REAL, last_at TEXT,
    status        TEXT NOT NULL DEFAULT 'active',  -- active | cancelled | alerted | safe (checked in after the alert)
    alerted_at    TEXT
);

CREATE TABLE IF NOT EXISTS calls (
    id             TEXT PRIMARY KEY,
    caller_phone   TEXT,
    started_at     TEXT,
    recording_path TEXT,
    alert_id       TEXT,
    report_id      TEXT
);

CREATE TABLE IF NOT EXISTS staff (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    username      TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    partner       TEXT NOT NULL         -- ewla | police | line
);

CREATE TABLE IF NOT EXISTS audit (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    staff_id  TEXT,
    action    TEXT NOT NULL,            -- e.g. view_report, download_file
    target_id TEXT,
    at        TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sms_count (
    day   TEXT PRIMARY KEY,                 -- YYYY-MM-DD (UTC): how many SMS went out that day (no numbers, no text)
    sent  INTEGER NOT NULL DEFAULT 0
);

-- Who already got a Check-in SMS (alert or all-clear). A retry after a partial failure texts only
-- the people still missing, never the same person twice. Holds numbers: deleted with the trip data.
CREATE TABLE IF NOT EXISTS sms_sent (
    trip_id TEXT NOT NULL,
    kind    TEXT NOT NULL,              -- alert | safe
    phone   TEXT NOT NULL,
    at      TEXT NOT NULL,
    PRIMARY KEY (trip_id, kind, phone)
);

-- Append-only police workflow record. It stores accountable process facts; the narrative reason
-- is required for closure and is never updated in place after a dispatcher submits it.
CREATE TABLE IF NOT EXISTS alert_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    alert_id TEXT NOT NULL REFERENCES alerts(id),
    event_type TEXT NOT NULL, -- acknowledged | closed
    staff_id TEXT NOT NULL,
    unit_id TEXT,
    verification_method TEXT,
    verification_reference TEXT,
    cancellation_reason TEXT,
    created_at TEXT NOT NULL
);

-- Preserve a history of partner report decisions; a later status change must not erase the
-- earlier handling note. Notes are sensitive, so the portal never places them in request logs.
CREATE TABLE IF NOT EXISTS report_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    report_id TEXT NOT NULL REFERENCES reports(id),
    staff_id TEXT NOT NULL,
    status TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);

-- Enforce the audit record's immutability at the database layer as well as in the API.
CREATE TRIGGER IF NOT EXISTS alert_events_no_update
BEFORE UPDATE ON alert_events BEGIN SELECT RAISE(ABORT, 'alert event records are immutable'); END;
CREATE TRIGGER IF NOT EXISTS alert_events_no_delete
BEFORE DELETE ON alert_events BEGIN SELECT RAISE(ABORT, 'alert event records are immutable'); END;
"""


def now() -> str:
    """The time now, ISO 8601 in UTC, like the phone sends: 2026-12-05T09:30:00Z"""
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


@contextmanager
def connect():
    settings.db_path.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(settings.db_path)
    db.row_factory = sqlite3.Row  # rows work like dicts: row["id"]
    db.execute("PRAGMA foreign_keys = ON")
    try:
        yield db
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def init_db() -> None:
    """Create the tables if they don't exist yet. Runs when the server starts."""
    settings.files_dir.mkdir(parents=True, exist_ok=True)
    with connect() as db:
        db.execute("PRAGMA journal_mode = WAL")
        db.executescript(SCHEMA)
        # Existing local demo databases were created before text evidence had a dedicated column.
        # SQLite's additive migration keeps those databases usable without deleting any records.
        item_columns = {row["name"] for row in db.execute("PRAGMA table_info(items)")}
        if "note" not in item_columns:
            db.execute("ALTER TABLE items ADD COLUMN note TEXT NOT NULL DEFAULT ''")
        if "accuracy" not in item_columns:
            db.execute("ALTER TABLE items ADD COLUMN accuracy REAL")
        report_columns = {row["name"] for row in db.execute("PRAGMA table_info(reports)")}
        if "alert_id" not in report_columns:
            db.execute("ALTER TABLE reports ADD COLUMN alert_id TEXT")
        # Add police dispatch tracking without dropping existing SOS/check-in rows from demo DBs.
        alert_columns = {row["name"] for row in db.execute("PRAGMA table_info(alerts)")}
        alert_additions = {
            "dispatch_state": "TEXT NOT NULL DEFAULT 'pending'",
            "assigned_officer": "TEXT",
            "assigned_unit": "TEXT",
            "acknowledged_at": "TEXT",
            "closed_at": "TEXT",
        }
        for column, definition in alert_additions.items():
            if column not in alert_columns:
                db.execute(f"ALTER TABLE alerts ADD COLUMN {column} {definition}")
        # Alerts previously marked handled are already resolved; do not reopen them in the new
        # police workflow when their dispatch_state column is introduced with a pending default.
        db.execute("UPDATE alerts SET dispatch_state = 'closed' WHERE status = 'handled' AND dispatch_state = 'pending'")


def insert_once(db: sqlite3.Connection, table: str, row: dict) -> bool:
    """Insert a row unless one with the same primary key is already there.

    Returns True if it was new, False if it was a duplicate. The phone resends the same request
    when it gets no answer, so a duplicate is normal: answer 200 again and change nothing.
    """
    cols = ", ".join(row)
    marks = ", ".join("?" for _ in row)
    cur = db.execute(f"INSERT OR IGNORE INTO {table} ({cols}) VALUES ({marks})", tuple(row.values()))
    return cur.rowcount == 1


# Preserve the timestamp helper name used by this repository's original modules.
now_iso = now
