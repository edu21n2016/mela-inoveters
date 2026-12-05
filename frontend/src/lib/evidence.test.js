import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { keep, loadAll, makeItem, remove, verify } from './evidence.js';
import { getAllItems, wipeAll } from './db.js';
import { checkPin, makeRecoveryCode, resetPin, setupPins } from './pin.js';

beforeEach(wipeAll);

describe('evidence', () => {
  it('keeps a note encrypted and loads it back with its seal', async () => {
    const { key } = await setupPins('2580', '1111');
    const item = await makeItem({ type: 'note', note: 'Test note (fictional)', withLocation: false });
    expect(item.sha256).toMatch(/^[0-9a-f]{64}$/);
    await keep(key, item);

    const stored = JSON.stringify(await getAllItems());
    expect(stored).not.toContain('Test note');

    const [loaded] = await loadAll(key);
    expect(loaded.note).toBe('Test note (fictional)');
    expect(await verify(loaded)).toBe(true);
    expect(await verify({ ...loaded, note: 'changed' })).toBe(false);
  });

  it('keeps a file (blob) and deletes it', async () => {
    const { key } = await setupPins('2580', '1111');
    const blob = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' });
    const item = await makeItem({ type: 'photo', blob, withLocation: false });
    await keep(key, item);
    const [loaded] = await loadAll(key);
    expect(new Uint8Array(await loaded.blob.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
    await remove(item.id);
    expect(await loadAll(key)).toEqual([]);
  });

  it('a gallery file keeps its own date and gets no location', async () => {
    const blob = new File([new Uint8Array([9])], 'x.jpg', { type: 'image/jpeg', lastModified: Date.UTC(2026, 0, 2) });
    const item = await makeItem({ type: 'photo', blob, imported: true });
    expect(item.capturedAt).toBe('2026-01-02T00:00:00.000Z');
    expect(item.location).toBeNull();
    expect(item.imported).not.toBeNull();
  });
});

describe('new recovery code from Settings', () => {
  it('works only after save, and the old code stops working', async () => {
    const { code: oldCode } = await setupPins('2580', '1111');
    expect(await makeRecoveryCode('9999')).toBeNull();
    const fresh = await makeRecoveryCode('2580');
    expect((await resetPin(fresh.code, '4444')).ok).toBe(false); // not saved yet
    await fresh.save();
    expect((await resetPin(oldCode, '4444')).ok).toBe(false);
    expect((await resetPin(fresh.code, '4444')).ok).toBe(true);
    expect((await checkPin('4444')).mode).toBe('vault');
  });
});
