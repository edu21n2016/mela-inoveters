// Encryption with the browser's own Web Crypto API (no library).
//
// Her files are locked with one random "vault key". That key is saved twice, each copy locked:
//   - with a key made from her PIN
//   - with a key made from her recovery code
// Either one opens the vault. The PIN and the code themselves are never saved anywhere.

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// PBKDF2 rounds: makes each PIN guess slow (about 0.3 s on a cheap phone).
const ROUNDS = 200_000;

export const randomBytes = (n) => crypto.getRandomValues(new Uint8Array(n));

// PIN (or recovery code) + salt → AES key.
export async function keyFromSecret(secret, salt) {
  const material = await crypto.subtle.importKey('raw', encoder.encode(secret), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: ROUNDS, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

// Raw 32 random bytes → the vault key. Not exportable: it lives only in memory while unlocked.
export const vaultKeyFromBytes = (raw) =>
  crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);

// A "box" is { iv, data }: what we store instead of the plain bytes.
export async function lock(key, bytes) {
  const iv = randomBytes(12);
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes);
  return { iv, data };
}

export const unlock = (key, box) => crypto.subtle.decrypt({ name: 'AES-GCM', iv: box.iv }, key, box.data);

export const lockJson = (key, value) => lock(key, encoder.encode(JSON.stringify(value)));
export const unlockJson = async (key, box) => JSON.parse(decoder.decode(await unlock(key, box)));

// true if this key opens the box (wrong key → AES-GCM refuses).
export async function opens(key, box) {
  try {
    await unlock(key, box);
    return true;
  } catch {
    return false;
  }
}

// Fingerprint of a file, so later anyone can check it was not changed.
export async function sha256Hex(buffer) {
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
