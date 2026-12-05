// One random id for this phone, sent with alerts, reports and Check-ins so the server can tell
// they come from the same phone. It is NOT her name or number. Made once, at setup.
import { getMeta, setMeta } from './db.js';

let cached;

export async function deviceId() {
  if (cached) return cached;
  cached = await getMeta('deviceId');
  if (!cached) {
    cached = crypto.randomUUID();
    await setMeta('deviceId', cached);
  }
  return cached;
}
