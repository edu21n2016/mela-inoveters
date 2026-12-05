// Encrypted key-value storage for private lists (reports, contacts, active trip).
// Stored in the same "meta" store, but each value is an AES-GCM box opened only with the PIN key.
import { encryptJson, decryptJson } from './crypto.js';
import { getMeta, setMeta } from './db.js';

export async function getSecure(key, name, fallback) {
  const box = await getMeta(`s:${name}`);
  if (!box || !key) return fallback;
  try {
    return await decryptJson(key, box);
  } catch {
    return fallback;
  }
}

export async function setSecure(key, name, value) {
  if (!key) return; // decoy mode: never write
  await setMeta(`s:${name}`, await encryptJson(key, value));
}
