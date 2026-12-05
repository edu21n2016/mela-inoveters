// Turn-by-turn navigation along one route (pure functions, no UI).
// Positions are [lng, lat]. Distances in metres.

const WALK_M_PER_MIN = 75;
export const ARRIVED_M = 30; // closer than this to the end = arrived
export const OFF_ROUTE_M = 60; // further than this from the line = off the route

function metres(a, b) {
  const x = (b[0] - a[0]) * 111_320 * Math.cos(((a[1] + b[1]) / 2) * (Math.PI / 180));
  const y = (b[1] - a[1]) * 110_540;
  return Math.hypot(x, y);
}

// Distance from the start to every point of the path.
export function cumulative(path) {
  const out = [0];
  for (let i = 1; i < path.length; i += 1) out.push(out[i - 1] + metres(path[i - 1], path[i]));
  return out;
}

// Where along the route is `pos`? Returns how far along (m) and how far from the line (m).
export function locate(pos, path, cum = cumulative(path)) {
  let best = { along: 0, away: Infinity };
  for (let i = 1; i < path.length; i += 1) {
    const a = path[i - 1];
    const b = path[i];
    const ab = [b[0] - a[0], b[1] - a[1]];
    const len2 = ab[0] ** 2 + ab[1] ** 2;
    const k = len2 ? Math.max(0, Math.min(1, ((pos[0] - a[0]) * ab[0] + (pos[1] - a[1]) * ab[1]) / len2)) : 0;
    const p = [a[0] + ab[0] * k, a[1] + ab[1] * k];
    const away = metres(pos, p);
    if (away < best.away) best = { along: cum[i - 1] + k * (cum[i] - cum[i - 1]), away };
  }
  return best;
}

// The point `along` metres from the start (used by the demo walk).
export function pointAt(path, along, cum = cumulative(path)) {
  if (along <= 0) return path[0];
  for (let i = 1; i < path.length; i += 1) {
    if (cum[i] >= along) {
      const k = (along - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
      return [path[i - 1][0] + (path[i][0] - path[i - 1][0]) * k, path[i - 1][1] + (path[i][1] - path[i - 1][1]) * k];
    }
  }
  return path.at(-1);
}

// Everything the navigation screen shows for one position.
export function progress(route, pos, cum = cumulative(route.path)) {
  const total = cum.at(-1);
  const { along, away } = locate(pos, route.path, cum);
  const left = Math.max(0, total - along);
  const next = route.steps.find((st) => cum[st.i] > along + 5) ?? null;
  return {
    along,
    left,
    minutesLeft: Math.max(1, Math.round(left / WALK_M_PER_MIN)),
    offRoute: away > OFF_ROUTE_M,
    arrived: left < ARRIVED_M && away < OFF_ROUTE_M,
    next, // null = only the destination is left
    toNext: next ? cum[next.i] - along : left,
    done: total ? along / total : 0,
  };
}
