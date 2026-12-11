import test from 'node:test';
import assert from 'node:assert/strict';
import { leaguePoints, buildActualGames } from '../dist/actual-ppg.js';

const scoring = { rec: 1, rec_yd: 0.1, rush_yd: 0.1, rush_td: 6 };

test('league scoring is applied to raw stat lines', () => {
  assert.equal(leaguePoints({ rec: 5, rec_yd: 60, rush_td: 1 }, scoring), 17);
  assert.equal(leaguePoints({ gp: 1 }, scoring), null);
});

test('actual games include benched and unrostered weeks and zero-point games, but not games missed', () => {
  const payloads = new Map([
    [1, { a: { gp: 1, rec: 4, rec_yd: 40 }, b: { gp: 1, rec: 0 } }],
    [2, { a: { gp: 0 }, b: { gp: 1, rec: 2, rec_yd: 20 } }],
    [3, { a: { gp: 1, rec: 3, rec_yd: 30 } }],
  ]);
  const leagueByPlayer = new Map([['a', new Map([[1, 9.5]])]]);
  const out = buildActualGames(payloads, { scoring, wanted: new Set(['a', 'b', 'c']), leagueByPlayer });
  assert.deepEqual(out.get('a'), [{ week: 1, points: 9.5 }, { week: 3, points: 6 }]);
  assert.deepEqual(out.get('b'), [{ week: 1, points: 0 }, { week: 2, points: 4 }]);
  assert.deepEqual(out.get('c'), []);
});
