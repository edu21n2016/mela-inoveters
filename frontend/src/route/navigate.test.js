import { test } from 'node:test';
import assert from 'node:assert/strict';
import area from './demoArea.js';
import { cumulative, locate, pointAt, progress } from './navigate.js';

const route = area.routes.find((r) => r.id === 'churchill');
const cum = cumulative(route.path);

test('every route has turn instructions in order', () => {
  for (const r of area.routes) {
    assert.ok(r.steps.length > 3);
    assert.ok(r.steps.every((s, k) => k === 0 || s.i > r.steps[k - 1].i));
  }
});

test('a point on the route is located where it is', () => {
  const p = pointAt(route.path, 800, cum);
  const { along, away } = locate(p, route.path, cum);
  assert.ok(Math.abs(along - 800) < 1);
  assert.ok(away < 1);
});

test('at the start: first turn is next, nothing arrived', () => {
  const p = progress(route, route.path[0], cum);
  assert.equal(p.next, route.steps[0]);
  assert.equal(p.arrived, false);
  assert.equal(p.offRoute, false);
});

test('half way: a later turn is next and less is left', () => {
  const p = progress(route, pointAt(route.path, cum.at(-1) / 2, cum), cum);
  assert.ok(p.next && cum[p.next.i] > cum.at(-1) / 2);
  assert.ok(Math.abs(p.left - cum.at(-1) / 2) < 1);
});

test('at the end: arrived', () => {
  assert.equal(progress(route, route.path.at(-1), cum).arrived, true);
});

test('far away (Bole) is off the route', () => {
  assert.equal(progress(route, [38.79, 8.99], cum).offRoute, true);
});
