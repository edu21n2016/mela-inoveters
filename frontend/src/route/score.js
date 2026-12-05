// Safety score for walking routes (SRS: safest route). Pure functions, no UI, so the backend
// can reuse the same rules later. Every point added or removed becomes a plain-language reason,
// so she can see WHY a route is called safer instead of trusting a magic number.

const NEAR_M = 60; // a light, shop or report counts if it is this close to the route
const POLICE_M = 200; // a police post helps from a little further away
const WALK_M_PER_MIN = 75; // about 4.5 km/h

// Metres between two [lng, lat] points (flat-earth approximation: fine inside a city).
function metres(a, b) {
  const x = (b[0] - a[0]) * 111_320 * Math.cos(((a[1] + b[1]) / 2) * (Math.PI / 180));
  const y = (b[1] - a[1]) * 110_540;
  return Math.hypot(x, y);
}

export function pathLength(path) {
  let total = 0;
  for (let i = 1; i < path.length; i += 1) total += metres(path[i - 1], path[i]);
  return total;
}

// Shortest distance in metres from a point to a polyline.
export function distanceToPath(pt, path) {
  let best = Infinity;
  for (let i = 1; i < path.length; i += 1) {
    const a = path[i - 1];
    const b = path[i];
    const ab = [b[0] - a[0], b[1] - a[1]];
    const len2 = ab[0] ** 2 + ab[1] ** 2;
    const k = len2 ? Math.max(0, Math.min(1, ((pt[0] - a[0]) * ab[0] + (pt[1] - a[1]) * ab[1]) / len2)) : 0;
    best = Math.min(best, metres(pt, [a[0] + ab[0] * k, a[1] + ab[1] * k]));
  }
  return best;
}

export const isNight = (hour) => hour >= 19 || hour < 6;
export const isOpenAt = ([from, to], hour) => hour >= from && hour < to;

// Returns one entry per route, safest first, each with its score (0–100) and reasons.
export function scoreRoutes(area, hour) {
  const night = isNight(hour);
  const scored = area.routes.map((route) => {
    const meters = pathLength(route.path);
    const km = meters / 1000;
    const near = (f, limit = NEAR_M) => distanceToPath(f.at, route.path) <= limit;

    const lights = area.features.filter((f) => f.kind === 'light' && near(f)).length;
    const busyAll = area.features.filter((f) => f.kind === 'busy' && near(f));
    const busy = busyAll.filter((f) => isOpenAt(f.open, hour)).length;
    const police = area.features.filter((f) => f.kind === 'police' && near(f, POLICE_M)).length;
    const incidents = area.features.filter((f) => f.kind === 'incident' && near(f));
    const reports = incidents.reduce((n, f) => n + f.count, 0);
    // At night, reports of night-time incidents weigh fully; by day they weigh half.
    const weighted = incidents.reduce((n, f) => n + f.count * (night || !f.night ? 1 : 0.5), 0);

    const lightPts = Math.min(lights / km / 8, 1) * (night ? 30 : 8);
    const busyPts = Math.min(busy / km / 3, 1) * 25;
    const policePts = Math.min(police, 2) * 10;
    const raw = 45 + lightPts + busyPts + policePts - weighted * 9;

    return {
      ...route,
      meters,
      minutes: Math.round(meters / WALK_M_PER_MIN),
      lights,
      busy,
      quiet: busy === 0 && busyAll.length > 0,
      police,
      reports,
      raw,
    };
  });

  // A longer walk is more time outside. By day that matters more than light;
  // at night a few extra minutes on a lit, busy street are worth it.
  const perExtraMinute = night ? 0.5 : 2.5;
  const fastest = Math.min(...scored.map((r) => r.minutes));
  for (const r of scored) {
    r.extraMinutes = r.minutes - fastest;
    r.score = Math.round(Math.max(0, Math.min(100, r.raw - r.extraMinutes * perExtraMinute)));
    delete r.raw;
  }
  scored.sort((a, b) => b.score - a.score);
  scored[0].safest = true;
  return scored;
}

// The reasons to show for one scored route, most important first.
// Each is { icon, key, n, good } — the screen turns `key` into text in her language.
export function reasonsFor(r, hour) {
  const night = isNight(hour);
  const out = [];
  if (r.reports > 0) out.push({ icon: 'warning', key: 'whyReports', n: r.reports, good: false });
  else out.push({ icon: 'check', key: 'whyNoReports', good: true });
  if (r.police > 0) out.push({ icon: 'police', key: 'whyPolice', n: r.police, good: true });
  if (r.busy > 0) out.push({ icon: 'people', key: 'whyBusy', n: r.busy, good: true });
  else out.push({ icon: 'people', key: 'whyQuiet', good: false });
  out.push({ icon: 'light', key: night ? 'whyLightsNight' : 'whyLights', n: r.lights, good: r.lights / (r.meters / 1000) >= 5 });
  if (r.extraMinutes > 0) out.push({ icon: 'clock', key: 'whyLonger', n: r.extraMinutes, good: null });
  return out;
}
