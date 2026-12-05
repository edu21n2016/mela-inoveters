# Testing the Mela front end

How to check that the Mela web app (everything in `frontend/`) works before a push, a merge or a demo.

- **Part 1:** automated tests (run in seconds; run them before every push).
- **Part 2:** manual checklist (a person uses the app; run before a demo or after a big change).

Some lines need Mela's server and are marked **(server)**. Until the server exists, skip them:
the app should then show "Saved on this phone" or "can't reach Mela's server", which is also a test.

**Use fictional data only:** invented notes, photos of objects, test phone numbers.
Never test with a real case or a real person's number.

---

## Part 1. Automated tests

```bash
cd frontend
npm test          # 34 tests, about 1 second
npm run build     # must also pass: it catches import and syntax errors in every screen
```

Both must pass before you push to `main`. Netlify deploys every push to `main`, so a broken build means a broken live app.

### What is tested

| File | Checks |
|------|--------|
| `src/calculator/calc.test.js` | The calculator gives right answers (+ − × ÷ %, decimals, ±, chained sums, divide by 0 shows Error, backspace), and the sum line above the number, so it passes as a real calculator |
| `src/lib/crypto.test.js` | Encryption: the new key layout opens files saved by older versions; a wrapped key opens with the right PIN and is rejected with a wrong one |
| `src/route/score.test.js` | Safety score: lit, busy streets and police posts score higher; every point comes with a plain reason |
| `src/route/navigate.test.js` | Turn-by-turn: distances, turn directions, "you arrived", going off the route |
| `src/guide/answers.test.js` | The guide picks the right answer (for example "delete a photo" → delete, not save) and answers danger words with what to do first |

The tests use Node's built-in test runner (`node --test`), with no extra library.

### Adding a test

- Put logic with no screen in its own file (like `calc.js` or `score.js`) and test that file.
- Name the test file `something.test.js` next to the file it tests; `npm test` finds it by itself.
- Example:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { distanceText } from './where.js';

test('short distances are shown in metres', () => {
  assert.equal(distanceText(420), '400 m');
});
```

- Screens (React components) are checked by hand with Part 2.

---

## Part 2. Manual test checklist

### Before you start

1. Run the app: `cd frontend && npm run dev` (laptop) or `npm run dev:phone` (phone on the same Wi-Fi, open the **https://** address).
2. Start fresh: in the browser console type `mela.reset()`. This deletes the PIN and every saved file.
3. Test on a **phone-sized window** (in Chrome: F12 → device toolbar → a phone around 390 px wide) **and** on a full PC window.
4. Development differences: the 5-wrong-PINs lockout is **off**, and `window.__melaSosMs = 10000` makes the SOS recording 10 seconds long.

Mark each line ✅ or ❌. For each ❌, write a bug (template at the end).

### A. Calculator and getting in

| # | Do this | Expected |
|---|---------|----------|
| A1 | Do sums: `7 × 6 =`, `10 ÷ 4 =`, `5 − 8 =`, `50 %`, `5 ÷ 0 =` | 42, 2.5, -3, 0.5, Error. Looks and works like a normal calculator |
| A2 | Check the browser tab and the installed app name | "Calculator", calculator icon. No "Mela" anywhere |
| A3 | First time: hold **+** for 1 second, then press **=** | Setup page opens |
| A4 | Tap **+** three times quickly, then **=** | Same as holding (for touchpads and phones where holding is hard) |
| A4b | First time: hold **+**, type any number (for example 123), press **=** | Nothing opens; it stays a calculator (only **+** then **=** with nothing typed opens setup) |
| A5 | After setup: hold **+**, type the PIN, press **=** | Mela opens on Home |
| A6 | Hold **+**, type a wrong PIN, press **=** | Nothing happens; the number just stays like any number. No error message |
| A7 | (Live site only) 5 wrong PINs in a row | The next tries do nothing for 5 minutes, even the right PIN |

### B. Setup page

| # | Do this | Expected |
|---|---------|----------|
| B1 | Tap each language button | The whole page changes language at once |
| B2 | Type a PIN | Dots fill in; 4 dots are needed, 2 more are optional (dashed) |
| B3 | Repeat the same PIN | Box turns green, "✓ PINs match" under it |
| B4 | Press **Start** with no emergency PIN | Error: choose an emergency PIN too |
| B5 | Type the same number as the PIN in **Emergency PIN** | Red warning at once: it must be different. Start does not continue |
| B6 | Type a different emergency PIN | "✓ Different from your PIN" |
| B7 | Turn the location switch off and on | The switch moves; it's remembered after setup (Settings shows the same) |
| B8 | Press **Start** | The recovery code page shows 16 digits in 4 groups. No copy button |
| B9 | Press **I wrote it down** | Mela opens on Home |
| B10 | PC window | Page is a centered card, not stretched across the screen |

### C. Forgot PIN (recovery code)

| # | Do this | Expected |
|---|---------|----------|
| C1 | On the calculator: hold **+**, press **=** with nothing typed | Nothing happens (it stays a calculator) |
| C2 | Hold **+**, type a **wrong** 16-digit code, press **=** | Nothing happens; the screen shows 0 (counts as a wrong PIN) |
| C3 | Hold **+**, type the **right** 16-digit code, press **=**, then a new PIN twice | "Forgot your PIN?" page, then Mela opens; **all old files are still there** |
| C4 | Close Mela; open with the **old** PIN | Does not open |
| C5 | Open with the **new** PIN | Opens |
| C6 | Try to choose the emergency PIN as the new PIN | Error: choose a different PIN |
| C7 | Settings → make a new recovery code (needs PIN), tap "I wrote it down" | New code shown; after the tap the old code no longer works (before it, the old code still works) |
| C8 | Set up with a PIN that starts with 0 (for example 0123); open with it | Opens |

### D. Hiding and locking

| # | Do this | Expected |
|---|---------|----------|
| D1 | Tap **✕** at the top | Back to the calculator at once, showing 0 |
| D2 | Press the phone's **Back** button | Back to the calculator |
| D3 | Shake the phone hard twice (Android; iPhone asks permission at setup) | Back to the calculator. Walking does not trigger it |
| D4 | Turn the screen off, then on | Calculator, not Mela |
| D5 | Switch to another app and back | Calculator |
| D6 | Don't touch Mela for 1 minute | Back to the calculator |
| D7 | Use Mela for 3 minutes (or type `mela.relock()`) | A PIN box in the middle of the screen with a 30-second countdown |
| D8 | Let the 30 seconds run out | Back to the calculator |
| D9 | Type the PIN in time | Continue where you were |
| D10 | "Add from gallery" opens the phone's gallery | Mela does **not** lock while she picks a photo |

### E. Evidence and My files

| # | Do this | Expected |
|---|---------|----------|
| E1 | Home → **Photo**, take a picture | Saved message; it appears in My files |
| E2 | **Video**, **Voice**, **Note** | Each one is saved |
| E3 | **Add from gallery** | A locked copy is saved; the message says the original is still in the gallery and she can delete it there |
| E4 | Open **My files** | Asks for the PIN, then shows the files with date and time |
| E5 | Open a file | Viewer shows it, with "Unchanged since capture" and the start of its SHA-256 seal |
| E6 | Delete a file (trash icon + PIN) | Gone. Cannot be brought back |
| E7 | Location off in Settings, save a photo | Saved without a place |

### F. Report to EWLA

| # | Do this | Expected |
|---|---------|----------|
| F1 | Open **Report** | It says clearly that reports go to EWLA only (not the police), with EWLA's address |
| F2 | Choose files, write what happened, send | Report appears in **My reports** |
| F3 | Without a server | Status "Saved on this phone" (it will send later) |
| F4 | **(server)** With the server running | Status "Sent" with a case code. Only the file details are sent for now; the files themselves stay on the phone until file upload (BACKEND §3.3) is built |
| F7 | Double-tap Send on a slow connection | Only **one** report is created |
| F5 | After sending, add a way to contact her (call / SMS / visit / app, safe time, code word) | Saved; optional |
| F6 | Withdraw a report (trash + PIN) | Removed from the list |

### G. SOS

Set `window.__melaSosMs = 10000` first so it lasts 10 seconds.

| # | Do this | Expected |
|---|---------|----------|
| G1 | Tap SOS quickly | Nothing (it must be held, so a pocket tap does nothing) |
| G2 | Hold SOS for 3 seconds | A ring fills, then the **calculator** shows. The microphone is recording (browser mic icon) |
| G3 | Open Mela during the recording | A banner: recording. Choices: send now, keep recording, don't send (needs PIN) |
| G4 | Choose **send now** | Recording stops; the mic turns off; message "SOS is on its way…" |
| G5 | Do it again, choose **don't send** + PIN | Message "SOS cancelled…"; the recording is in My files, not sent |
| G6 | Let it run to the end | Recording saved in My files; the report is sent (or waits without a server). The recording itself stays on the phone until file upload is built |
| G7 | Microphone permission denied | SOS still sends the alert with location |

### H. Check-in

| # | Do this | Expected |
|---|---------|----------|
| H1 | Add a contact (name + phone) | Saved, shown in the list |
| H2 | Start a check-in: taxi with plate and colour, or a place/person; choose a time | Timer shows; the SMS preview shows exactly what contacts would get, without her name |
| H3 | Without a server | Message that it can't reach Mela's server (so she isn't falsely protected) |
| H4 | **(server)** **I'm OK: check in** + PIN | Ends; no SMS |
| H5 | **(server)** Extend the time | New end time shown |
| H6 | **(server)** End with the **emergency PIN** | Looks exactly like a normal check-in, but the server sends the SMS at once |

### I. Navigate

| # | Do this | Expected |
|---|---------|----------|
| I1 | Open **Navigate** | Title "Navigate"; a note that the demo area's safety data is invented |
| I2 | Start from "my location" or search a start place; search a destination | Places found (needs internet) |
| I3 | **Find walking routes** | 2–3 routes, each with a safety score and plain reasons (lit, busy, police post…) |
| I4 | Change the leaving time to night | Scores change; reasons explain why |
| I5 | Pick a route → **Navigate** | Map with turn-by-turn steps |

### J. Help

| # | Do this | Expected |
|---|---------|----------|
| J1 | Open **Help** | 731 at the top; call buttons for 7711, EWLA, police 991 and her contacts |
| J2 | Read the 72-hour card | Fully open and readable; says go to a health centre within 72 hours (medicine, evidence) |
| J3 | Open **Help** (allow location if asked). No tap needed | Real hospitals, health centres and police stations, nearest first, with km, area and sub-city (e.g. Bole, Kirkos), and a call button when a phone is listed |
| J4 | Location off or no internet | Sample list with "(sample)" in the names, a note, and **Try again** |
| J5 | Filters: All / Health / Police / Legal | List changes; Legal shows EWLA with its address |
| J6 | **See all** in a group, then **Close** | Full list, then back to the short list at the same place |

### K. Ask (guide)

| # | Do this | Expected |
|---|---------|----------|
| K1 | Tap the **Ask** button | Panel opens in the middle (phone) or on the right (PC); first questions: how to open, how to close quickly |
| K2 | Tap a starter question | Answer appears |
| K3 | Type "I forgot my PIN" | Explains the recovery code |
| K4 | Type "he hit me" | Urgent answer first: SOS, 731, police |
| K5 | Tap close (✕) | Panel closes; focus returns to the Ask button. (**Esc** is the quick-exit key on a PC: it closes Mela completely, also from here) |

### L. Emergency PIN (My Cycle)

| # | Do this | Expected |
|---|---------|----------|
| L1 | Open with the **emergency PIN** | **My Cycle** opens: a period tracker with a few past periods. No Mela name, logo, SOS or tabs |
| L2 | Tap "My period started today", tap days, set a nickname | It works and is remembered next time. Her real Mela files, settings and contacts are untouched |
| L2b | Tap the lock (or shake, Back, Esc) | Back to the calculator |
| L3 | **(server)** Server running | An alert `duress_pin` arrives silently |

### M. Languages

| # | Do this | Expected |
|---|---------|----------|
| M1 | Switch to each language (Settings) and visit every tab | No English left over, no "undefined", no text cut off or running off the screen |
| M2 | Amharic and Tigrinya | Ethiopic letters show correctly (font bundled, works offline) |

### N. Offline and install

| # | Do this | Expected |
|---|---------|----------|
| N1 | Install the app (browser menu → Install / Add to Home screen) | Icon and name "Calculator" |
| N2 | Airplane mode, open the app | Calculator works; Mela opens; files are there |
| N3 | **(server)** Save a report offline, then go online and open Mela | It sends by itself (status changes to "Sent" when the server is up) |

### O. Layout and accessibility

| # | Do this | Expected |
|---|---------|----------|
| O1 | Phone width (360–430 px), every screen | Nothing runs off the side; buttons easy to tap |
| O2 | PC width (1280 px+) | Side menu on the left; content not stretched too wide |
| O3 | Use only the keyboard (Tab, Enter, Esc) | Every button reachable; a visible orange focus ring |
| O4 | Screen reader (TalkBack / VoiceOver) on Home and Help | Buttons have names; selected filters are read as "pressed" |
| O5 | Phone set to "reduce motion" | No animations |

---

## Devices to try before the demo

| Device | Browser | Why |
|--------|---------|-----|
| Cheap Android phone | Chrome | Most users; check speed and shake-to-exit |
| iPhone | Safari | Motion permission, install, camera and mic rules differ |
| Laptop | Chrome or Firefox | Judges may open the live link on a PC |

---

## Reporting a bug

Open a GitHub issue (or tell the team lead) with:

```
Title:     short, e.g. "Check-in: Extend shows wrong end time"
Checklist: H5
Device:    Android, Chrome (or PC width 1280)
Language:  English
Steps:     1. … 2. … 3. …
Expected:  …
What happened: …
Screenshot: (fictional data only)
```
