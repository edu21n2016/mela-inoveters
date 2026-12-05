# Mela

A safety web app for women in Ethiopia that looks like an ordinary calculator.
Behind the calculator she can keep evidence locked with a PIN, send it to free legal aid (EWLA),
raise a silent SOS, ask someone to watch over a trip, find a safer walking route and find help nearby.

Built for the **BRUH-Enat Women's Tech Innovation Hackathon 2026**, Track 01 (GBV reporting).

> **Fictional data only** in demos, tests and screenshots (hackathon rule). Never test with real cases.

---

## Status

| Part | State |
|------|-------|
| Front end (React web app) | ✅ Done: calculator disguise, PIN + emergency PIN, evidence, SOS, Report, Check-in, Navigate, Help, Ask Mela, 4 languages, works offline |
| 731 silent line | ✅ Live in the app (`SHORT_CODE_LIVE` in `frontend/src/lib/numbers.js`) |
| Back end (FastAPI) | 🧱 Being built on team branches (see backend/README.md). Until an endpoint is built, reports stay "Saved on this phone" and alerts wait in the phone's queue |
| Partner dashboards (EWLA, police) | ✅ Portal at `/staff.html` (needs the back end and a staff account: `backend/create_staff.py`) |
| Translations | Amharic, Afaan Oromoo and Tigrinya need a check by a native speaker |

Live front end: https://mela-inoveters.vercel.app/ (Vercel deploys every push to `main`).

---

## Run it

**Front end** (Node.js 22):
```bash
cd frontend
npm install
npm run dev          # http://localhost:5173
```

**Back end** (Python 3.11+), in a second terminal:
```bash
cd backend
python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000 --no-access-log   # http://localhost:8000/docs
```
The front end's dev server forwards every `/api/...` call to port 8000, so there is no CORS setup.

**Open Mela:** on the calculator hold **+** for 1 second (or tap **+** three times quickly).
The grey line shows "No.". First time: press **=** with nothing typed to set up. After that: type your PIN, press **=**.

---

## Folders

```
frontend/              React + Vite web app          → see "Code map" below
backend/               FastAPI server                → backend/README.md (who builds what, API contract)
.github/workflows/     tests run on every push and pull request
docs/                  BACKEND.md (API plan), FRONTEND.md (how the app works), TESTING.md (checklist)
branding/              Mela logo: open door with a candle (SVG for light and dark, previews)
netlify.toml           how Netlify builds the front end (the live site is on Vercel)
```

### Code map (front end)

```
frontend/src/
  App.jsx            which screen shows: calculator, setup, forgot PIN, Mela, empty (emergency PIN) page
  main.jsx           start-up; developer helpers in dev only
  styles.css         all styles (design notes at the top)
  calculator/        the working calculator and the secret way in (hold + / tap + 3 times)
  vault/             every private screen:
                       Setup, Recover (forgot PIN), Vault (frame, tabs, settings),
                       Records (Home + My files), Capture, Report, SafeTrip (Check-in),
                       Route + Navigator (Navigate), Help, Relock (PIN every 3 minutes)
  ui/                shared pieces: icons, PIN box, PIN sheet, SOS button, recovery code, Ask Mela panel
  lib/               logic only:
                       crypto.js, pin.js          encryption, PINs, recovery code
                       db.js, secure.js           local database (IndexedDB), encrypted lists
                       evidence.js                save files with time, place and seal
                       reports.js, trips.js, sos.js   talk to the server
                       outbox.js, api.js          offline queue and requests
                       privacy.js, motion.js      lock on hide, shake to exit
                       location.js, numbers.js    place, and every phone number in one place
  route/             walking routes, safety score, turn-by-turn (with tests)
  help/              nearby places and the offline list
  guide/             Ask Mela's answers (with tests)
  cycle/             My Cycle: the period tracker the emergency PIN opens (with tests)
  demo/              "For judges" note on the calculator (only when VITE_DEMO=1: set in frontend/.env.production;
                     delete that file for a real release)
  i18n/strings.js    every text, in 4 languages
  staff/             partner portal for EWLA and police (staff.html): sign in, alerts, reports
```

---

## How we work

1. **Get the code** (once):
   ```bash
   git clone https://github.com/edu21n2016/mela-inoveters.git
   cd mela-inoveters
   ```
2. **One branch per person and task**, from the newest `main`:
   ```bash
   git checkout main && git pull
   git checkout -b <your-name>/<task>          # e.g. tsio/reports, dagi/help-nearby
   ```
3. **Before you push**, tests must pass:
   - front end: `cd frontend && npm test && npm run build`
   - back end: `cd backend && python -m pytest -q`
4. **Commit small, clear steps**, then push and open a pull request into `main`:
   ```bash
   git add <files>
   git commit -m "feat(reports): save report and return case code"
   git push -u origin <your-name>/<task>
   ```
   Message style: `feat(area): …`, `fix(area): …`, `docs: …`, `test(area): …`.
5. Someone else looks at the pull request, then it is merged. Pull `main` again before the next task.

Never commit `.env`, real phone numbers, passwords or keys.

---

## Rules for everyone

**Her safety comes first. These are not optional.**

1. **Nothing may reveal Mela** on the calculator: no errors, sounds, notifications, or page title other than "Calculator".
2. **Never log or store her data in plain text**: no PINs, keys, file contents, descriptions or phone numbers in logs.
3. **Send as little as possible.** Her location leaves the phone only for a report, SOS or Check-in. Never ask for her name.
4. **Every text goes in `frontend/src/i18n/strings.js`.** No text written straight into a component.
5. **Plain words.** Short sentences a stressed person can read in a second.
6. **Fictional data only.**
