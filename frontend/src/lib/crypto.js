// Encryption for the vault, using only the browser's built-in Web Crypto API.
// Files are locked with a random vault key. That key is stored twice, each copy locked:
// once with a key made from her PIN, once with a key made from her recovery code.
// So either one opens the vault, and neither the PIN nor the code is ever stored.

const enc = new TextEncoder();
const dec = new TextDecoder();
const ITERATIONS = 200_000; // PBKDF2 rounds: slow enough to resist guessing, ~0.3 s on a low-end phone

export function randomBytes(n) {
  return crypto.getRandomValues(new Uint8Array(n));
}

export async function deriveKey(pin, salt) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

// The same 256 bits deriveKey() turns into a key, as raw bytes. Used once, to move phones set up
// before recovery codes existed to the new layout without re-encrypting any file.
export async function deriveRawBits(pin, salt) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' }, base, 256));
}

// The vault key itself (random, 256 bits). Kept in memory as a key that cannot be exported.
export function importDataKey(raw) {
  return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

export async function encryptBytes(key, bytes) {
  const iv = randomBytes(12);
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes);
  return { iv, data };
}

export async function decryptBytes(key, { iv, data }) {
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data);
}

export const encryptJson = (key, obj) => encryptBytes(key, enc.encode(JSON.stringify(obj)));
export const decryptJson = async (key, box) => JSON.parse(dec.decode(await decryptBytes(key, box)));

// Returns true if `key` can open the check box (i.e. the PIN was right).
export async function keyOpens(key, box) {
  try {
    await decryptBytes(key, box);
    return true;
  } catch {
    return false;
  }
}

export async function sha256Hex(arrayBuffer) {
  const digest = await crypto.subtle.digest('SHA-256', arrayBuffer);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
