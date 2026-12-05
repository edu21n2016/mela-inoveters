import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deriveKey, deriveRawBits, importDataKey, encryptBytes, decryptBytes, randomBytes } from './crypto.js';

const text = (b) => new TextDecoder().decode(b);

test('older phones keep their files: the PIN key and its raw bits are the same key', async () => {
  const salt = randomBytes(16);
  const box = await encryptBytes(await deriveKey('1234', salt), new TextEncoder().encode('photo'));
  const moved = await importDataKey(await deriveRawBits('1234', salt));
  assert.equal(text(await decryptBytes(moved, box)), 'photo');
});

test('a locked copy of the vault key opens only with the right PIN or code', async () => {
  const salt = randomBytes(16);
  const raw = randomBytes(32);
  const wrap = await encryptBytes(await deriveKey('4821993011756642', salt), raw);
  const back = new Uint8Array(await decryptBytes(await deriveKey('4821993011756642', salt), wrap));
  assert.deepEqual(back, raw);
  await assert.rejects(decryptBytes(await deriveKey('4821993011756643', salt), wrap));
});
