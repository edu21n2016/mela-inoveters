// One random id for this phone, sent with alerts, reports and Check-ins so the server can tell
// they come from the same phone. Not her name or number. Made once, at setup or first use.
import { getMeta, setMeta } from './db.js';

let cached;
export async function deviceId() {
  if (cached) return cached;
  let id = await getMeta('deviceId');
  if (!id) {
    id = crypto.randomUUID();
    await setMeta('deviceId', id);
  }
  cached = id;
  return id;
}
