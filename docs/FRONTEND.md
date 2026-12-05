# Mela front end: what is built and how it works

This explains what the app does today, screen by screen, and how it connects to the server.
Read it before you start the back end. The server's side is described in [BACKEND.md](BACKEND.md).

- Live site: https://mela-inoveter.netlify.app/ (updates by itself after every push to `main`)
- Code: `frontend/` (React 19 + Vite, installed on the phone as an app (PWA), works offline)

---

## 1. The idea in one minute

Mela looks like an ordinary calculator. Only someone who knows the secret way in sees the
real app: a private place to keep evidence, report to EWLA (free legal aid), send an SOS,
walk safer routes and set a Check-in timer.

- Everything she saves is **encrypted on her phone**. Without her PIN, nobody can open it.
- If someone forces her to open it, she types the **emergency PIN**. Instead of Mela, a simple period
  tracker (**My Cycle**) opens, with no Mela in it, and a silent alert goes out.
- Nothing is sent anywhere unless she asks for it (report, SOS, Check-in).
- With no internet, anything she sends **waits on the phone** and goes out by itself later.

---

## 2. Getting in and out

| What | How it works |
|---|---|
| **Calculator** | A real working calculator. It is the first screen and the "safe" screen. |
| **First time** | Tap `+` three times, then `=`. She sets her PIN, an emergency PIN, the language, and gets a 16-digit recovery code to write down. |
| **Open later** | Hold `+` for 1 second (or tap `+` three times quickly), type the PIN, press `=`. |
| **Emergency PIN** | Opens **My Cycle**, a working period tracker (`cycle/`), and sends a silent alert (`/api/alerts`). Nothing from Mela is shown or touched. |
| **Forgot PIN** | Type the 16-digit recovery code on the calculator. She sets a new PIN and keeps all her files. |
| **Quick exit** | Tap the orange ✕, press Back, or shake the phone. Back to the calculator at once. |
| **Auto lock** | Locks when the screen turns off or she switches apps. Every 3 minutes it asks for the PIN again (the rest of the screen is blurred). |
| **Wrong PINs** | Every 5 wrong PINs block all tries for a while, longer each time: 5, 5, 15, 30, then 1 hour for every 5 more. The right PIN resets it. The emergency PIN always works, and nothing is ever deleted. The calculator never shows the PIN or says "wrong". |

---

## 3. The screens

Tabs: a glass bar at the bottom on phones, a side menu on PC.

### Home
- **Hold for SOS** (3 seconds). Mela then
  1. sends a silent alert with her location to the police and EWLA,
  2. goes back to the calculator,
  3. records sound for 3 minutes in the background,
  4. saves the recording encrypted and sends it as a report.
  She can cancel it as a false alarm.
- **731 silent line**: live. The screen says 731; tapping it dials the demo SIM (`SHORT_CODE_DIAL` in `lib/numbers.js`) until Ethio telecom connects the real short code. If the line ever stops answering, set `SHORT_CODE_LIVE` to `false` and the app shows "Coming soon" instead.
- **Report to EWLA** opens as a glass pop-up, so she can report without leaving Home.
- **Capture**: photo, voice, video and written note, all recorded inside Mela, so nothing goes
  to the phone's gallery. Voice and video can use a black "dark screen": the phone looks
  switched off, and a double tap stops it. She can also import from the gallery.
- **My files**: the files stay hidden behind logo tiles until she types her PIN. Then she can
  view, add to a report or delete them (deleting asks for the PIN).

### Report
- Explains EWLA (free legal help, address, phone) and who gets the report (**EWLA only**).
- She writes what happened (optional), picks files to attach (or adds a new photo, voice, video or note right there, ticked at once), and taps **Send report to EWLA**.
- A glass **"Thank you for reporting"** pop-up opens in the middle of the screen. It offers
  (optional, never required) a phone number, a safe time to call and a code word.
  Asking only *after* sending is on purpose: asking first can scare her away.
- **My reports** (behind the PIN): each report's status (sent, or waiting for internet) and Withdraw.

### Navigate
- Search where she is and where she is going. The app compares walking routes on a map.
- In the demo area (Arat Kilo → Piassa), each route gets a **safety score with reasons**
  ("lit street", "near a police post"). Elsewhere it shows walking time only.
- **Navigate** starts full-screen, turn-by-turn walking directions inside Mela, so there's no
  Google history.
- Uses free OpenStreetMap services. Her position is blurred first (about 1 km for search, about
  100 m for the route start).

### Check-in
- Before a ride or a meeting she enters the **car** (plate, colour, type) or the **place**,
  one or more trusted contacts, and a time (presets or a custom time up to 14 days).
- She sees a preview of the SMS her contacts would get. It never names her.
- **The real timer runs on the server**, so the alert still goes out if her phone is switched
  off or taken. If she doesn't check in with her PIN in time, the server alerts her contacts.
- Typing the emergency PIN to "check in" looks normal but alerts at once.
- While the trip runs, the app sends her location when the trip opens and then every 2 minutes while Mela stays open (it locks quickly, so the server mostly gets the start and the last location she sent).
- If the server hasn't confirmed the trip (no internet), the screen says clearly that she is
  **not protected yet**.

### Help
- Emergency numbers (police 991, 7711 GBV line, EWLA) with call buttons.
- Real nearby hospitals, clinics and police stations from OpenStreetMap, nearest first, with
  filter chips.

### Ask (top bar)
- "Ask Mela" is an offline app-help assistant. It matches supported questions in English, Amharic,
  Afaan Oromo and Tigrinya, and answers in the question's language. If it cannot identify the
  question's language, it uses the selected app language (`guide/answers.js`). Nothing she types is
  sent or saved; unsupported questions get a localized reminder of what it can help with.

### Settings (gear button)
- Language, "add my location to evidence", the quick-exit tip, and making a new recovery code.
  It has its own ✕ to close.

---

## 4. Languages

English, Amharic, Afaan Oromo and Tigrinya. All text is in `src/i18n/strings.js`. If a line
is missing in one language, the app shows the English line instead.
Still in English: Oromo place data and dates (needs a native speaker).

---

## 5. Privacy and safety: how it is done

| Topic | How |
|---|---|
| Encryption | Web Crypto (AES-GCM). A random vault key locks the files. That key is stored twice: once locked with the PIN, once with the recovery code. The PIN itself is never stored. (`lib/crypto.js`, `lib/pin.js`) |
| Evidence proof | Every file gets its time, place (optional) and a SHA-256 "seal", so the server can check that it wasn't changed. (`lib/evidence.js`) |
| Storage | IndexedDB on the phone. (`lib/db.js`) |
| Hidden calculator | The calculator code contains no Mela text. The private screens load only after the PIN. |
| Location | Asked only when needed; blurred before anything goes to outside map services. |
| No traces | No gallery files, no downloads, no browser "save password" prompt, no console logs in the real build. |

---

## 6. Offline sending (the "outbox")

Everything the phone sends goes through `lib/outbox.js`:

1. The message is saved on the phone first.
2. The app tries to send it now, again every 30 seconds, and again when the internet comes back.
3. **Server answers 2xx → done, the copy is deleted. Anything else → kept and retried.**
4. Alerts (SOS, emergency PIN) always go first.

That is why, while the server is not running, you see `ECONNREFUSED ... :8000` in the
`npm run dev` terminal. That's normal: the messages are waiting.
Reports use the same idea in `lib/reports.js` (they show "waiting for internet").

---

## 7. What the server must answer (the back-end work)

All requests are `POST` with JSON. The exact fields are in [BACKEND.md §3](BACKEND.md).

| Endpoint | Sent when | Code |
|---|---|---|
| `/api/alerts` | SOS, or the emergency PIN anywhere | `lib/sos.js`, `lib/alerts.js` |
| `/api/alerts/cancel` | She cancels an SOS (false alarm) | `lib/sos.js` |
| `/api/reports` | She sends a report | `lib/reports.js` |
| `/api/reports/{id}/contact` | She adds her phone number after sending | `lib/reports.js` |
| `/api/trips` | Check-in starts | `lib/trips.js` |
| `/api/trips/{id}/extend` | She adds time (sends the new end time) | `lib/trips.js` |
| `/api/trips/{id}/location` | Every ~2 minutes during a trip | `lib/trips.js` |
| `/api/trips/{id}/cancel` | She checks in (`duress: true` if the emergency PIN was used) | `lib/trips.js` |

Not connected yet on the phone side:
- **File upload** with reports (`/api/reports/{id}/files/{itemId}`, BACKEND §3.3). Files stay on the phone for now.
- **Withdraw** a report is only on the phone for now.
- **Places and routes through our own server** instead of OpenStreetMap directly (BACKEND §3.7).

Rule for the back end: answer **2xx only after the data is safely saved**, and accept the
same message twice without harm, because the phone may resend it.

In development, Vite forwards `/api/...` to `http://localhost:8000` (`vite.config.js`).
For the live site, see BACKEND §6.1.

---

## 8. Look and feel

- Warm sand background with a soft orange glow; frosted-glass cards and pop-ups.
- Glass switches (Car or ride / Place or meeting): the chosen side is orange, the other light orange glass.
- Font: Atkinson Hyperlegible (made for easy reading). Colours meet WCAG contrast; touch targets are at least 44 px; reduced motion is respected.
- Checked at 320 px (small phone), 390 px (phone), 768 px (tablet) and 1280 px (PC): no sideways scrolling, and the recovery code and pop-ups fit.
- All styles are in `src/styles.css`.

---

## 9. Where things are

```
frontend/src/
  App.jsx               which screen shows: calculator, setup, recover, vault, decoy
  calculator/           the calculator and the secret way in
  vault/                the private screens
    Vault.jsx           top bar, tabs, settings
    Records.jsx         Home: SOS, report card, capture, My files
    Capture.jsx         camera, voice, video, dark screen
    Report.jsx          Report tab and the thank-you pop-up
    Route.jsx           Navigate: search, map, routes
    Navigator.jsx       full-screen walking directions
    SafeTrip.jsx        Check-in
    Help.jsx            emergency numbers and nearby places
    Setup.jsx, Recover.jsx, Relock.jsx   first-time setup, forgot PIN, 3-minute PIN check
  ui/                   shared parts: icons, PIN pop-up, SOS button, recovery code, Ask guide
  lib/                  logic without screens: crypto, PIN, storage, outbox, reports, trips, SOS
  route/                route scoring and OpenStreetMap search/routing
  help/                 nearby places
  guide/                Ask Mela answers
  i18n/strings.js       all text in 4 languages
```

---

## 10. Run and test

```bash
cd frontend
npm install
npm run dev        # open the address it prints (https, for camera and GPS); the server runs on :8000
npm test           # 37 tests: calculator, PIN, crypto, guide, route score
npm run build      # the version that goes to Netlify
```

To start fresh in the browser: DevTools → Application → **Clear site data** (this deletes the
PIN and every saved file on that browser).

More test steps are in [TESTING.md](TESTING.md).

## Partner portal (EWLA and police)

A separate page, `frontend/staff.html` (code in `src/staff/`). The survivor's calculator app never
loads it, and it is not kept in her phone's offline copy.

- **Sign in** with a staff account. Accounts are made on the server only: `cd backend && python create_staff.py`.
  The sign-in lasts 12 hours and ends when the tab is closed.
- **Police** see **Alerts** (SOS, emergency PIN, missed Check-in, 731) and **Reports** sent to police.
  An alert is accepted with the unit sent, then closed only after a safety check, with a reason.
  New alerts appear by themselves every 20 seconds.
- **EWLA** see only **Reports** sent to EWLA: what happened, how to reach her (and her safe time),
  the evidence with time, place and seal, and the history. Accept the case, then close it.
- The server decides what each partner sees, from the sign-in (backend: `app/routers/staff.py`).
- Locally: run the back end and `npm run dev`, then open http://localhost:5173/staff.html.
