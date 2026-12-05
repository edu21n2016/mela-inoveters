// Place search and walking routes for ANY place (outside the demo area).
// Uses OpenStreetMap's free public services: Nominatim (search) and the OSRM foot router.
// PRIVACY: these outside servers see the places she searches, so her own position is blurred
// before it leaves the phone: about 1 km for search, about 100 m for the route start.
// TODO(backend step): send these requests through Mela's own server, so no outside company
// learns where she is going. (Public servers are also for light use only.)
const SEARCH = 'https://nominatim.openstreetmap.org/search';
const ROUTER = 'https://routing.openstreetmap.de/routed-foot/route/v1/foot';
const WALK_M_PER_MIN = 75;
const blur = (pt, digits) => pt.map((x) => Number(x.toFixed(digits))); // 2 digits ≈ 1 km, 3 ≈ 100 m
const opts = { referrerPolicy: 'strict-origin', cache: 'no-store' }; // OSM asks apps to say which site calls

// Places in Ethiopia, closest to her first when we know where she is. [lng, lat]
export async function searchPlaces(q, near, lang = 'en') {
  const p = new URLSearchParams({ q, format: 'jsonv2', limit: '6', countrycodes: 'et', 'accept-language': `${lang},en` });
  if (near) {
    const [x, y] = blur(near, 2);
    p.set('viewbox', [x - 0.25, y + 0.25, x + 0.25, y - 0.25].map((v) => v.toFixed(2)).join(','));
  }
  const res = await fetch(`${SEARCH}?${p}`, opts);
  if (!res.ok) throw new Error(`search ${res.status}`);
  const seen = new Set();
  return (await res.json())
    .map((x) => {
      const parts = x.display_name.split(',').map((t) => t.trim());
      return { name: parts[0], detail: parts.slice(1, 3).join(', '), at: [Number(x.lon), Number(x.lat)] };
    })
    .filter((p) => { const k = `${p.name}|${p.detail}`; if (seen.has(k)) return false; seen.add(k); return true; });
}

const TURN = { left: 'left', right: 'right', 'slight left': 'slight-left', 'slight right': 'slight-right', 'sharp left': 'sharp-left', 'sharp right': 'sharp-right' };

// Up to 3 walking routes from → to, in the same shape as the demo routes:
// { id, via, path: [[lng,lat]…], steps: [{ i, turn, name }], meters, minutes }
export async function walkingRoutes(from, to) {
  const res = await fetch(`${ROUTER}/${blur(from, 3).join(',')};${to.join(',')}?alternatives=3&overview=full&geometries=geojson&steps=true`, opts);
  if (!res.ok) throw new Error(`route ${res.status}`);
  const data = await res.json();
  if (data.code !== 'Ok') throw new Error(data.code);
  return data.routes.map((r, k) => {
    const path = r.geometry.coordinates;
    const raw = r.legs.flatMap((l) => l.steps);
    // The street walked longest names the route ("Via Churchill Avenue").
    const named = raw.filter((x) => x.name).sort((a, b) => b.distance - a.distance)[0];
    const steps = [];
    let from = 0;
    for (const st of raw) {
      const turn = TURN[st.maneuver.modifier];
      if (!turn || st.maneuver.type === 'depart' || st.maneuver.type === 'arrive') continue;
      const [x, y] = st.maneuver.location;
      let best = from;
      let bestD = Infinity;
      for (let i = from; i < path.length; i += 1) {
        const d = (path[i][0] - x) ** 2 + (path[i][1] - y) ** 2;
        if (d < bestD) { bestD = d; best = i; }
      }
      if (best <= from && steps.length) continue;
      steps.push({ i: best, turn, name: st.name || '' });
      from = best;
    }
    return { id: `r${k}`, via: named?.name || '', path, steps, meters: r.distance, minutes: Math.max(1, Math.round(r.distance / WALK_M_PER_MIN)) };
  });
}
