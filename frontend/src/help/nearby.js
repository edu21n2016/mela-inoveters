// Real places near her: hospitals, health centres, clinics and police stations from
// OpenStreetMap (Nominatim, the same free service Navigate uses), nearest first, with a phone
// number when one is listed.
// PRIVACY: we send only a rounded area (about 1 km), never her exact place. Distances are worked
// out on this phone with her exact location.
// First through Mela's server (backend/app/routers/help.py), so OpenStreetMap never sees her phone;
// only if our server cannot answer does the phone ask OpenStreetMap (Nominatim) itself.
import { metres } from './places.js';

const SEARCH = 'https://nominatim.openstreetmap.org/search';
const BOX = 0.05; // about 5.5 km each way
// Searched one after another: the public server allows about one request a second.
const LOOKUPS = ['hospital', 'health center', 'clinic', 'police'];
const KINDS = { hospital: 'hospital', clinic: 'health', doctors: 'health', centre: 'health', midwife: 'midwife', police: 'police' };
const NOT_FOR_HER = /dental|dentist|aesthetic|beauty|cosmetic|veterinar|animal|optic|\beye\b|laborator|diagnos|imaging|vaccin|pharmac|physiotherap|\bspa\b/i;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const phoneOf = (t) => {
  if (!t) return null;
  const raw = t.phone || t['contact:phone'] || t['phone:mobile'] || t['contact:mobile'] || '';
  const first = raw.split(/[;,/]/)[0].trim();
  return first.replace(/[^\d+]/g, '').length >= 3 ? first : null;
};

// Kept for 10 minutes on this phone, so opening Help again does not search again.
const cache = new Map();
const KEEP_MS = 10 * 60_000;
const nearestFirst = (list, here) => list.map((p) => ({ ...p, away: metres(here, p.at) })).sort((m, k) => m.away - k.away);

// [lng, lat] → places nearest first: { id, kind, name, area, at, phone, away }.
// onUpdate gets the list so far, so the first places show while the rest load.
export async function nearbyPlaces(here, lang = 'en', { signal, onUpdate } = {}) {
  const lng = Number(here[0].toFixed(2));
  const lat = Number(here[1].toFixed(2));
  const cacheKey = `${lng},${lat},${lang}`;
  const kept = cache.get(cacheKey);
  if (kept && Date.now() - kept.at < KEEP_MS) return nearestFirst(kept.list, here);

  // Mela's server: one request for every kind of place.
  try {
    const ctrl = new AbortController();
    const stop = () => ctrl.abort();
    signal?.addEventListener('abort', stop);
    const timer = setTimeout(stop, 12_000);
    const res = await fetch(`/api/help/nearby?lat=${lat}&lng=${lng}&lang=${lang}`, { cache: 'no-store', signal: ctrl.signal })
      .finally(() => { clearTimeout(timer); signal?.removeEventListener('abort', stop); });
    if (res.ok) {
      const { places } = await res.json();
      if (Array.isArray(places) && places.length) {
        cache.set(cacheKey, { at: Date.now(), list: places });
        const list = nearestFirst(places, here);
        onUpdate?.(list);
        return list;
      }
    }
  } catch (e) {
    if (signal?.aborted) throw new DOMException('aborted', 'AbortError');
    // our server is unreachable: ask OpenStreetMap below
  }

  const found = new Map();
  let ok = 0;
  for (const [n, q] of LOOKUPS.entries()) {
    if (n) await wait(1100);
    if (signal?.aborted) throw new DOMException('aborted', 'AbortError');
    const p = new URLSearchParams({
      q, format: 'jsonv2', limit: '40', extratags: '1', addressdetails: '1', bounded: '1', countrycodes: 'et',
      viewbox: [lng - BOX, lat + BOX, lng + BOX, lat - BOX].join(','), 'accept-language': `${lang},en`,
    });
    let rows;
    try {
      const res = await fetch(`${SEARCH}?${p}`, { referrerPolicy: 'strict-origin', cache: 'no-store', signal });
      if (!res.ok) continue;
      rows = await res.json();
      ok += 1;
    } catch (e) {
      if (e.name === 'AbortError') throw e;
      continue;
    }
    for (const x of rows) {
      const kind = KINDS[x.type];
      if (!kind || !['amenity', 'healthcare'].includes(x.category) || !x.name || NOT_FOR_HER.test(x.name)) continue;
      const key = `${x.osm_type}${x.osm_id}`;
      const at = [Number(x.lon), Number(x.lat)];
      const phone = phoneOf(x.extratags);
      // The same place can be mapped twice (a point and a building): keep one, with any phone either has.
      const twin = found.get(key) || [...found.values()].find((f) => f.name.toLowerCase() === x.name.toLowerCase() && metres(f.at, at) < 300);
      if (twin) {
        twin.phone ||= phone;
        continue;
      }
      const a = x.address || {};
      // Addis Ababa: county = sub-city (Bole, Kirkos, Arada…), suburb = neighbourhood (4 Kilo, Gerji…).
      found.set(key, {
        id: key, kind, name: x.name, at, phone,
        area: a.suburb || a.neighbourhood || a.quarter || a.road || '',
        subcity: a.county || a.city_district || a.city || '',
      });
    }
    onUpdate?.(nearestFirst([...found.values()], here));
  }
  if (!ok) throw new Error('places unavailable');
  const list = [...found.values()];
  if (ok === LOOKUPS.length) cache.set(cacheKey, { at: Date.now(), list });
  return nearestFirst(list, here);
}
