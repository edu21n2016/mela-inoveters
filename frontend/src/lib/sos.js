// SOS: she holds the SOS button for 3 seconds. Mela at once:
//   1. sends a silent alert with her location to the police and EWLA (queued if offline),
//   2. goes back to the calculator, so anyone watching sees only a calculator,
//   3. records sound for 3 minutes in the background,
//   4. then saves the recording ENCRYPTED in her records and sends it as a report to
//      the police and EWLA by itself.
// This module lives outside the screens, so locking the app does not stop the recording.
// It keeps its own copy of her key only until the recording is saved, then forgets it.
// Honest limits: the browser still shows its own microphone sign, and some phones pause
// the microphone when the screen is switched off.
import { makeItem, keep } from './evidence.js';
import { createReport, flushReports } from './reports.js';
import { getLocation } from './location.js';
import { deviceId } from './device.js';
import { send } from './outbox.js';
import { getOutbox } from './db.js';

export const SOS_MS = 3 * 60_000;
const MIMES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];

let state = null; // { endsAt, stop } while recording
// After an SOS, Mela asks "Are you OK?" the next time she opens it (never on the calculator).
// Kept in memory only: nothing on the phone's storage says an SOS happened.
let notice = null; // { at, delivered }
const noticeListeners = new Set();
export const getSosNotice = () => notice;
export function clearSosNotice() {
  notice = null;
  noticeListeners.forEach((fn) => fn(null));
}
export function onSosNotice(fn) {
  noticeListeners.add(fn);
  return () => noticeListeners.delete(fn);
}
let sendIt = true; // false when she chose "Don't send" (with her PIN)
const listeners = new Set();
const savedListeners = new Set();

// The files screen refreshes when an SOS recording has been saved.
export function onSosSaved(fn) {
  savedListeners.add(fn);
  return () => savedListeners.delete(fn);
}
const notify = () => listeners.forEach((fn) => fn(state ? { endsAt: state.endsAt } : null));

// The screens subscribe to show "Recording for help: 2:10 left".
export function onSosChange(fn) {
  listeners.add(fn);
  fn(state ? { endsAt: state.endsAt } : null);
  return () => listeners.delete(fn);
}

// description: the report's title in her language ("SOS: automatic recording").
export async function startSos(key, { decoy = false, description = 'SOS: automatic recording' } = {}) {
  if (state) return; // already running
  state = { endsAt: Date.now() + SOS_MS, stop: () => {} }; // taken at once, so a double trigger records only once
  sendIt = true;
  const sosId = crypto.randomUUID();
  const location = await getLocation(3000);
  // 1. Silent alert straight away: help is on the way even before the recording ends.
  notice = { at: Date.now(), delivered: false };
  send('/api/alerts', { id: sosId, source: 'sos', deviceId: await deviceId(), location, at: new Date().toISOString() })
    .then(getOutbox)
    .then((left) => {
      // Still in the queue = not delivered yet (offline or server busy): it is retried by itself.
      if (notice && !left.some((m) => m.body?.id === sosId)) notice = { ...notice, delivered: true };
      noticeListeners.forEach((fn) => fn(notice));
    })
    .catch(() => {});

  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    state = null;
    return; // no microphone permission: the alert above was still sent
  }
  const mimeType = MIMES.find((m) => window.MediaRecorder?.isTypeSupported?.(m));
  const rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
  const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  rec.onstop = async () => {
    stream.getTracks().forEach((t) => t.stop());
    clearTimeout(timer);
    state = null;
    notify();
    if (!sendIt) send('/api/alerts/cancel', { id: sosId, at: new Date().toISOString() }); // "false alarm"
    if (decoy || !key) return; // emergency-PIN mode keeps nothing on the phone; the alert went out
    // 4. Save encrypted; then (unless she chose "Don't send") send to police + EWLA.
    try {
      const item = await makeItem({ type: 'audio', blob: new Blob(chunks, { type: rec.mimeType || mimeType }) });
      await keep(key, item);
      savedListeners.forEach((fn) => fn({ sent: sendIt }));
      if (!sendIt) return; // kept in her files only
      await createReport(key, {
        receivers: ['police', 'ewla'],
        description,
        items: [item],
        contact: { method: 'app', phone: '', safeTime: 'anytime', visitDate: '', codeWord: '' },
        alertId: sosId,
      });
      await flushReports(key); // sent now if online; otherwise the next time she opens Mela
    } catch {
      /* the alert already went out; nothing more we can do without storage */
    } finally {
      key = null; // forget the key, whatever happened
    }
  };

  // Dev only: shorten the recording for testing (window.__melaSosMs = 5000).
  const ms = (import.meta.env?.DEV && window.__melaSosMs) || SOS_MS;
  rec.start(1000);
  const timer = setTimeout(() => rec.state !== 'inactive' && rec.stop(), ms);
  state = { endsAt: Date.now() + ms, stop: () => rec.state !== 'inactive' && rec.stop() };
  notify();
}

// She opens Mela again before the 3 minutes are over and taps Stop:
// send = true → stop now and send; send = false → stop, keep it in her files, send nothing
// (the screen asks her PIN first, so an abuser cannot cancel it).
export function stopSos({ send: s = true } = {}) {
  sendIt = s;
  state?.stop();
}
