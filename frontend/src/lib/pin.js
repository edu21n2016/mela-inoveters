// PINs: set up, check, emergency PIN, wrong-PIN waits, recovery code.
//
// Saved in meta (never the PIN or code themselves):
//   salt        – random, for turning the PIN into a key
//   pinBox      – the vault key, locked with the PIN key
//   codeSalt    – random, for the recovery code
//   codeBox     – the vault key, locked with the recovery-code key
//   sosBox      – a small box only the emergency PIN opens (so we can recognise it)
//   tries       – wrong tries: { count, until, blocks }
import { keyFromSecret, lock, opens, randomBytes, unlock, vaultKeyFromBytes } from './crypto.js';
import { getMeta, setMeta } from './db.js';

const MARK = new TextEncoder().encode('mela');
const CODE_LENGTH = 16;
const TRIES_PER_BLOCK = 5;
// Each block of 5 wrong tries makes her wait longer. Nothing is ever deleted:
// an abuser could otherwise destroy her evidence on purpose by typing wrong PINs.
const WAIT_MINUTES = [5, 5, 15, 30, 60];
// No waits during development, so the team can test freely.
const WAITS_ON = !import.meta.env?.DEV;

export const validPin = (pin) => /^\d{4,6}$/.test(pin);
export const formatCode = (code) => code.replace(/(\d{4})(?=\d)/g, '$1 ');
export const waitMinutes = (blocks) => WAIT_MINUTES[Math.min(blocks, WAIT_MINUTES.length - 1)];

export const isSetUp = async () => Boolean(await getMeta('salt'));

// 16 digits, each one equally likely (bytes ≥ 250 are skipped to avoid bias).
function newCode() {
  let code = '';
  while (code.length < CODE_LENGTH) {
    for (const b of randomBytes(32)) if (b < 250 && code.length < CODE_LENGTH) code += b % 10;
  }
  return code;
}

// Setup → { key, code }: the vault key (kept in memory) and the recovery code (shown once).
export async function setupPins(pin, sosPin) {
  const raw = randomBytes(32);
  const salt = randomBytes(16);
  const codeSalt = randomBytes(16);
  const code = newCode();

  await setMeta('pinBox', await lock(await keyFromSecret(pin, salt), raw));
  await setMeta('codeBox', await lock(await keyFromSecret(code, codeSalt), raw));
  await setMeta('sosBox', await lock(await keyFromSecret(sosPin, salt), MARK));
  await setMeta('codeSalt', codeSalt);
  await setMeta('tries', { count: 0, until: 0, blocks: 0 });
  await setMeta('salt', salt); // last: only now is setup complete

  return { key: await vaultKeyFromBytes(raw), code };
}

async function isWaiting() {
  if (!WAITS_ON) return false;
  const t = (await getMeta('tries')) ?? { until: 0 };
  return Date.now() < t.until;
}

async function countWrong() {
  const t = (await getMeta('tries')) ?? { count: 0, until: 0, blocks: 0 };
  const count = t.count + 1;
  if (count < TRIES_PER_BLOCK) return setMeta('tries', { ...t, count });
  return setMeta('tries', { count: 0, until: Date.now() + waitMinutes(t.blocks) * 60_000, blocks: t.blocks + 1 });
}

async function isSosPin(pin) {
  return opens(await keyFromSecret(pin, await getMeta('salt')), await getMeta('sosBox'));
}

// → { mode: 'vault', key } | { mode: 'sos' } | { mode: 'wrong' } | { mode: 'waiting' }
export async function checkPin(pin) {
  // The emergency PIN works even while she has to wait: the alert must always go out.
  if (await isWaiting()) return (await isSosPin(pin)) ? { mode: 'sos' } : { mode: 'waiting' };
  try {
    const raw = await unlock(await keyFromSecret(pin, await getMeta('salt')), await getMeta('pinBox'));
    await setMeta('tries', { count: 0, until: 0, blocks: 0 });
    return { mode: 'vault', key: await vaultKeyFromBytes(raw) };
  } catch {
    // not her PIN
  }
  if (await isSosPin(pin)) return { mode: 'sos' };
  await countWrong();
  return { mode: 'wrong' };
}

// Forgot PIN: the recovery code + a new PIN → { ok, key } . Every file stays.
export async function resetPin(code, newPin) {
  if (await isWaiting()) return { ok: false, why: 'waiting' };
  let raw;
  try {
    raw = await unlock(await keyFromSecret(code, await getMeta('codeSalt')), await getMeta('codeBox'));
  } catch {
    await countWrong();
    return { ok: false, why: 'code' };
  }
  if (await isSosPin(newPin)) return { ok: false, why: 'sos' };
  await setMeta('pinBox', await lock(await keyFromSecret(newPin, await getMeta('salt')), raw));
  await setMeta('tries', { count: 0, until: 0, blocks: 0 });
  return { ok: true, key: await vaultKeyFromBytes(raw) };
}

// Is this the recovery code? (Checked on the calculator, so it counts as a wrong try if not.)
export async function isRecoveryCode(code) {
  if (code.length !== CODE_LENGTH || (await isWaiting())) return false;
  try {
    await unlock(await keyFromSecret(code, await getMeta('codeSalt')), await getMeta('codeBox'));
    return true;
  } catch {
    await countWrong();
    return false;
  }
}

export const hasRecoveryCode = async () => Boolean(await getMeta('codeBox'));

// Settings: her PIN → { code, save } (or null if the PIN is wrong). The new code replaces the old
// one only when she calls save() ("I wrote it down"); until then the old code keeps working.
export async function makeRecoveryCode(pin) {
  if (await isWaiting()) return null;
  let raw;
  try {
    raw = await unlock(await keyFromSecret(pin, await getMeta('salt')), await getMeta('pinBox'));
  } catch {
    await countWrong();
    return null;
  }
  const code = newCode();
  const save = async () => {
    const codeSalt = randomBytes(16);
    await setMeta('codeBox', await lock(await keyFromSecret(code, codeSalt), raw));
    await setMeta('codeSalt', codeSalt);
  };
  return { code, save };
}

// Emergency-PIN mode: a code that looks real but is never saved.
export const fakeRecoveryCode = () => newCode();
