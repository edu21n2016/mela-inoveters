// Check-in (FR-8). The real timer runs on the SERVER, so the alert still goes out
// if her phone is switched off or taken. The phone only starts, updates and cancels it.
// Waiting trips are retried while the Check-in screen is open, when she unlocks Mela,
// and when the internet comes back (see Vault.jsx).
import { getSecure, setSecure } from './secure.js';
import { postJson } from './api.js';
import { deviceId } from './device.js';
import { getLocation } from './location.js';
import { send } from './outbox.js'; // queued: retried until the server gets it
import { sendDuressAlert } from './alerts.js';

export const getContacts = (key) => getSecure(key, 'contacts', []);
export const saveContacts = (key, list) => setSecure(key, 'contacts', list);
// Optional name and phone for the SMS, remembered (encrypted) for her next check-in.
export const getMe = (key) => getSecure(key, 'me', { myName: '', myPhone: '' });
export const saveMe = (key, me) => setSecure(key, 'me', me);
export const getTrip = (key) => getSecure(key, 'trip', null);
const saveTrip = (key, trip) => setSecure(key, 'trip', trip);

// Create the trip locally, then register it with the server.
// trip.serverOk = false means: NOT protected yet (no internet) → the screen says so clearly.
// lang: the language of the SMS her contacts get (the screen shows her the same text).
export async function startTrip(key, details, lang = 'en') {
  const now = Date.now();
  const trip = {
    id: crypto.randomUUID(),
    ...details, // { mode, plate, colour, vehicleType, place, person, note, contacts, minutes }
    lang,
    startedAt: new Date(now).toISOString(),
    deadlineAt: new Date(now + details.minutes * 60_000).toISOString(),
    location: await getLocation(4000),
    serverOk: false,
  };
  await saveTrip(key, trip);
  return syncTrip(key, trip);
}

// (Re)send the trip to the server until it is accepted. Returns the current trip (a copy),
// or null if she ended it meanwhile.
let syncing = null;
export async function syncTrip(key, trip) {
  if (!trip || trip.serverOk) return trip;
  if (syncing) return syncing; // one request at a time
  syncing = (async () => {
    try {
      const { serverOk, ...body } = trip;
      await postJson('/api/trips', { ...body, deviceId: await deviceId() });
    } catch (e) {
      if (e.message === 'HTTP 429') {
        // Demo site: today's SMS limit can't cover the alert. Don't keep a timer that can never send.
        await saveTrip(key, null);
        throw Object.assign(new Error('sms_limit'), { code: 'sms_limit' });
      }
      return trip; // still offline: the screen shows "not protected yet" and retries
    }
    // Saved on the server. Re-read: she may have extended or ended it while we waited.
    const now = await getTrip(key);
    if (!now || now.id !== trip.id) {
      // Ended before the server knew: cancel it there too, so nobody gets a false alarm.
      send(`/api/trips/${trip.id}/cancel`, { duress: false, at: new Date().toISOString() });
      return null;
    }
    const ok = { ...now, serverOk: true };
    // The server may hold an OLDER end time: a resend of the same id is ignored (BACKEND §2), so if
    // she added time while waiting, the server would alert too early. Send the end time whenever it
    // differs from the one in the very first request.
    const firstDeadline = new Date(new Date(trip.startedAt).getTime() + trip.minutes * 60_000).toISOString();
    if (ok.deadlineAt !== firstDeadline) send(`/api/trips/${trip.id}/extend`, { deadlineAt: ok.deadlineAt });
    await saveTrip(key, ok);
    return ok;
  })().finally(() => { syncing = null; });
  return syncing;
}

// +minutes. Sends the NEW END TIME (not "+30"), so a message sent twice can't add time twice.
// Not on the server yet? Then only the phone's copy changes; syncTrip sends it with the trip.
export async function extendTrip(key, trip, minutes) {
  const next = { ...trip, deadlineAt: new Date(new Date(trip.deadlineAt).getTime() + minutes * 60_000).toISOString() };
  await saveTrip(key, next);
  if (next.serverOk) send(`/api/trips/${trip.id}/extend`, { deadlineAt: next.deadlineAt, minutes });
  return next;
}

// Sent about every 2 minutes while the app is open (FR-4.5). The server keeps the last one.
export async function pingLocation(trip) {
  if (!trip.serverOk) return;
  const location = await getLocation(5000);
  if (location) postJson(`/api/trips/${trip.id}/location`, { location }).catch(() => {});
}

// Emergency PIN typed to ADD time: the phone shows the time added as usual, but the server
// alerts her contacts and the police NOW (a cancel with duress = alert at once, BACKEND §3.4).
export async function tripDuressAlert(trip) {
  send(`/api/trips/${trip.id}/cancel`, { duress: true, location: await getLocation(3000), at: new Date().toISOString() });
  if (!trip.serverOk) sendDuressAlert('duress_pin'); // the server may not know this trip yet
}

// duress = true: entered the emergency PIN. Looks like a normal cancel, but the server alerts at once.
export async function endTrip(key, trip, { duress = false } = {}) {
  await saveTrip(key, null);
  // ALWAYS queue the cancel, even if the phone thinks the server never got the trip: on 2G the
  // trip can arrive while the answer is lost, and then a missing cancel means a false alarm.
  // A cancel for an unknown trip is harmless (BACKEND §3.4 answers 200).
  // Queued, so a cancel typed offline still reaches the server. Offline for long? She can also cancel by USSD/SMS (FR-4.10).
  const location = await getLocation(3000);
  if (trip.serverOk) {
    send(`/api/trips/${trip.id}/cancel`, { duress, location, at: new Date().toISOString() });
  } else {
    // Maybe unknown to the server: stop any timer quietly, and if it was the emergency PIN,
    // send the silent alert directly (the cancel alone might reach nobody).
    send(`/api/trips/${trip.id}/cancel`, { duress: false, location, at: new Date().toISOString() });
    if (duress) sendDuressAlert('duress_pin');
  }
}
