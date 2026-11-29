import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { analyze, optimal } from "../dist/analytics.js";
const d = JSON.parse(
  readFileSync(new URL("../dist/data/initial.json", import.meta.url)),
);
const completedLineups = d.rosters.length * d.league.settings.last_scored_leg;
const t = analyze(
  d.rosters,
  d.users,
  d.weeks.slice(0, d.league.settings.last_scored_leg),
);
test("every real manager record and points reconciles to Sleeper", () => {
  for (const r of t) {
    const s = r.settings;
    assert.equal(r.wins, s.wins, r.name);
    assert.equal(r.losses, s.losses, r.name);
    assert.equal(r.ties, s.ties, r.name);
    assert.ok(Math.abs(r.pf - (s.fpts + s.fpts_decimal / 100)) < 0.001, r.name);
    assert.ok(
      Math.abs(r.pa - (s.fpts_against + s.fpts_against_decimal / 100)) < 0.001,
      r.name,
    );
  }
});
test("all completed real lineups are legal and optimal score is no lower than starters", () => {
  let count = 0;
  for (const r of t)
    for (const g of r.games) {
      const best = optimal(
        d.league.roster_positions,
        g.raw.players,
        g.raw.players_points,
        d.players,
      );
      assert.ok(best, r.name);
      const actual = g.raw.starters.reduce(
        (s, id) => s + (g.raw.players_points[id] || 0),
        0,
      );
      assert.ok(best.score >= actual - 0.001);
      assert.equal(
        new Set(best.lineup.map((x) => x.id)).size,
        best.lineup.length,
      );
      count++;
    }
  assert.equal(count, completedLineups);
});
test("expected win totals conserve completed head-to-head results", () =>
  assert.ok(Math.abs(t.reduce((s, t) => s + t.expected, 0) - completedLineups / 2) < 1e-8));
