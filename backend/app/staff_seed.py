"""Create partner-portal logins at start-up from the STAFF_ACCOUNTS setting.

Why: Render's free plan has no shell (create_staff.py cannot be run there) and its disk is wiped on
every restart, so the logins are made again each time the server starts.

STAFF_ACCOUNTS is a secret typed in Render's dashboard, never in git:
    police.bole:police:a-long-password-here;ewla.addis:ewla:another-long-password
One account per ';'. Each is username:partner:password (partner = police, ewla or line).
An account that already exists is left alone. Passwords need at least 12 characters and are
stored only as bcrypt hashes; nothing here prints a password.
"""
import os
import uuid

from app.db import connect
from app.security import hash_password

PARTNERS = {"police", "ewla", "line"}


def seed_staff(raw: str | None = None) -> list[str]:
    """Create the missing accounts; returns the usernames created (for the start-up log)."""
    raw = os.getenv("STAFF_ACCOUNTS", "") if raw is None else raw
    made = []
    for entry in filter(None, (e.strip() for e in raw.split(";"))):
        parts = entry.split(":", 2)
        if len(parts) != 3:
            print("[staff] skipped one STAFF_ACCOUNTS entry: use username:partner:password", flush=True)
            continue
        username, partner, password = parts[0].strip(), parts[1].strip().lower(), parts[2]
        if not username or partner not in PARTNERS or len(password) < 12:
            print(f"[staff] skipped {username or '?'}: partner must be police/ewla/line and the password 12+ characters", flush=True)
            continue
        with connect() as db:
            if db.execute("SELECT 1 FROM staff WHERE username = ?", (username,)).fetchone():
                continue
            # Same as create_staff.py: older databases use an INTEGER id, newer ones a TEXT id.
            id_col = next(r for r in db.execute("PRAGMA table_info(staff)") if r["name"] == "id")
            if str(id_col["type"]).upper() == "INTEGER":
                db.execute("INSERT INTO staff (username, password_hash, partner) VALUES (?, ?, ?)",
                           (username, hash_password(password), partner))
            else:
                db.execute("INSERT INTO staff (id, username, password_hash, partner) VALUES (?, ?, ?, ?)",
                           (str(uuid.uuid4()), username, hash_password(password), partner))
        made.append(username)
    if made:
        print(f"[staff] created {len(made)} login(s): {', '.join(made)}", flush=True)
    return made
