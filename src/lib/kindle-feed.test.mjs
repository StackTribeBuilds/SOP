// Run: node --test --experimental-strip-types src/lib/kindle-feed.test.mjs   (Node ≥ 22.6)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { authorized, istDayKey, istStartOfToday, selectGrowthToday } from './kindle-feed.ts';

const at = (iso, id) => ({ id, channel: 'LinkedIn · Nimesh', title: id, status: 'APPROVED', target: null, context: null, body: 'b', scheduledFor: new Date(iso) });
const now = new Date('2026-12-14T06:00:00Z'); // 11:30 IST on 14 Dec

test('istDayKey uses the India date', () => {
  assert.equal(istDayKey(new Date('2026-12-14T19:00:00Z')), '2026-12-15');
  assert.equal(istStartOfToday(now).toISOString(), '2026-12-13T18:30:00.000Z');
});

test("today's posts by India date, ordered by time then title", () => {
  const r = selectGrowthToday([at('2026-12-14T09:00:00Z', 'z'), at('2026-12-13T20:00:00Z', 'a'), at('2026-12-14T19:00:00Z', 'b'), at('2026-12-14T09:00:00Z', 'm')], now);
  assert.deepEqual(r.today.map(p => p.id), ['a', 'm', 'z']);
  assert.equal(r.next, null);
  assert.equal(r.today[0].scheduledFor, '2026-12-13T20:00:00.000Z');
});

test('next scheduled post when nothing is due today', () => {
  const r = selectGrowthToday([at('2026-12-20T04:00:00Z', 'later'), at('2026-12-16T04:00:00Z', 'c')], now);
  assert.deepEqual(r.today, []);
  assert.deepEqual(r.next, { title: 'c', channel: 'LinkedIn · Nimesh', date: '2026-12-16' });
});

test('authorized needs the exact bearer key', () => {
  assert.equal(authorized('Bearer k', 'k'), true);
  assert.equal(authorized('Bearer x', 'k'), false);
  assert.equal(authorized('k', 'k'), false);
  assert.equal(authorized(null, 'k'), false);
  assert.equal(authorized('Bearer k', undefined), false);
});
