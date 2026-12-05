// Offline send queue: anything sent while offline waits in IndexedDB and
// is retried automatically when the connection returns.
// Rule (docs/BACKEND.md): 2xx = done, delete the copy. Anything else = keep it and retry later.
import { addOutbox, getOutbox, deleteOutbox } from './db.js';

export async function send(path, body) {
  await addOutbox({ path, body, queuedAt: new Date().toISOString() });
  return flush();
}

// Alerts (SOS, emergency PIN) go first: they matter most.
const first = (msg) => (msg.path.startsWith('/api/alerts') ? 0 : 1);

let flushing = false;
export async function flush() {
  if (flushing || !navigator.onLine) return;
  flushing = true;
  try {
    const msgs = (await getOutbox()).sort((a, b) => first(a) - first(b) || a.id - b.id);
    for (const msg of msgs) {
      let res;
      // A timeout, so one request hanging on bad 2G can never hold back an SOS alert behind it.
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 15_000);
      try {
        res = await fetch(msg.path, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(msg.body),
          cache: 'no-store',
          signal: ctrl.signal,
        });
      } catch {
        break; // no connection: stop, everything is retried later
      } finally {
        clearTimeout(timer);
      }
      // Server said no (not built yet, busy, error): keep it, and go on with the NEXT message,
      // so one stuck message can never hold back an SOS alert.
      if (res.ok) await deleteOutbox(msg.id);
    }
  } finally {
    flushing = false;
  }
}

let started = false;
export function startOutbox() {
  if (started) return; // only once, even if React runs the start-up effect twice in development
  started = true;
  window.addEventListener('online', flush);
  setInterval(flush, 30_000);
  flush();
}
