"""Staff login, roles and audit.   OWNER: Turkeet   docs/BACKEND.md §3.6

Tsio owns the login route and the dashboard pages (`app/routers/staff.py`).
They call these functions. She never logs in here.

    hash_password(password) -> str
        bcrypt hash to store in staff.password_hash. Never store the password.

    check_password(password, password_hash) -> bool
        True only on a match. Pass None when the username does not exist:
        the check still runs bcrypt, then returns False, so a missing user
        is not faster than a wrong password.

    make_token(staff_id, partner) -> str
        Signed token. partner is "ewla", "police", or "line".
        Holds the staff id, the partner, and a 12-hour expiry. Nothing about her case.
        Raises 503 if SECRET_KEY is empty, so staff login does not start.

    staff = Depends(require_staff("ewla"))
        Reads Authorization: Bearer <token>. Returns {"id", "partner"}.
        401 if the token is missing, bad, or expired. 403 if the partner is wrong.
        Filter lists with staff["partner"], not the ?receiver= query.
        A file download must also check that this partner is a receiver of that report.

    audit(staff_id, action, target_id)
        One row on every view and download: who, the action, the id, the time.
        Do not pass her description, phone number, or file.

Request limits (installed on the app in main.py):
    POST /api/staff/login     10 per minute per address
    any other POST /api/...   60 per minute per address (an SOS stays open)
    JSON body                 1 MB
    file or 731 recording     32 MB   paths containing /files/, or /api/voice/recording
"""
import base64
import hashlib
import hmac
import json
import time
from collections import defaultdict

import bcrypt
from fastapi import HTTPException, Request

from app.config import settings
from app.db import connect, now

Partner = str  # "ewla" | "police" | "line"
PARTNERS = frozenset({"ewla", "police", "line"})

TOKEN_TTL_SECONDS = 12 * 60 * 60
BCRYPT_ROUNDS = 12

LOGIN_PATH = "/api/staff/login"
LOGIN_LIMIT = 10
LOGIN_WINDOW_SECONDS = 60
PUBLIC_POST_LIMIT = 60
PUBLIC_POST_WINDOW_SECONDS = 60
JSON_MAX_BYTES = 1_000_000
FILE_MAX_BYTES = 32 * 1024 * 1024

_dummy_hash: str | None = None
_hits: dict[str, list[float]] = defaultdict(list)


def hash_password(password: str) -> str:
    raw = _password_bytes(password)
    return bcrypt.hashpw(raw, bcrypt.gensalt(rounds=BCRYPT_ROUNDS)).decode("ascii")


def check_password(password: str, password_hash: str | None) -> bool:
    """True only when password matches the stored hash. None means no such user."""
    dummy = _missing_user_hash()
    stored = password_hash or dummy
    try:
        raw = password.encode("utf-8") if isinstance(password, str) else b""
        if not raw or len(raw) > 72:
            bcrypt.checkpw(b"missing-user", dummy.encode("ascii"))
            return False
        ok = bcrypt.checkpw(raw, stored.encode("utf-8"))
    except (ValueError, TypeError, AttributeError):
        bcrypt.checkpw(b"missing-user", dummy.encode("ascii"))
        return False
    if not password_hash:
        return False
    return ok


def make_token(staff_id: str | int, partner: Partner) -> str:
    """A signed token. 503 when SECRET_KEY is empty: staff login must not start."""
    if not isinstance(staff_id, (str, int)) or not str(staff_id):
        raise ValueError("staff id is required")
    staff_id = str(staff_id)
    if partner not in PARTNERS:
        raise ValueError("partner must be ewla, police, or line")
    secret = _secret()
    payload = _b64(json.dumps(
        {"id": staff_id, "partner": partner, "exp": int(time.time()) + TOKEN_TTL_SECONDS},
        separators=(",", ":"),
    ).encode("utf-8"))
    return payload + "." + _sign(payload, secret)


def require_staff(*partners: Partner):
    """FastAPI dependency: only logged-in staff of these partners get in.

    Returns {"id", "partner"}. Use that partner for every query. Do not trust ?receiver=.
    """
    if not partners or any(p not in PARTNERS for p in partners):
        raise RuntimeError("require_staff needs at least one of: ewla, police, line")
    allowed = frozenset(partners)

    def dependency(request: Request) -> dict:
        staff = _staff_from_header(request.headers.get("authorization"))
        if staff is None:
            raise HTTPException(
                status_code=401,
                detail="Staff login required",
                headers={"WWW-Authenticate": "Bearer"},
            )
        if staff["partner"] not in allowed:
            raise HTTPException(status_code=403, detail="Not allowed for this partner")
        return staff

    dependency.__name__ = "require_" + "_".join(partners)
    return dependency


def audit(staff_id: str, action: str, target_id: str | None = None) -> None:
    """One audit row. action is a short name such as view_report or download_file."""
    if not isinstance(staff_id, str) or not staff_id or not isinstance(action, str) or not action:
        raise ValueError("audit needs a staff id and an action")
    with connect() as db:
        db.execute(
            "INSERT INTO audit (staff_id, action, target_id, at) VALUES (?, ?, ?, ?)",
            (staff_id, action, target_id, now()),
        )


def clear_limits() -> None:
    """Forget rate-limit counts. Tests call this. A server restart clears them too."""
    _hits.clear()


class LimitMiddleware:
    """Rate limit and body size for /api POST routes. Other requests pass through."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope.get("method") != "POST":
            await self.app(scope, receive, send)
            return
        path = (scope.get("path") or "").rstrip("/") or "/"
        if not path.startswith("/api/"):
            await self.app(scope, receive, send)
            return
        if not _allow(path, scope):
            await _reject(send, 429, "Too many requests")
            return
        cap = _body_cap(path)
        declared = _content_length(scope)
        if declared is not None and (declared < 0 or declared > cap):
            await _reject(send, 413, "Request too large")
            return
        body, too_big = await _read_capped(receive, cap)
        if too_big:
            await _reject(send, 413, "Request too large")
            return
        await self.app(scope, _replay(body), send)


def _password_bytes(password: str) -> bytes:
    if not isinstance(password, str):
        raise ValueError("password is required")
    raw = password.encode("utf-8")
    # bcrypt only uses the first 72 bytes. Refuse a longer one so nothing is stored half-cut.
    if not raw or len(raw) > 72:
        raise ValueError("password length")
    return raw


def _missing_user_hash() -> str:
    global _dummy_hash
    if _dummy_hash is None:
        _dummy_hash = bcrypt.hashpw(b"mela-missing-user", bcrypt.gensalt(rounds=BCRYPT_ROUNDS)).decode("ascii")
    return _dummy_hash


def _secret() -> str:
    if not settings.secret_key:
        raise HTTPException(status_code=503, detail="Staff login is not configured")
    return settings.secret_key


def _b64(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64_decode(text: str) -> bytes | None:
    try:
        pad = "=" * (-len(text) % 4)
        return base64.urlsafe_b64decode(text + pad)
    except (ValueError, TypeError):
        return None


def _sign(payload_b64: str, secret: str) -> str:
    mac = hmac.new(secret.encode("utf-8"), payload_b64.encode("ascii"), hashlib.sha256).digest()
    return _b64(mac)


def _staff_from_header(header: str | None) -> dict | None:
    if not header:
        return None
    scheme, _, token = header.partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        return None
    return _open_token(token.strip())


def _open_token(token: str) -> dict | None:
    secret = settings.secret_key
    if not secret or token.count(".") != 1:
        return None
    payload_b64, sig = token.split(".", 1)
    expected = _sign(payload_b64, secret)
    if len(sig) != len(expected) or not hmac.compare_digest(expected, sig):
        return None
    raw = _b64_decode(payload_b64)
    if raw is None:
        return None
    try:
        data = json.loads(raw)
        exp = int(data["exp"])
        staff_id = data["id"]
        partner = data["partner"]
    except (ValueError, TypeError, KeyError):
        return None
    if not isinstance(staff_id, str) or not staff_id or partner not in PARTNERS:
        return None
    if exp <= int(time.time()):
        return None
    return {"id": staff_id, "partner": partner}


def _allow(path: str, scope) -> bool:
    now_s = time.monotonic()
    if path == LOGIN_PATH:
        limit, window, bucket = LOGIN_LIMIT, LOGIN_WINDOW_SECONDS, "login"
    else:
        limit, window, bucket = PUBLIC_POST_LIMIT, PUBLIC_POST_WINDOW_SECONDS, "post"
    client = scope.get("client")
    address = client[0] if client else "unknown"
    key = f"{bucket}:{address}"
    recent = [t for t in _hits[key] if now_s - t < window]
    if len(recent) >= limit:
        _hits[key] = recent
        return False
    recent.append(now_s)
    _hits[key] = recent
    return True


def _body_cap(path: str) -> int:
    if "/files/" in path or path == "/api/voice/recording":
        return FILE_MAX_BYTES
    return JSON_MAX_BYTES


def _content_length(scope) -> int | None:
    found = None
    for key, value in scope.get("headers") or []:
        if key.lower() != b"content-length":
            continue
        if found is not None:
            return -1
        try:
            found = int(value)
        except (TypeError, ValueError):
            return -1
    return found


async def _read_capped(receive, cap: int) -> tuple[bytes, bool]:
    chunks = []
    total = 0
    while True:
        message = await receive()
        if message["type"] != "http.request":
            continue
        chunk = message.get("body", b"")
        total += len(chunk)
        if total > cap:
            return b"", True
        chunks.append(chunk)
        if not message.get("more_body", False):
            return b"".join(chunks), False


def _replay(body: bytes):
    sent = False

    async def receive():
        nonlocal sent
        if sent:
            return {"type": "http.request", "body": b"", "more_body": False}
        sent = True
        return {"type": "http.request", "body": body, "more_body": False}

    return receive


async def _reject(send, status: int, detail: str) -> None:
    body = json.dumps({"detail": detail}).encode("utf-8")
    await send({
        "type": "http.response.start",
        "status": status,
        "headers": [
            (b"content-type", b"application/json"),
            (b"content-length", str(len(body)).encode("ascii")),
        ],
    })
    await send({"type": "http.response.body", "body": body, "more_body": False})
