# Mela backend

FastAPI and SQLite API for survivor alerts and evidence reports, plus authenticated EWLA and police
staff endpoints. The survivor app chooses the report recipients; police can read a report only when
police is included in that saved receiver list.

## Run

~~~powershell
cd backend
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000 --no-access-log
~~~

The API docs are at http://localhost:8000/docs. Set a long random SECRET_KEY in backend/.env
before creating a staff account or enabling a deployed staff login. Never commit .env.

Create an account from an interactive terminal:

~~~powershell
cd backend
.\.venv\Scripts\python.exe create_staff.py
~~~

The script asks for police, ewla, or line; it hashes the password and does not expose a public
staff registration endpoint. It supports both the original integer staff ID schema and the newer
text ID schema.

## Survivor app endpoints

- POST /api/alerts stores an SOS or duress alert and sends the configured police SMS once.
  Retries with the same id do not create another alert or SMS.
- POST /api/alerts/cancel marks a known alert cancelled while keeping it in the police queue for
  accountable safety review.
- POST /api/reports stores a report, selected receivers, contact preferences, optional linked alert,
  and evidence metadata; it returns a stable caseCode.
- POST /api/reports/{reportId}/contact updates safe contact details.
- POST /api/reports/{reportId}/files/{itemId} accepts raw evidence bytes only when the supplied
  MIME type, size, and SHA-256 match the submitted metadata. Files are stored under FILES_DIR.

For complete JSON shapes, open /docs or inspect typed request models in app/models.py.
Report descriptions, contact details, notes, coordinates, and file bytes must never be logged.

## Staff API

Every route below except login needs Authorization: Bearer <token>. Tokens expire after 12 hours
and carry the partner role. The server derives access from that role; a query parameter cannot grant
access to another partner.

| Route | Purpose |
|---|---|
| POST /api/staff/login | Body {"username":"...","password":"..."}; returns bearer token, partner, and expiresIn. |
| GET /api/staff/alerts?status=pending&limit=50 | Police alert queue. status is pending, dispatched, closed, or all. |
| POST /api/staff/alerts/{alertId}/acknowledge | Police only. Body {"unitId":"unit-12"}; assigns the alert to the authenticated dispatcher and unit. |
| GET /api/staff/alerts/{alertId}/history | Police only. Reads immutable acknowledgement and closure events. |
| POST /api/staff/alerts/{alertId}/close | Police only. Requires safetyVerified, verificationMethod (survivor_pin or responder), optional verificationReference, and a mandatory cancellationReason. Only the assigned dispatcher may close a dispatched alert. |
| GET /api/staff/reports?status=new&limit=50 | Partner report queue. Police and EWLA see only reports addressed to their partner. |
| GET /api/staff/reports/{reportId} | Partner-scoped report detail and evidence metadata. |
| PATCH /api/staff/reports/{reportId} | Partner-scoped handling decision. Body {"status":"accepted","note":"..."}; status is accepted or closed. |
| GET /api/staff/files/{itemId} | Downloads evidence only for a parent report addressed to the authenticated partner. |
| GET /api/staff/trips?phone=... | Police-only lookup over trips already stored by the trip feature. The trip writer is still a separate implementation in this checkout. |

Alert closures require an accountable safety-check attestation and reason. The API records the
dispatcher and timestamp in append-only event history; it cannot independently verify that an
in-person check occurred. Staff reads, status changes, searches, and evidence downloads are audited.
An EWLA token cannot read a police-only report, and a police token cannot read an EWLA-only report.

## Tests

From backend/:

~~~powershell
.\.venv\Scripts\python.exe -m pytest -q
~~~

Tests use fictional data, console-mode SMS, and a fresh temporary database per test. Some unrelated
routes in this checkout (trip writing, voice line, help, guide, and navigation) remain stubs.