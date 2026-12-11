import test from "node:test";
import assert from "node:assert/strict";
import { normalizeWeekly, buildGameRows, scoringField } from "../dist/player-weeks.js";

const payload = { 1: { week: 1, opponent: "SF", stats: { gp: 1, pts_ppr: 20 } }, 2: { week: 2, stats: { gp: 0 } }, 3: null, 4: { week: 4, stats: { gp: 1, pts_ppr: 19.4 } } };
test("weekly payload keeps played games and flags missed ones", () => {
  const m = normalizeWeekly(payload, scoringField({ rec: 1 }));
  assert.equal(m.get(1).played, true);
  assert.equal(m.get(2).played, false);
  assert.equal(m.get(4).points, 19.4);
  assert.equal(m.has(3), false);
});
test("every week appears: missed, bye and games outside the league roster", () => {
  const sleeper = normalizeWeekly(payload, "pts_ppr");
  const league = new Map([[1, { points: 18.5, started: true, owner: "A" }], [2, { points: 0, started: false, owner: "A" }]]);
  const rows = buildGameRows({ lastWeek: 5, leagueByWeek: league, sleeper, isBye: (w) => w === 5 });
  assert.deepEqual(rows.map((r) => r.status), ["played", "dnp", "dnp", "played", "bye"]);
  assert.equal(rows[0].points, 18.5, "league-scored points win when the league has them");
  assert.equal(rows[3].points, 19.4, "weeks off any roster still show Sleeper points");
  assert.equal(rows[1].points, null, "missed week is not a zero");
});
test("without Sleeper data, unstarted zeros are treated as missed and gaps are unknown", () => {
  const league = new Map([[1, { points: 12, started: true }], [2, { points: 0, started: false }]]);
  const rows = buildGameRows({ lastWeek: 3, leagueByWeek: league, sleeper: null });
  assert.deepEqual(rows.map((r) => r.status), ["played", "dnp", "unknown"]);
});

import { teamSeason } from "../dist/rv-game.js";
test("team season record, ATS and totals from played games", () => {
  const games = [
    { week: 1, home: "CHI", away: "DET", homeScore: 20, awayScore: 17, spread: 1.5, total: 40 },
    { week: 2, home: "DET", away: "CHI", homeScore: 30, awayScore: 10, spread: 3, total: 45 },
    { week: 3, home: "CHI", away: "GB", homeScore: null, awayScore: null },
  ];
  const s = teamSeason("CHI", games, 3);
  assert.equal(s.n, 2);
  assert.deepEqual([s.wins, s.losses], [1, 1]);
  assert.deepEqual(s.ats, [1, 1]);
  assert.deepEqual(s.ou, [0, 2]);
  assert.equal(s.pf, 15);
});
