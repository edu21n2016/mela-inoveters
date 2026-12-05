import { test } from 'node:test';
import assert from 'node:assert/strict';
import area from './demoArea.js';
import { scoreRoutes, reasonsFor, distanceToPath, isNight } from './score.js';

test('night and day', () => {
  assert.equal(isNight(21), true);
  assert.equal(isNight(3), true);
  assert.equal(isNight(14), false);
});

test('distance to a path', () => {
  const path = [[38.75, 9.03], [38.76, 9.03]];
  assert.ok(distanceToPath([38.755, 9.03], path) < 1);
  assert.ok(Math.abs(distanceToPath([38.755, 9.031], path) - 110.5) < 1);
});

test('every route gets a score between 0 and 100, safest first', () => {
  for (const hour of [8, 14, 21, 2]) {
    const r = scoreRoutes(area, hour);
    assert.equal(r.length, 3);
    assert.ok(r.every((x) => x.score >= 0 && x.score <= 100));
    assert.ok(r[0].safest && !r[1].safest);
    assert.ok(r[0].score >= r[1].score && r[1].score >= r[2].score);
  }
});

test('at night the lit, busy avenue with police wins even though it is longer', () => {
  const [best] = scoreRoutes(area, 21);
  assert.equal(best.id, 'churchill');
  assert.ok(best.extraMinutes > 0);
});

test('a road that is busy by day loses points at night when the shops close', () => {
  const day = scoreRoutes(area, 14).find((r) => r.id === 'tewodros');
  const night = scoreRoutes(area, 21).find((r) => r.id === 'tewodros');
  assert.ok(day.busy > 0 && night.busy === 0);
  assert.ok(night.score < day.score - 15);
});

test('the dark back street with reports is last at night', () => {
  assert.equal(scoreRoutes(area, 21).at(-1).id, 'adwa');
});

test('reasons explain the score', () => {
  const [best] = scoreRoutes(area, 21);
  const keys = reasonsFor(best, 21).map((x) => x.key);
  assert.ok(keys.includes('whyPolice'));
  assert.ok(keys.includes('whyLightsNight'));
});
