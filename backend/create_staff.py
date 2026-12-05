"""Provision one partner-portal staff account from an interactive terminal.

This avoids a public registration endpoint: only an operator with database/server access can
create a police or EWLA login. Passwords are entered without terminal echo and stored as bcrypt
hashes. Run from backend/: ``python create_staff.py``.
"""
import getpass
import sqlite3
import uuid

from app.db import connect, init_db
from app.security import hash_password


def main() -> None:
    """Prompt for a partner identity, validate the password, and insert one staff row."""
    init_db()
    username = input("Staff username: ").strip()
    partner = input("Partner (police / ewla / line): ").strip().lower()
    if not username or len(username) > 120:
        raise SystemExit("Username must contain 1 to 120 characters.")
    if partner not in {"police", "ewla", "line"}:
        raise SystemExit("Partner must be police, ewla, or line.")

    password = getpass.getpass("Password (at least 12 characters): ")
    repeated = getpass.getpass("Repeat password: ")
    if password != repeated:
        raise SystemExit("Passwords did not match.")
    if len(password) < 12:
        raise SystemExit("Password must contain at least 12 characters.")

    # Hash before opening the insert transaction; plaintext is never persisted or printed.
    password_hash = hash_password(password)
    try:
        with connect() as db:
            # Earlier versions of this repo used an INTEGER staff primary key; fresh databases
            # use TEXT IDs. Detect the installed schema so account setup works with either one.
            id_column = next(row for row in db.execute("PRAGMA table_info(staff)") if row["name"] == "id")
            if str(id_column["type"]).upper() == "INTEGER" and id_column["pk"]:
                db.execute(
                    "INSERT INTO staff (username, password_hash, partner) VALUES (?, ?, ?)",
                    (username, password_hash, partner),
                )
            else:
                db.execute(
                    "INSERT INTO staff (id, username, password_hash, partner) VALUES (?, ?, ?, ?)",
                    (str(uuid.uuid4()), username, password_hash, partner),
                )
    except sqlite3.IntegrityError as exc:
        # Do not include SQL parameters or password material in terminal errors.
        if "UNIQUE constraint failed: staff.username" in str(exc):
            raise SystemExit("That username is already provisioned.") from None
        raise
    print(f"Provisioned {partner} staff account: {username}")


if __name__ == "__main__":
    main()
