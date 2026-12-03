import test from 'node:test';
import assert from 'node:assert/strict';
import { boomReport, draftReport, rosterReport } from '../dist/league-intelligence.js';
import { conditionScores, learnScores } from '../dist/adaptive.js';
import { marketGame } from '../dist/markets.js';

const data = {
  league: { roster_positions: ['RB', 'BN'] },
  players: { a: { position: 'RB' }, b: { position: 'RB' }, c: { position: 'RB' } },
  rosters: [{ roster_id: 1, players: ['a', 'b'] }, { roster_id: 2, players: ['c'] }],
  weeks: [[{ roster_id: 1, starters: ['a', 'b'], players_points: {a: 30, b: 31, c: 40}, points: 61 }], [{ roster_id: 1, starters: ['a'], players_points: {a: 10}, points: 10 }]],
};
test('boom performances and distinct weeks have different denominators', () => {
  const [row] = boomReport(data, 2);
  assert.equal(row.events.length, 2);
  assert.equal(row.boomWeeks, 1);
  assert.equal(row.longestDrought, 1);
  assert.equal(boomReport(data, 2, 30, true)[0].events[0].id, 'c');
});
test('current roster production respects legal starter slots', () => {
  const covered = {...data, rosters:[{roster_id:1,players:['a']}], weeks:[...data.weeks,[{roster_id:1,starters:['a'],players_points:{a:12}}]]};
  assert.equal(rosterReport(covered, 3)[0].lineup.lineup.length, 1);
});
test('draft hindsight identifies roster attribution and signed opportunity cost', () => {
  const picks = [{ player_id: 'a', pick_no: 1, roster_id: 1 }, { player_id: 'b', pick_no: 2, roster_id: 2 }];
  const [first] = draftReport(data, picks, 2);
  assert.equal(first.startsForDrafter, 2);
  assert.ok(first.opportunity >= 0);
});
test('winner-only scores come from eligible observed pairs and exact scores win', () => {
  assert.deepEqual(conditionScores([11, 22], [30, 18], true, .99), [22, 18]);
  assert.deepEqual(conditionScores([11], [30], true, .5), null);
});
test('adaptive forecast uses no future outcomes and retains uncertainty', () => {
  const sample = [100, 110, 90, 130, 150, 140, 120, 125];
  const fit = learnScores(sample, sample);
  assert.equal(fit.draws.length, sample.length);
  assert.ok(new Set(fit.draws).size > 1);
  assert.ok(fit.validation >= 0);
});
test('market spread sign follows nflverse home-favorite convention', () => {
  const game = marketGame({ total_line: '45', spread_line: '3', home_moneyline: '-150', away_moneyline: '130' });
  assert.equal(game.homeTotal, 24);
  assert.equal(game.awayTotal, 21);
  assert.ok(Math.abs(game.homeWin + game.awayWin - 1) < 1e-9);
  assert.equal(marketGame({total_line: '', spread_line: ''}).homeTotal, null);
});
