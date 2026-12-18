// Run: node --test --experimental-strip-types src/lib/planner.test.mjs   (Node ≥ 22.6)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blockProblem, clampBlock, durationLabel, isDayKey, shiftDay, timeLabel, totals } from './planner.ts';

const b = (id, s, e, category = 'SALES') => ({ id, startMin: s, endMin: e, category });

test('overlaps are rejected, touching blocks are fine, a block can move over its old self', () => {
  const day = [b('a', 9 * 60, 10 * 60), b('c', 14 * 60, 15 * 60, 'MEETING')];
  assert.equal(blockProblem(b(undefined, 10 * 60, 11 * 60), day), null);
  assert.match(blockProblem(b(undefined, 9 * 60 + 30, 10 * 60 + 30), day), /overlaps a block from 9am to 10am/);
  assert.equal(blockProblem(b('a', 9 * 60 + 30, 10 * 60 + 30), day), null);
});

test('invalid blocks', () => {
  assert.match(blockProblem(b(undefined, 600, 600), []), /end after/);
  assert.match(blockProblem(b(undefined, 601, 660), []), /15-minute/);
  assert.match(blockProblem({ startMin: 600, endMin: 660, category: 'NAP' }, []), /Unknown/);
});

test('clamping keeps blocks on the grid and at least 15 minutes long', () => {
  assert.deepEqual(clampBlock(5 * 60, 6 * 60), { startMin: 420, endMin: 435 });
  assert.deepEqual(clampBlock(22 * 60 + 50, 24 * 60), { startMin: 1365, endMin: 1380 });
  assert.deepEqual(clampBlock(9 * 60 + 7, 10 * 60 + 8), { startMin: 540, endMin: 615 });
});

test('labels and totals', () => {
  assert.equal(timeLabel(0), '12am');
  assert.equal(timeLabel(12 * 60 + 30), '12:30pm');
  assert.equal(timeLabel(21 * 60), '9pm');
  assert.equal(durationLabel(90), '1h 30m');
  assert.equal(durationLabel(45), '45m');
  const t = totals([b('a', 540, 660), b('b', 700, 730, 'MEETING'), b('c', 800, 830)]);
  assert.equal(t.SALES, 150);
  assert.equal(t.MEETING, 30);
  assert.equal(t.CLIENT_WORK, 0);
});

test('day keys', () => {
  assert.equal(shiftDay('2026-12-31', 1), '2027-01-01');
  assert.equal(shiftDay('2027-03-01', -1), '2027-02-28');
  assert.equal(isDayKey('2026-12-19'), true);
  assert.equal(isDayKey('19-12-2026'), false);
});
