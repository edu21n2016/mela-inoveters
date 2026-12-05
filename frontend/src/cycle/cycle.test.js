import { test } from 'node:test';
import assert from 'node:assert/strict';
import { averageLength, cycleInfo, dayKind, seedStarts } from './cycle.js';

test('first use looks lived in: day 12 of 28', () => {
  const starts = seedStarts('2026-12-05');
  const info = cycleInfo(starts, '2026-12-05');
  assert.equal(info.day, 12);
  assert.equal(info.length, 28);
  assert.equal(info.toNext, 17);
  assert.equal(info.periodDay, 0);
});

test('average length uses the last cycles and stays in range', () => {
  assert.equal(averageLength(['2026-09-01', '2026-10-01', '2026-10-31']), 30);
  assert.equal(averageLength(['2026-11-01']), 28);
  assert.equal(averageLength(['2026-01-01', '2026-01-18']), 21);
});

test('period days, late period and calendar marks', () => {
  const starts = ['2026-10-08', '2026-11-05'];
  const during = cycleInfo(starts, '2026-11-07');
  assert.equal(during.periodDay, 3);
  const late = cycleInfo(starts, '2026-12-06');
  assert.equal(late.toNext, -3);
  const info = cycleInfo(starts, '2026-11-20');
  assert.equal(dayKind('2026-11-06', starts, info), 'period');
  assert.equal(dayKind('2026-12-04', starts, info), 'expected');
  assert.equal(dayKind('2026-11-19', starts, info), 'fertile');
  assert.equal(dayKind('2026-11-28', starts, info), '');
});
