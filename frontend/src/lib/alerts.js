// The silent alert sent when the emergency PIN is typed (FR-1.4). Queued if offline.
// source: 'duress_pin' (calculator) | 'duress_pin_recheck' (3-minute PIN check) | 'duress_pin_files' (PIN sheet)
import { getLocation } from './location.js';
import { deviceId } from './device.js';
import { send } from './outbox.js';

export async function sendDuressAlert(source) {
  const location = await getLocation(3000);
  return send('/api/alerts', { id: crypto.randomUUID(), source, deviceId: await deviceId(), location, at: new Date().toISOString() });
}
