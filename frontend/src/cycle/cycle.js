// Period maths for "My Cycle" (the emergency-PIN screen). Dates are 'YYYY-MM-DD' strings in local time.

export const PERIOD_DAYS = 5;
const DEFAULT_LENGTH = 28;
const DAY = 86_400_000;

export const toKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parse = (key) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (key, n) => { const d = parse(key); d.setDate(d.getDate() + n); return toKey(d); };
export const diffDays = (a, b) => Math.round((parse(a) - parse(b)) / DAY); // a - b

// First use: three earlier periods, the last one 11 days ago, so the app looks lived in.
export function seedStarts(today) {
  const last = addDays(today, -11);
  return [addDays(last, -85), addDays(last, -57), addDays(last, -28), last];
}

// Average of the last 3 cycle lengths, kept between 21 and 35 days.
export function averageLength(starts) {
  const sorted = [...starts].sort();
  const gaps = sorted.slice(1).map((d, i) => diffDays(d, sorted[i])).filter((g) => g >= 15 && g <= 60).slice(-3);
  if (!gaps.length) return DEFAULT_LENGTH;
  const avg = Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length);
  return Math.min(35, Math.max(21, avg));
}

export function cycleInfo(starts, today) {
  const past = [...starts].filter((d) => d <= today).sort();
  const length = averageLength(past);
  const last = past.at(-1) || today;
  const day = diffDays(today, last) + 1;
  const next = addDays(last, length);
  const ovulation = addDays(next, -14);
  const fertileStart = addDays(ovulation, -5);
  const fertileEnd = addDays(ovulation, 1);
  return {
    length,
    last,
    day,
    next,
    toNext: diffDays(next, today),
    periodDay: day <= PERIOD_DAYS ? day : 0,
    fertileStart,
    fertileEnd,
    fertileNow: today >= fertileStart && today <= fertileEnd,
  };
}

// What a calendar day shows: 'period' (logged), 'expected' (predicted), 'fertile', or ''.
export function dayKind(key, starts, info) {
  if (starts.some((st) => key >= st && diffDays(key, st) < PERIOD_DAYS)) return 'period';
  for (let k = 0; k < 3; k += 1) { // the next three predicted periods
    const st = addDays(info.next, k * info.length);
    if (key >= st && diffDays(key, st) < PERIOD_DAYS && key > info.last) return 'expected';
    const ov = addDays(st, -14);
    if (key >= addDays(ov, -5) && key <= addDays(ov, 1) && key > info.last) return 'fertile';
  }
  return '';
}
