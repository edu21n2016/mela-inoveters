// PIN setup and checking. Normal PIN → real vault key. Duress PIN → decoy + silent alert.
// A 16-digit recovery code can set a new PIN without losing any file (if she forgets her PIN).
//
// Stored (meta): salt, wrap = vault key locked with the PIN, recSalt + recWrap = vault key
// locked with the recovery code, check, duressCheck, fails.
// Phones set up before recovery codes had no "wrap": their vault key WAS the PIN key. On the
// first unlock they are moved to the new layout with the same key, so no file changes.
import { decryptBytes, deriveKey, deriveRawBits, encryptBytes, importDataKey, keyOpens, randomBytes } from './crypto.js';
import { getMeta, setMeta } from './db.js';

const CHECK = new TextEncoder().encode('ok');
const MAX_FAILS = 5;
// Every 5 wrong PINs (or recovery codes) block all tries for a while, longer each time:
// 5 → 5 min, 10 → 5 min, 15 → 15 min, 20 → 30 min, then 1 hour for every 5 more.
// The right PIN starts it all again. Nothing is ever deleted (an abuser could use that to destroy evidence).
const LOCKOUT_STEPS_MIN = [5, 5, 15, 30, 60];
export const lockoutMinutes = (block) => LOCKOUT_STEPS_MIN[Math.min(block, LOCKOUT_STEPS_MIN.length - 1)];
const CODE_DIGITS = 16;

export async function isSetUp() {
  return Boolean(await getMeta('salt'));
}

// 16 random digits, every digit equally likely.
function newCode() {
  let code = '';
  while (code.length < CODE_DIGITS) {
    for (const b of randomBytes(32)) if (b < 250 && code.length < CODE_DIGITS) code += String(b % 10);
  }
  return code;
}
export const formatCode = (c) => c.replace(/\D/g, '').replace(/(\d{4})(?=\d)/g, '$1 ');
const cleanCode = (c) => c.replace(/\D/g, '');
export const validCode = (c) => cleanCode(c).length === CODE_DIGITS;

// Locks a copy of the vault key with a NEW recovery code (any older code stops working).
async function saveRecovery(raw, code = newCode()) {
  const recSalt = randomBytes(16);
  await setMeta('recSalt', recSalt);
  await setMeta('recWrap', await encryptBytes(await deriveKey(code, recSalt), raw));
  return code;
}

// → { key, code }: the vault key, and the recovery code to show her once.
export async function setupPins(pin, duressPin) {
  const salt = randomBytes(16);
  const raw = randomBytes(32);
  const key = await importDataKey(raw);
  await setMeta('salt', salt);
  await setMeta('wrap', await encryptBytes(await deriveKey(pin, salt), raw));
  await setMeta('check', await encryptBytes(key, CHECK));
  if (duressPin) {
    const dKey = await deriveKey(duressPin, salt);
    await setMeta('duressCheck', await encryptBytes(dKey, CHECK));
  }
  await setMeta('fails', { count: 0, until: 0 });
  const code = await saveRecovery(raw);
  return { key, code };
}

// Development (`npm run dev`) has no lockout, so wrong PINs while testing never block the team.
// The real app (`npm run build`) keeps it (see LOCKOUT_STEPS_MIN).
const LOCKOUT_ON = !import.meta.env?.DEV;

export async function isLockedOut() {
  if (!LOCKOUT_ON) return false;
  const f = (await getMeta('fails')) || { count: 0, until: 0 };
  return Date.now() < f.until;
}

async function countFail() {
  const f = (await getMeta('fails')) || { count: 0, until: 0, blocks: 0 };
  const count = f.count + 1;
  const blocks = f.blocks || 0; // blocks so far since the last right PIN
  await setMeta('fails', count >= MAX_FAILS
    ? { count: 0, until: Date.now() + lockoutMinutes(blocks) * 60_000, blocks: blocks + 1 }
    : { count, until: 0, blocks });
}

// The vault key's raw bytes if this PIN is right, else null.
async function rawFromPin(pin) {
  const salt = await getMeta('salt');
  const pinKey = await deriveKey(pin, salt);
  const wrap = await getMeta('wrap');
  if (wrap) {
    try {
      return new Uint8Array(await decryptBytes(pinKey, wrap));
    } catch {
      return null;
    }
  }
  // Older phone: the PIN key is the vault key. Move it to the new layout (same key, same files).
  if (!(await keyOpens(pinKey, await getMeta('check')))) return null;
  const raw = await deriveRawBits(pin, salt);
  await setMeta('wrap', await encryptBytes(pinKey, raw));
  return raw;
}

// Returns { mode: 'vault', key } | { mode: 'duress' } | { mode: 'wrong' } | { mode: 'locked' }
async function isDuress(pin) {
  const duressCheck = await getMeta('duressCheck');
  return Boolean(duressCheck) && keyOpens(await deriveKey(pin, await getMeta('salt')), duressCheck);
}

export async function checkPin(pin) {
  // Even during a lockout the emergency PIN still works: the alert must always go out.
  if (await isLockedOut()) return (await isDuress(pin)) ? { mode: 'duress' } : { mode: 'locked' };
  const raw = await rawFromPin(pin);
  if (raw) {
    await setMeta('fails', { count: 0, until: 0 });
    return { mode: 'vault', key: await importDataKey(raw) };
  }
  if (await isDuress(pin)) return { mode: 'duress' };
  await countFail();
  return { mode: 'wrong' };
}

export async function hasRecoveryCode() {
  return Boolean(await getMeta('recWrap'));
}

// From Settings: her PIN → { code, save } or null if the PIN is wrong. The new code is only
// stored when she calls save() ("I wrote it down"); until then the old code keeps working.
export async function makeRecoveryCode(pin) {
  if (await isLockedOut()) return null;
  const raw = await rawFromPin(pin);
  if (!raw) {
    await countFail();
    return null;
  }
  const code = newCode();
  return { code, save: () => saveRecovery(raw, code) };
}

// Emergency-PIN (decoy) mode: a code that looks real but is never stored.
export const fakeRecoveryCode = () => newCode();

// The vault key's raw bytes if this recovery code is right, else null.
async function rawFromCode(code) {
  const recWrap = await getMeta('recWrap');
  if (!recWrap) return null;
  try {
    return new Uint8Array(await decryptBytes(await deriveKey(cleanCode(code), await getMeta('recSalt')), recWrap));
  } catch {
    return null;
  }
}

// Forgot PIN, step 1 (on the calculator): is this the recovery code? A wrong code counts as a
// wrong PIN, so nobody can guess codes, and nothing on screen shows that Mela exists.
export async function checkRecoveryCode(code) {
  if (!validCode(code) || (await isLockedOut())) return false;
  if (await rawFromCode(code)) return true;
  await countFail();
  return false;
}

// Forgot PIN: recovery code + new PIN → { ok: true, key } | { ok: false, why: 'code' | 'locked' | 'duress' }.
// All files stay; only the PIN changes. The same code keeps working afterwards.
export async function resetPinWithCode(code, newPin) {
  if (await isLockedOut()) return { ok: false, why: 'locked' };
  const raw = await rawFromCode(code);
  if (!raw) {
    await countFail();
    return { ok: false, why: 'code' };
  }
  const salt = await getMeta('salt');
  const newKey = await deriveKey(newPin, salt);
  const duressCheck = await getMeta('duressCheck');
  if (duressCheck && (await keyOpens(newKey, duressCheck))) return { ok: false, why: 'duress' };
  await setMeta('wrap', await encryptBytes(newKey, raw));
  await setMeta('fails', { count: 0, until: 0 });
  return { ok: true, key: await importDataKey(raw) };
}

export const validPin = (p) => /^\d{4,6}$/.test(p);
