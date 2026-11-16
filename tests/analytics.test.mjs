import test from "node:test";
import assert from "node:assert/strict";
import {
  analyze,
  optimal,
  simulate,
  swapSchedule,
  duel,
} from "../dist/analytics.js";
const rosters = [1, 2, 3, 4].map((roster_id) => ({ roster_id }));
const weeks = [
  [
    { roster_id: 1, matchup_id: 1, points: 100 },
    { roster_id: 2, matchup_id: 1, points: 100 },
    { roster_id: 3, matchup_id: 2, points: 80 },
    { roster_id: 4, matchup_id: 2, points: 120 },
  ],
];
test("ties conserve expected wins and count half a win", () => {
  const t = analyze(rosters, [], weeks);
  assert.equal(
    t.reduce((s, t) => s + t.expected, 0),
    2,
  );
  assert.equal(t[0].ties, 1);
  assert.equal(t[0].expected, 0.5);
  assert.equal(t[0].luck, 0);
});
test("commissioner overrides take precedence including zero", () => {
  const w = structuredClone(weeks);
  w[0][0].custom_points = 0;
  assert.equal(analyze(rosters, [], w)[0].pf, 0);
});
test("optimizer uses each player once and respects FLEX eligibility", () => {
  const p = {
    a: { fantasy_positions: ["RB"] },
    b: { fantasy_positions: ["RB"] },
    c: { fantasy_positions: ["WR"] },
    d: { fantasy_positions: ["QB"] },
  };
  const x = optimal(
    ["RB", "FLEX", "QB"],
    ["a", "b", "c", "d"],
    { a: 10, b: 20, c: 30, d: 40 },
    p,
  );
  assert.equal(x.score, 90);
  assert.equal(new Set(x.lineup.map((x) => x.id)).size, 3);
});
test("unknown eligibility prevents a misleading optimal score", () =>
  assert.equal(optimal(["RB"], ["a"], { a: 10 }, {}), null));
test("schedule swap never plays a team against itself", () => {
  const x = swapSchedule(1, 2, weeks);
  assert.equal(x[0].opponent, 2);
  assert.equal(x[0].result, 0.5);
});
test("seeded simulation is reproducible and playoff places conserved", () => {
  const t = analyze(rosters, [], weeks);
  const future = [weeks[0].map((x) => ({ ...x, points: 0 }))];
  const a = simulate(t, future, 2, {}, 123, 200);
  assert.deepEqual(a, simulate(t, future, 2, {}, 123, 200));
  assert.equal(
    a.reduce((s, x) => s + x.qualify, 0),
    400,
  );
});
test("empirical matchup comparison counts ties separately", () => {
  const d = duel([80, 100], [100, 120]);
  assert.equal(d.win, 0);
  assert.equal(d.tie, 0.25);
  assert.equal(d.loss, 0.75);
  assert.equal(d.samples, 4);
});
test("insufficient matchup history produces no forecast", () =>
  assert.equal(duel([], []), null));
test("qualification by final record reconciles with total paths", () => {
  const t = analyze(rosters, [], weeks);
  const a = simulate(t, [], 2, {}, 42, 100);
  for (const r of a)
    assert.equal(
      Object.values(r.records).reduce((s, x) => s + x.total, 0),
      100,
    );
});
