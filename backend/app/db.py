"""SQLite database: the tables, a connection helper, and insert_once().

Simple for the hackathon; can move to PostgreSQL later.
Times are stored as ISO 8601 text in UTC.
"""
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone

from app.config import settings

SCHEMA = """
CREATE TABLE IF NOT EXISTS alerts (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL,            -- sos | duress_pin | trip | line731
  device_id TEXT,
  lat REAL, lng REAL, accuracy REAL,
  at TEXT,
  status TEXT NOT NULL DEFAULT 'open',   -- open | cancelled | handled
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  case_code TEXT UNIQUE,
  receivers TEXT NOT NULL,         -- JSON list: ["ewla"] or ["police","ewla"]
  description TEXT,
  contact_json TEXT,
  alert_id TEXT,
  device_id TEXT,
  status TEXT NOT NULL DEFAULT 'new',    -- new | accepted | closed
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS items (
  id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL,
  type TEXT,                       -- photo | audio | video | note
  mime TEXT,
  captured_at TEXT, time_zone TEXT,
  lat REAL, lng REAL,
  sha256 TEXT,                     -- seal made on the phone: keep it to prove the file is unchanged
  size INTEGER,
  file_path TEXT                   -- set when the file itself is uploaded
);
CREATE TABLE IF NOT EXISTS trips (
  id TEXT PRIMARY KEY,
  device_id TEXT,
  mode TEXT,                       -- car | place
  details_json TEXT,
  contacts_json TEXT,
  lang TEXT,
  started_at TEXT,
  deadline_at TEXT NOT NULL,
  last_lat REAL, last_lng REAL, last_at TEXT,
  status TEXT NOT NULL DEFAULT 'active', -- active | cancelled | alerted
  alerted_at TEXT
);
CREATE TABLE IF NOT EXISTS staff (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  partner TEXT NOT NULL            -- ewla | police
);
CREATE TABLE IF NOT EXISTS audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  staff_id INTEGER,
  action TEXT,
  target_id TEXT,
  at TEXT
);
"""


def now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def init_db() -> None:
    settings.db_path.parent.mkdir(parents=True, exist_ok=True)
    with connect() as db:
        db.executescript(SCHEMA)


@contextmanager
def connect():
    """with connect() as db: ...  Commits at the end, rolls back on error."""
    db = sqlite3.connect(settings.db_path)
    db.row_factory = sqlite3.Row
    try:
        yield db
        db.commit()
    finally:
        db.close()


def insert_once(db: sqlite3.Connection, table: str, row: dict) -> bool:
    """Insert a row unless its id already exists. Returns True if it was new.

    The phone resends a request when it got no answer, so every create must be safe twice.
    """
    cols = ", ".join(row)
    marks = ", ".join("?" for _ in row)
    cur = db.execute(f"INSERT OR IGNORE INTO {table} ({cols}) VALUES ({marks})", tuple(row.values()))
    return cur.rowcount == 1
