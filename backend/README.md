# Mela back end

FastAPI + SQLite. Every endpoint the app calls already exists and answers **501 "Not built yet"**.
501 means "try later" to the phone, so it keeps the data and nothing is lost. Build your part,
replace `not_built(...)`, add tests, and the app starts to work end to end.

## Run

```bash
cd backend
python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000 --no-access-log
```

- Try every endpoint by hand: **http://localhost:8000/docs**
- Tests: `python -m pytest -q` (each test gets its own empty database)
- With the front end running (`cd frontend && npm run dev`), the app's `/api` calls come here.

## Who builds what

Each person works in their own files, so you rarely touch the same file. Branch: `<name>/<part>`.

| Part | Files in `app/` | Done when |
|------|-----------------|-----------|
| **SOS & alerts**, 731 line, security (login, roles, audit) | `routers/alerts.py`, `routers/voice.py`, `security.py` | Hold SOS → alert row + SMS to police number; staff page without token refused |
| **Reports to EWLA**, partner dashboards | `routers/reports.py`, `routers/staff.py` | Report → app shows "Sent" with a case code; EWLA sees it, police don't |
| **Check-in** timer + SMS | `routers/trips.py`, `timer.py`, `checkin.py` | Check-in not ended in time → SMS to contacts and police |
| **Help** places near her, **Ask** guide | `routers/help.py`, `routers/guide.py` | Help → "places near me" comes from our server |
| **Navigate**: place search, walking routes | `routers/navigate.py` | Navigate works without the phone calling outside servers |

Shared files (`db.py`, `models.py`, `sms.py`, `main.py`): change them in a small pull request of its own and tell the team.

## Folder

```
backend/
  app/
    main.py        starts the app, creates the tables, includes every router
    config.py      settings from .env
    db.py          tables, connect(), insert_once()
    models.py      the JSON bodies the app sends (names match the front end)
    sms.py         send_sms(): console now, Android gateway to build
    stubs.py       not_built(): the 501 placeholder
    routers/       one file per part (see the table above)
  tests/           conftest.py (fresh database per test) + one test file per part
  requirements.txt exact versions
  .env.example     copy to .env (never commit .env)
```

## Rules for every endpoint

1. **Accepted → HTTP 200 with JSON** (at least `{}`). Only answer 2xx **after** the data is saved:
   2xx means "done" to the phone, and it deletes its copy.
2. **Accept the same request twice.** The phone resends when it gets no answer. Use the `id` in the body
   (`insert_once()` in `db.py`). A duplicate gets 200 again, never an error.
3. Any non-2xx means "try again later" to the phone. Use 4xx/5xx only for real problems.
4. `deviceId` is a random ID made on the phone, not her name or number. Never ask for her name.
5. `location` is `null` or `{ "lat": 9.0108, "lng": 38.7613, "accuracy": 20 }`.
6. **Never log message bodies or phone numbers** (they say what happened to her). Store as little as possible.
7. Times are ISO 8601 in UTC: `2026-12-05T09:30:00Z`.

## API the app calls

| Endpoint | Body (see `models.py`) | Answer |
|----------|------------------------|--------|
| `POST /api/alerts` | `AlertIn`: id, source (`sos`, `duress_pin`), deviceId, location, at | `{ "id" }`; SMS to `POLICE_ALERT_PHONE` |
| `POST /api/alerts/cancel` | `{ id, at }` | `{}`; keep the alert, mark cancelled, no more SMS |
| `POST /api/reports` | `ReportIn`: id, receivers, description, items (with sha256), contact, alertId | `{ "caseCode": "MEL-4821" }` |
| `POST /api/reports/{id}/contact` | `{ contact: { method, phone, safeTime, visitDate, codeWord } }` | `{}` |
| `POST /api/reports/{id}/files/{itemId}` | raw file bytes; check `sha256(body)` = item's sha256, else 400 | `{}` |
| `POST /api/trips` | `TripIn`: id, mode, vehicle or place, contacts (max 5), minutes, deadlineAt, lang | `{}` |
| `POST /api/trips/{id}/extend` | `{ deadlineAt }` → **set** it (not +=) | `{}` |
| `POST /api/trips/{id}/location` | `{ location }` → last known place | `{}` |
| `POST /api/trips/{id}/cancel` | `{ duress }`: false → stop, no SMS; true → SMS **now** | `{}` |
| `POST /api/staff/login` | `{ username, password }` | `{ "token" }` |
| `GET /api/staff/alerts`, `/reports`, `/reports/{id}`, `/trips`, `/files/{itemId}` | staff token | lists / one item |
| `GET /api/help/nearby?lat=&lng=` | | places near her |
| `GET /api/places/search?q=`, `GET /api/routes/walk?from=&to=` | | pass-through to OpenStreetMap |

Staff rules: bcrypt passwords, token on every staff request, EWLA staff see only EWLA reports,
police only police ones, every view and download written to `audit`.

The Check-in timer must **survive a restart**: keep `deadline_at` in the database and check every
30 seconds for active trips past their deadline.
