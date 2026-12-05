// Evidence items: create (time + place + SHA-256 seal), keep (encrypt under PIN), load, delete.
import { encryptBytes, decryptBytes, encryptJson, decryptJson, sha256Hex } from './crypto.js';
import { putItem, getAllItems, deleteItem, clearItems } from './db.js';
import { getLocation } from './location.js';

// Build an unsaved item in memory. Nothing touches storage until keep().
// From the gallery (imported = true): the time is the file's own date, and no location is
// added, because where she is now is not where the photo was taken.
export async function makeItem({ type, blob, note = '', withLocation = true, imported = false }) {
  const bytes = blob ? await blob.arrayBuffer() : new TextEncoder().encode(note).buffer;
  return {
    id: crypto.randomUUID(),
    type, // 'photo' | 'audio' | 'video' | 'note'
    mime: blob?.type || 'text/plain',
    note,
    capturedAt: new Date(imported && blob?.lastModified ? blob.lastModified : Date.now()).toISOString(),
    imported: imported ? new Date().toISOString() : null, // when it was added to Mela
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    location: withLocation && !imported ? await getLocation() : null,
    sha256: await sha256Hex(bytes),
    size: bytes.byteLength,
    blob: blob || null,
  };
}

export async function keep(key, item) {
  const { blob, ...meta } = item;
  const record = { id: item.id, meta: await encryptJson(key, meta) };
  if (blob) record.blob = await encryptBytes(key, await blob.arrayBuffer());
  await putItem(record);
}

export async function loadAll(key) {
  const out = [];
  for (const rec of await getAllItems()) {
    try {
      const meta = await decryptJson(key, rec.meta);
      const blob = rec.blob ? new Blob([await decryptBytes(key, rec.blob)], { type: meta.mime }) : null;
      out.push({ ...meta, blob });
    } catch {
      // Unreadable with this key: skip it rather than crash.
    }
  }
  return out.sort((a, b) => b.capturedAt.localeCompare(a.capturedAt));
}

// Re-check the seal: true if the content still matches its SHA-256 from capture time.
export async function verify(item) {
  const bytes = item.blob ? await item.blob.arrayBuffer() : new TextEncoder().encode(item.note).buffer;
  return (await sha256Hex(bytes)) === item.sha256;
}

export const remove = deleteItem;
export const removeAll = clearItems;
