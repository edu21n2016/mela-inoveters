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
| Calculator disguise + secret way in | ✅ Done |
| PIN setup, emergency PIN, recovery code, encryption | ✅ Done |
| Evidence (photo, voice, video, note) + My files | ⏳ Next |
| Report to EWLA, Check-in, Navigate, Help, SOS | ⏳ To build |
| Back end (FastAPI) | 🧱 Skeleton ready: every endpoint answers 501 until its owner builds it |
| Partner dashboards (EWLA, police) | ⏳ To build |
| Amharic, Afaan Oromoo, Tigrinya | ⏳ To add |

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
netlify.toml           how Netlify builds the live front end
```

### Code map (front end)

```
frontend/src/
  App.jsx            which screen shows: calculator, setup, Mela; auto-lock and quick exits
  calculator/        the working calculator and the secret way in
  vault/             private screens: Setup, Vault (home, tabs)
  ui/                shared pieces: PIN box with dots
  lib/               logic only: crypto.js (encryption), pin.js (PINs), db.js (local database)
  i18n/strings.js    every text the private screens show
  styles.css         all styles (design notes at the top)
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
