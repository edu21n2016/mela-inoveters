# Mela backend: what to build

This is the plan for Mela's server. The front end (the React web app in `frontend/`) is finished
and **already calls the endpoints below**. Build them exactly as written, and the app starts to work end to end.

- Stack: **Python 3.11+, FastAPI, SQLite** (simple for the hackathon; can move to PostgreSQL later).
- Runs on **http://localhost:8000**. The front end's dev server already forwards every `/api/...` call there
  (see `frontend/vite.config.js`), so there is no CORS setup.
- All times are **ISO 8601 in UTC** (`2026-12-05T09:30:00Z`). All bodies are **JSON**.

### Start here (back-end team)

1. Read the main [README](../README.md) and run the app once (`cd frontend && npm install && npm run dev`).
2. Read §2 (rules for every endpoint) and the part of §3 you own (§7 says who owns what).
3. The skeleton is ready in `backend/` (see [backend/README.md](../backend/README.md)): every endpoint exists and answers 501 until its owner builds it.
4. Test it as in §8 below.
5. When it runs online, connect the live site (§6.1).

---

## 1. What the server must do

| # | Job | Why it needs a server |
|---|-----|------------------------|
| 1 | **Receive alerts** (SOS, emergency PIN) | Police and EWLA must see them at once |
| 2 | **Receive reports** to EWLA | The phone keeps them until the server says "got it" |
| 3 | **Run the Check-in timer** and **send the SMS** if she does not check in | Must work even if her phone is off or taken |
| 4 | **731 silent line**: answer, record 3 minutes, send to police and EWLA | Works from any phone, without the app |
| 5 | **Partner dashboards** for EWLA and police | Staff see alerts, reports and trips |
| 6 | (later) **Search places and routes** for Navigate | So no outside company sees where she goes |

---

## 2. Rules that apply to every endpoint

1. **Answer with HTTP 200 and JSON** (at least `{}`) when the request is accepted.
2. **Accept the same request twice.** The phone has an offline queue (`frontend/src/lib/outbox.js`):
   if it gets no answer, it sends the same request again later. Use the `id` in the body:
   if you already have it, return 200 again and change nothing. **Never return an error for a duplicate**,
   or the phone keeps retrying forever.
3. Any non-2xx answer means "try again later" to the phone. Only use 4xx/5xx for real problems.
   And the opposite: **any 2xx means "done"**, and the phone deletes its copy. Never answer 2xx before the data is saved.
4. `deviceId` is a random ID made on the phone. It is **not** her name or phone number. Do not ask for her name.
5. `location` is either `null` or `{ "lat": 9.0108, "lng": 38.7613, "accuracy": 20 }` (accuracy in metres).
6. Store as little as possible, and never log message bodies (they contain what happened to her).

---

## 3. Endpoints the front end already calls

### 3.1 Alerts (SOS and emergency PIN)

**`POST /api/alerts`**: something is wrong *now*.

```json
{
  "id": "6f1c…",                       // always sent: a resend has the same id, so save it once
  "source": "sos",                     // sos | duress_pin | duress_pin_files | duress_pin_recheck
  "deviceId": "b2a9…",
  "location": { "lat": 9.0108, "lng": 38.7613, "accuracy": 20 },
  "at": "2026-12-05T09:30:00Z"
}
```

Server: save it, show it **at the top of the police and EWLA dashboards**, and send an SMS to the
police alert number (setting `POLICE_ALERT_PHONE`). `duress_*` means she was forced to type her PIN:
treat it like SOS. If there is no `id`, make one.
Answer: `{ "id": "<alert id>" }`

**`POST /api/alerts/cancel`**: she stopped the SOS with her PIN ("false alarm").

```json
{ "id": "6f1c…", "at": "2026-12-05T09:31:10Z" }
```

Server: mark the alert *cancelled by her*, keep it in the list (greyed out), and do not send more SMS.

> SOS also creates a **report** to `["police","ewla"]` with the 3-minute recording (see 3.2).

### 3.2 Reports to EWLA

**`POST /api/reports`**

```json
{
  "id": "a41e…",
  "createdAt": "2026-12-05T09:40:00Z",
  "receivers": ["ewla"],               // documents: ["ewla"]; SOS: ["police","ewla"]
  "description": "He threatened me again…",   // may be ""
  "items": [                           // metadata of attached files (the files themselves: 3.3)
    { "id": "c7…", "type": "photo", "mime": "image/jpeg", "note": "",
      "capturedAt": "2026-12-05T09:12:00Z", "timeZone": "Africa/Addis_Ababa",
      "location": null, "sha256": "3938d202…", "size": 184233, "imported": null }
  ],
  "contact": { "method": "app", "phone": "", "safeTime": "anytime", "visitDate": "", "codeWord": "" },
  "status": "waiting",
  "caseCode": null,
  "alertId": null,                     // SOS recording: the id of its SOS alert (show them together)
  "deviceId": "b2a9…"
}
```

Server: save it, give it a short **case code** that staff can say on the phone (e.g. `MEL-4821`),
and show it in the EWLA dashboard (and the police one if `"police"` is in `receivers`).
Answer: `{ "caseCode": "MEL-4821" }`. The app then shows "Sent".

`type` is `photo | audio | video | note`. `sha256` is the seal made on the phone at capture time:
**store it**, so later anyone can prove the file was not changed.

**`POST /api/reports/{id}/contact`**: she added a way to reach her *after* sending (optional).

```json
{ "contact": { "method": "call", "phone": "0911223344", "safeTime": "evening", "visitDate": "", "codeWord": "clinic" } }
```

`method` is `call | sms | visit | app`. `visitDate` is `YYYY-MM-DD` for an in-person appointment.
Staff must only call in her `safeTime` and must say her `codeWord`, never "EWLA" or "police".

### 3.3 Report files (new: front end still to be connected)

The phone keeps the files encrypted. The server needs a way to receive them:

**`POST /api/reports/{id}/files/{itemId}`**: body is the raw file bytes, header `Content-Type` = the item's `mime`.
Check that `sha256(body)` equals the item's `sha256`; if not, answer `400`. Accept the same file twice.

When this is ready, tell the front-end owner: `frontend/src/lib/reports.js` (the `TODO(backend step)`)
will upload each attached file after the report is accepted.

### 3.4 Check-in (timer + SMS)

**`POST /api/trips`**: she started a check-in.

```json
{
  "id": "e93b…",
  "mode": "car",                       // car | place
  "plate": "3-A12345", "colour": "white", "vehicleType": "vtTaxi",   // car only
  "place": "", "person": "",                                         // place only
  "note": "",
  "contacts": [ { "name": "Hana", "phone": "0911223344" } ],
  "minutes": 60,
  "startedAt": "2026-12-05T09:30:00Z",
  "deadlineAt": "2026-12-05T10:30:00Z",
  "location": { "lat": 9.0108, "lng": 38.7613, "accuracy": 20 },
  "lang": "am",                        // en | am | om | ti: write the SMS in this language
  "deviceId": "b2a9…"
}
```

Server: save it. When `deadlineAt` passes and the trip was **not cancelled**, send the SMS below
to **every contact and to the police alert number**, and mark the trip `alerted`.
`vehicleType` is one of `vtTaxi | vtRide | vtBajaj | vtBus | vtOther`.

| Endpoint | Body | Server does |
|----------|------|-------------|
| `POST /api/trips/{id}/extend` | `{ "deadlineAt": "2026-12-05T11:00:00Z", "minutes": 30 }` | set `deadlineAt` to the value sent (**not** `+= minutes`: the same message may arrive twice). `minutes` is only for information |
| `POST /api/trips/{id}/location` | `{ "location": {…} }` | keep as "last known place" (sent about every 2 minutes) |
| `POST /api/trips/{id}/cancel` | `{ "duress": false, "location": {…}, "at": "…" }` | `duress: false` → stop the timer, no SMS. **`duress: true`** (she typed the emergency PIN) → send the SMS **now** |

**The SMS** (built in `backend/app/checkin.py`; the app shows her the contacts' version as a preview).
Her contacts may never have heard of Mela, so it says who it is about (only if she gave a name), asks them
to **check on her first**, and to call the police only if they can't reach her and worry:

```
Mela safety check: Selam did not check in by 12:12 as planned. She was in this vehicle: Taxi, plate AA-3-B777, red.
Last known place: osm.org/?mlat=8.98171&mlon=38.88251. Please check that she is OK: call her on 0911223344 or reach
her another way. If you can't reach her and think she may not be safe, call the police on 991.
(Selam chose you as a trusted contact in Mela, a safety app.)
```

- `myName` and `myPhone` in `POST /api/trips` are **optional**. With no name the text says "someone who chose you
  as a trusted contact" and "they". Long values are cut (40 / 20 characters), never refused.
- The **police** get their own text ("Mela alert for the police: Selam … may not be safe", her phone if given,
  "her trusted contacts got an alert too"), in `POLICE_SMS_LANG` (Amharic by default).
- Contacts get it in the trip's `lang`. Time is Addis Ababa time (UTC+3). Last place = the newest `/location`.

Extend, location and cancel have no `id` in the body, so they must be safe to receive twice: extend sets
an absolute time, location keeps the last one, a second cancel changes nothing. An extend or location for
a trip that is already cancelled is ignored (200). A cancel for an unknown trip id answers 200 too.

**Built** (`routers/trips.py`, `timer.py`, `checkin.py`, tests in `tests/test_trips.py`). Two things the
others should know: a sent check-in alert is also saved in `alerts` with `source = 'trip'` and id
`trip-<trip id>` (so it shows on the police/EWLA alert list), and the SMS goes to the contacts and to
`POLICE_ALERT_PHONE` (set it in `backend/.env`).

**The timer must survive a server restart.** Do not keep it only in memory. Keep `deadlineAt` in the
database and run a loop every 30 seconds:
`SELECT trips WHERE status='active' AND deadlineAt <= now()` → send SMS → set `status='alerted'`.

### 3.5 731 silent line (works without the app)

She calls 731 (or, for the demo, a normal phone number), says nothing, and the line:

1. answers **silently** (no greeting, no beep),
2. **records 3 minutes**, then hangs up,
3. saves the recording with the caller's number and time,
4. creates an **alert + report** to `["police","ewla"]` (like SOS), with the recording attached,
5. sends an SMS to the police alert number: "Mela 731 silent call from 09xx… at 10:02. Recording in the dashboard."
6. if she linked her number to her trusted contacts in the app, sends each of them an SMS:
   "[Name] called Mela 731 at 10:02 and could not speak. She may be in danger. Call her or police 991."

**How the recording reaches people.** Ethiopia has no voice SMS, so the recording is never sent by SMS,
and never as a link (a basic phone can't open it, and a link can be forwarded to him):

| Who | Gets | Hears the recording |
|-----|------|---------------------|
| Police and EWLA | the SMS in step 5 | in the staff dashboard (3.6) |
| Her trusted contacts | the SMS in step 6 | later: an automatic call that plays the recording (needs a voice-call provider; the SMS Gateway app can't do it) |

Limits: a call carries **no location**, so the SMS says only who called and when. The server sees only
her number, so her contacts get an SMS only if she linked her number to them in the app beforehand.
For the demo: steps 1–6 with the test police number; say "the automatic call is next" in the pitch.

How to connect phone calls to the server: the telephony provider (or the demo phone, see 4.2) calls
your webhook, for example `POST /api/voice/incoming` when the call starts and
`POST /api/voice/recording` when the recording is ready. The exact body depends on the provider you choose.

**Built** (`routers/voice.py`). The server does not pick up the phone. The demo phone records for
3 minutes, then calls these two routes. Both refuse to run unless the header `X-Voice-Secret`
matches `VOICE_SECRET` in `backend/.env`. An empty secret answers **503**.

| Request | Body | Result |
|---------|------|--------|
| `POST /api/voice/incoming` | JSON `{"id", "caller", "at"}` | One `calls` row. The same id twice changes nothing. No SMS. |
| `POST /api/voice/recording?callId=` | Raw audio bytes. The path stays exactly this, so the 32 MB cap applies. | One alert (`source` `line731`), one report to `["police","ewla"]` with the recording attached, and one SMS. The same bytes again are still one SMS. |

`caller` is digits, optional leading `+`. There is no location. The SMS is
`Mela 731 silent call from 09… at <at>. Recording in the dashboard.` A recording that arrives
before its call answers **404**, so the phone keeps it and retries. A different recording for a
call that was already saved answers **400** and does not replace the file.

> A real short code like **731** must be approved by **Ethio telecom**. For the hackathon demo, use a
> normal SIM number and say "731" in the pitch.

### 3.6 Partner dashboards (staff only)

Staff log in; she never does. Suggested endpoints (the dashboard pages are a front-end task still to do):

| Endpoint | For |
|----------|-----|
| `POST /api/staff/login` `{ "username", "password" }` → `{ "token" }` | EWLA / police staff |
| `GET /api/staff/alerts?status=open` | live alerts, newest first, with map location |
| `GET /api/staff/reports?receiver=ewla` | reports for this partner |
| `GET /api/staff/reports/{id}` | one report with its files, seal check and contact rules |
| `PATCH /api/staff/reports/{id}` `{ "status": "accepted" \| "closed", "note" }` | case handling |
| `GET /api/staff/trips?phone=0911…` | police: find a trip by a contact's phone number |
| `GET /api/staff/files/{itemId}` | download a file (only for staff of a receiver of that report) |

Rules: passwords hashed (`bcrypt`), token on every staff request, **EWLA staff see only EWLA reports**,
police see only police reports and alerts, and every view/download is written to an **audit log**.

#### Staff security (ready for Tsio)

Turkeet owns `backend/app/security.py`. The login route and the dashboard pages stay in
`app/routers/staff.py` (Tsio). She never logs in. Call these functions; do not reimplement them.

| Function | What to do |
|----------|------------|
| `hash_password(password)` | Store the returned bcrypt string in `staff.password_hash`. The password itself is never stored. |
| `check_password(password, password_hash)` | On login. If the username does not exist, pass `None` as the hash. It still returns `False`, and it is not faster than a wrong password. |
| `make_token(staff_id, partner)` | After the password matches. `partner` is `ewla`, `police`, or `line`. Answer `{"token": "<that string>"}`. The token holds the staff id, the partner, and a 12-hour expiry. It holds nothing about her case. If `SECRET_KEY` is empty this raises **503** and staff login does not start. |
| `staff = Depends(require_staff("ewla"))` | On every staff route. Reads `Authorization: Bearer <token>`. Returns `{"id", "partner"}`. **401** if the token is missing, bad, or expired. **403** if it is a real token for the wrong partner. |
| `audit(staff_id, action, target_id)` | On every view and every download. One row: who, a short action (`view_report`, `download_file`), the id, the time. Do not pass her description, phone number, or the file. |

Use `staff["partner"]` from `require_staff` for every list and download. Do not trust `?receiver=`.
An EWLA token that asks for police reports is refused. A file download must also check that this
partner is one of that report's receivers. `require_staff` cannot know that by itself.

Put a long random `SECRET_KEY` in `backend/.env` (see `.env.example`). Never commit it.

Request limits are already installed in `app/main.py`: login is 10 POSTs a minute per address,
any other `POST /api` is 60 a minute (an SOS stays open), a JSON body is at most 1 MB, and a file
or a 731 recording is at most 32 MB.

### 3.7 Places and routes (privacy) ✅

Navigate asks our server first (`frontend/src/route/routing.js`), so outside servers never see her phone.
Only if our server cannot answer does the phone call OpenStreetMap itself (her position is still blurred).
Built in `backend/app/routers/navigate.py` (1 Nominatim request a second, 10-minute cache, nothing logged):

- `GET /api/places/search?q=Piassa&lat=9.01&lng=38.76` → forwards to Nominatim, returns the same list
- `GET /api/routes/walk?from=38.76,9.01&to=38.75,9.03` → forwards to the OSRM foot router

---

## 4. Sending SMS and receiving calls

### 4.1 One small module for SMS

Write `send_sms(phone, text)` in one file, with **two versions** chosen by a setting:

- `SMS_MODE=console`: just prints the SMS (for coding and tests),
- `SMS_MODE=gateway`: really sends it.

Everyone codes against `console`. Only the SMS owner works on `gateway`.

### 4.2 Choosing the real SMS / call service

Check these with your team and mentors; prices and Ethiopian support change, so confirm before building.

| Option | Good | Watch out |
|--------|------|-----------|
| **Android phone + local SIM + an SMS-gateway app** (open-source apps exist that let a server send SMS through the phone) | Cheap, works with Ethio telecom or Safaricom SIMs, good for a demo | The phone must stay on and charged |
| **SMS provider API** (a company that sends SMS for you) | Reliable, no phone needed | Check it delivers to Ethiopian numbers, and the cost |
| **Ethio telecom** short code + bulk SMS | The real 731 | Needs approval and time; not for the hackathon |

For the 731 demo, the same Android phone can **auto-answer and record** calls to its number, then
upload the recording to `POST /api/voice/recording`.

### 4.3 Real SMS for the demo: an Android phone as the sender (built)

`SMS_MODE=gateway` sends through **SMS Gateway for Android**, a free, open-source app
(github.com/capcom6/android-sms-gateway). The SMS comes from that phone's SIM number, normal SMS price.

1. On a spare Android phone with a SIM and some airtime: install the APK from
   https://github.com/capcom6/android-sms-gateway/releases (allow "install unknown apps").
2. In the app, turn on **Local Server**, tap **Start Service**. It shows the phone's IP and a username/password.
   The laptop must be on the **same Wi-Fi**. (Different networks: use the app's **Cloud Server** mode and
   `https://api.sms-gate.app/3rdparty/v1/messages` instead.)
3. In `backend/.env`:
   ```
   SMS_MODE=gateway
   SMS_GATEWAY_URL=http://<phone IP>:8080/message
   SMS_GATEWAY_USER=<from the app>
   SMS_GATEWAY_PASSWORD=<from the app>
   POLICE_ALERT_PHONE=<your own number for the demo, NOT the real police>
   ```
4. Restart the server, then test one SMS: `.venv/bin/python -m app.sms 09XXXXXXXX`
5. Demo: start a 1-minute Check-in (Minutes unit in `npm run dev`), let it run out → real SMS arrive.

Numbers can be typed as `09…`, `07…`, `+251…`; they are sent as `+251…`. Keep the phone charged and the app open.
If sending fails, the Check-in alert is retried every 30 seconds, so nothing is lost.

---

## 5. Data (tables)

```
alerts   (id, source, device_id, lat, lng, accuracy, at, status[open|cancelled|handled], created_at)
reports  (id, case_code, receivers, description, contact_json, device_id, created_at, status[new|accepted|closed])
items    (id, report_id, type, mime, captured_at, time_zone, lat, lng, sha256, size, imported_at, file_path)
trips    (id, device_id, mode, details_json, contacts_json, started_at, deadline_at,
          last_lat, last_lng, last_at, status[active|cancelled|alerted], alerted_at)
calls    (id, caller_phone, started_at, recording_path, alert_id, report_id)
staff    (id, username, password_hash, partner[ewla|police|line])
audit    (id, staff_id, action, target_id, at)
```

Files (recordings, photos) go in a folder outside the code (e.g. `backend/data/files/`), **not** in git.

---

## 6. Folder layout

```
backend/
  README.md          how to run, test, and who works in which file
  app/
    main.py          FastAPI app, includes the routers, creates tables, starts the timer loop
    config.py        settings from .env
    db.py            SQLite tables (§5), connect(), insert_once()
    models.py        the JSON bodies the app sends (§3)
    sms.py           send_sms() with console and gateway versions
    stubs.py         not_built(): the 501 placeholder
    security.py      staff login, roles, audit (Turkeet)
    timer.py         the 30-second Check-in loop (Eden)
    routers/
      alerts.py      3.1  (Turkeet)       voice.py     3.5  (Turkeet)
      reports.py     3.2, 3.3  (Tsio)     staff.py     3.6  (Tsio)
      trips.py       3.4  (Eden)          navigate.py  3.7  (Edi)
      guide.py       AI guide (Dagi)      help.py      places near her (Dagi)
  tests/             one test file per router (pytest + FastAPI TestClient)
  requirements.txt   fastapi, uvicorn, pydantic, python-dotenv, bcrypt, httpx, pytest
  .env.example       SMS_MODE, POLICE_ALERT_PHONE, SECRET_KEY (never commit the real .env)
```

Run: `cd backend && python -m venv .venv && . .venv/bin/activate && pip install -r requirements.txt && uvicorn app.main:app --reload --port 8000 --no-access-log`
then, in another terminal, `cd frontend && npm run dev`.

Open http://localhost:8000/docs for FastAPI's test page, where you can try every endpoint by hand.

### 6.1 Connect the live site (Netlify)

The live app (https://mela-inoveter.netlify.app/) calls `/api/...` on its own address. Today Netlify answers
those with 404, so the phone keeps everything queued and nothing is lost. To connect the server:

1. Put the server online with **HTTPS** (for example Render, Railway, Fly.io or a small VPS).
   SQLite on free hosts is often **wiped on every restart**: use a persistent disk, or PostgreSQL.
2. In `netlify.toml` (repo root), turn on the proxy block that is already there (remove the `#`):

   ```toml
   [[redirects]]
     from = "/api/*"
     to = "https://YOUR-SERVER.example.com/api/:splat"
     status = 200
     force = true
   ```

   It must stay **above** the `/*` rule. Netlify then forwards every `/api` call to the server, so the browser
   only ever talks to Netlify: no CORS setup, and the server address is not in the app.
3. Push to `main`. Check: open the live app, send a test report → *My reports* shows **"Sent"**.
4. Set the real settings (`SMS_MODE=gateway`, `POLICE_ALERT_PHONE`, `SECRET_KEY`) in the host's dashboard,
   never in git.

---

## 7. Who does what (5 people)

| Person | Owns | Files in `backend/app/` | First thing to show working |
|--------|------|-------------------------|-----------------------------|
| **Eden** | **Check-in** (3.4) | `routers/trips.py`, `timer.py` | A check-in not ended in time → SMS printed (console), then a real SMS (gateway) |
| **Dagi** | **AI guide** (`POST /api/guide/ask`) and **Help** places near her (`GET /api/help/nearby`) | `routers/guide.py`, `routers/help.py` | Help → "Show places near me" comes from our server |
| **Edi** | **Navigation**: place search, walking routes, safety data (3.7) | `routers/navigate.py` | Navigate works with no outside server called from the phone |
| **Tsio** | **Documents and reports** (3.2, 3.3), **EWLA and police dashboards** (3.6) | `routers/reports.py`, `routers/staff.py` | Report → app shows **"Sent"** with a case code; EWLA staff see it, police don't |
| **Turkeet** | **SOS and alerts** (3.1), **731 line** (3.5), **security** (login, roles, audit, limits) | `routers/alerts.py`, `routers/voice.py`, `security.py` | Hold SOS → alert row + SMS; a staff page without a token is refused |

Start order: Eden makes the skeleton (about 30 minutes) and pushes it. Everyone else then works in their own
files, so you rarely touch the same file. One branch per person (`backend/<part>`), small pull requests.
Hand-overs: Turkeet gives Tsio the staff login; Eden gives Turkeet `send_sms()`; Tsio gives Turkeet `/api/reports`.

The same plan, with each person's steps, is shared with the team as a document ("Mela backend: who builds what").

---

## 8. How to test each part (with the app open)

**Automated tests** (`cd backend && pytest`):

- Write **pytest** tests with FastAPI's `TestClient`, one file per router, in `backend/tests/`.
- Use `SMS_MODE=console`, so tests never send a real SMS.
- Each endpoint needs at least:
  1. a normal request → 200 and the right JSON,
  2. **the same request twice** → still 200, still one row (the phone's offline queue resends),
  3. a broken body → 4xx.
- Check-in timer: make a trip due, run one loop of the timer, check that the SMS was "sent" once and the trip is `alerted`.

**With the app open**, by hand:

1. **Reports:** Home → Report to EWLA → Send. The report in *My reports* changes from "Saved on this phone" to **"Sent"**.
2. **Check-in:** start one with 30 minutes, then use `POST /api/trips/{id}/extend` with a `deadlineAt` one minute
   from now, from the API docs page (`http://localhost:8000/docs`) → the SMS appears in the server console.
3. **Emergency PIN at "I'm OK":** type the emergency PIN → the SMS goes out **at once**.
4. **SOS:** hold SOS 3 s → alert appears; after 3 minutes a report with the recording appears.
   (In `npm run dev`, set `window.__melaSosMs = 10000` in the console for a 10-second recording.)
5. **Offline:** stop the server, send a report, start the server again → it arrives by itself when Mela is
   unlocked again or the Report tab is opened (reports are encrypted, so they only go while Mela is open).
   Alerts arrive by themselves within 30 seconds, even with Mela closed.
6. **Duplicates:** send the same `POST /api/reports` body twice → still one report, both answers 200.

---

## 9. Not in this version

- USSD menus (from the SRS): keep for after the hackathon.
- Real Ethio telecom short code 731 (needs approval).
- Pushing replies from EWLA back into the app (today staff reach her by call/SMS/visit, as she chose).
