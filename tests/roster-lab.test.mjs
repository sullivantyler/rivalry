import test from "node:test";
import assert from "node:assert/strict";
import { rosterExchange } from "../dist/roster-lab.js";
test("bench consolidation is valued by legal lineup rather than sum of assets", () => {
  const d = {
    league: { roster_positions: ["RB"] },
    players: {
      a: { position: "RB" },
      b: { position: "RB" },
      c: { position: "RB" },
    },
    weeks: [[{ players_points: { a: 10, b: 9, c: 15 } }]],
  };
  const r = rosterExchange(
    d,
    { roster_id: 1, players: ["a", "b"] },
    { roster_id: 2, players: ["c"] },
    ["a", "b"],
    ["c"],
    1,
  );
  assert.equal(r.a.before.score, 10);
  assert.equal(r.a.after.score, 15);
  assert.equal(r.b.after.score, 10);
});
test("missing observations stay unavailable instead of becoming zero-valued assets", () => {
  const d = {
    league: { roster_positions: ["RB"] },
    players: { a: { position: "RB" }, b: { position: "RB" } },
    weeks: [],
  };
  assert.equal(
    rosterExchange(
      d,
      { roster_id: 1, players: ["a"] },
      { roster_id: 2, players: ["b"] },
      [],
      [],
      0,
    ).a.before,
    null,
  );
});
