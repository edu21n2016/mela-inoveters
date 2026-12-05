// Reports to free legal aid (EWLA) and/or police (FR-3.1 to FR-3.8).
// A report is saved ENCRYPTED in the vault first, then sent when there is internet.
// Because it is encrypted with her PIN, it can only be sent while Mela is open: waiting reports
// go out when she unlocks Mela, when the internet comes back, and from the Report tab.
// TODO(backend step): upload the evidence files themselves with resumable uploads (FR-3.6).
// Until then only the file details (type, time, place, seal) are sent; the files stay on the phone.
import { getSecure, setSecure } from './secure.js';
import { postJson } from './api.js';
import { deviceId } from './device.js';

export const listReports = (key) => getSecure(key, 'reports', []);

// Every change to the list goes through this one queue, so two changes at the same time
// (a new report while older ones are being sent) can never overwrite each other.
let queue = Promise.resolve();
function change(key, fn) {
  const run = queue.then(async () => {
    const reports = await listReports(key);
    const result = await fn(reports);
    await setSecure(key, 'reports', reports);
    return result === undefined ? reports : result;
  });
  queue = run.catch(() => {});
  return run;
}

export async function createReport(key, { receivers, description, items, contact, alertId = null }) {
  const report = {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    receivers, // ['ewla'] | ['police'] | ['ewla', 'police']
    description,
    // Only the evidence she ticked. Metadata now; files are uploaded in the backend step.
    items: items.map(({ blob, ...meta }) => meta),
    contact, // { method: 'call'|'sms'|'visit'|'app', phone, safeTime, visitDate, codeWord }
    status: 'waiting', // waiting → sent
    caseCode: null,
    alertId, // SOS recording: the id of its SOS alert, so the dashboard can show them together
  };
  await change(key, (reports) => { reports.unshift(report); });
  return report;
}

// Try to send every waiting report, and contact details added after sending.
// The network calls happen OUTSIDE the queue (they can take 10 s on 2G); the results are then
// written back by id, so anything she did in the meantime is kept. Returns the updated list.
// Only one send at a time (no report is sent twice). A call made while one is running waits
// for it and then runs again, so a report created in the meantime is not left behind.
let flushing = null;
export function flushReports(key) {
  if (flushing) return flushing.catch(() => {}).then(() => flushReports(key));
  flushing = doFlush(key).finally(() => { flushing = null; });
  return flushing;
}

async function doFlush(key) {
  const reports = await listReports(key);
  const todo = reports.filter((r) => r.status === 'waiting' || r.contactPending);
  if (!navigator.onLine || !todo.length) return reports;
  const device = await deviceId();
  const done = new Map(); // id → changes to apply
  for (const r of todo) {
    try {
      if (r.status === 'waiting') {
        const { contactPending, ...body } = r;
        const res = await postJson('/api/reports', { ...body, deviceId: device });
        // The contact went with the report, so it is not pending any more.
        done.set(r.id, { status: 'sent', sentAt: new Date().toISOString(), caseCode: res.caseCode || null, contactPending: false });
      } else {
        await postJson(`/api/reports/${r.id}/contact`, { contact: r.contact });
        done.set(r.id, { contactPending: false });
      }
    } catch {
      break; // no connection or server not ready: try again later
    }
  }
  if (!done.size) return reports;
  return change(key, (list) => {
    for (const r of list) if (done.has(r.id)) Object.assign(r, done.get(r.id));
  });
}

export function withdrawReport(key, id) {
  // TODO(backend step): tell the partner and delete the server copy (FR-3.8).
  return change(key, (reports) => {
    const i = reports.findIndex((r) => r.id === id);
    if (i >= 0) reports.splice(i, 1);
  });
}

// Contact details are asked only AFTER the report is sent (asking first can scare her away).
// They stay inside the encrypted report (never in the plain outbox) and are sent by flushReports.
export async function updateReportContact(key, id, contact) {
  await change(key, (reports) => {
    const r = reports.find((x) => x.id === id);
    if (!r) return;
    r.contact = contact;
    if (r.status === 'sent') r.contactPending = true;
  });
  return flushReports(key);
}
