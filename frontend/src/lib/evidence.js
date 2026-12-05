// Evidence: make an item (time + place + SHA-256 seal), keep it encrypted, load, check, delete.
import { lock, lockJson, sha256Hex, unlock, unlockJson } from './crypto.js';
import { deleteItem, getAllItems, putItem } from './db.js';
import { getLocation } from './location.js';

const bytesOf = async (item) => (item.blob ? item.blob.arrayBuffer() : new TextEncoder().encode(item.note).buffer);

// An unsaved item, in memory only. type: 'photo' | 'audio' | 'video' | 'note'.
// From the gallery (imported): the time is the file's own date and no location is added,
// because where she is now is not where the photo was taken.
export async function makeItem({ type, blob = null, note = '', withLocation = true, imported = false }) {
  const item = { type, blob, note };
  const bytes = await bytesOf(item);
  return {
    id: crypto.randomUUID(),
    type,
    mime: blob?.type || 'text/plain',
    note,
    capturedAt: new Date(imported && blob?.lastModified ? blob.lastModified : Date.now()).toISOString(),
    imported: imported ? new Date().toISOString() : null, // when it was added to Mela
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    location: withLocation && !imported ? await getLocation() : null,
    sha256: await sha256Hex(bytes),
    size: bytes.byteLength,
    blob,
  };
}

export async function keep(key, item) {
  const { blob, ...meta } = item;
  const record = { id: item.id, meta: await lockJson(key, meta) };
  if (blob) record.blob = await lock(key, await blob.arrayBuffer());
  await putItem(record);
}

// Every item this key opens, newest first. Anything it can't open is skipped, not a crash.
export async function loadAll(key) {
  const out = [];
  for (const rec of await getAllItems()) {
    try {
      const meta = await unlockJson(key, rec.meta);
      const blob = rec.blob ? new Blob([await unlock(key, rec.blob)], { type: meta.mime }) : null;
      out.push({ ...meta, blob });
    } catch {
      // not readable with this key
    }
  }
  return out.sort((a, b) => b.capturedAt.localeCompare(a.capturedAt));
}

// The seal: true if the content still matches the SHA-256 made when it was captured.
export async function verify(item) {
  return (await sha256Hex(await bytesOf(item))) === item.sha256;
}

export const remove = deleteItem;
