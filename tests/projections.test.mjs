import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseCSV,
  importProjections,
  projectionPlan,
} from "../dist/projections.js";
test("CSV handles quotes, commas and BOM", () =>
  assert.deepEqual(parseCSV('\ufeffid,name\r\n1,"A, B"\r\n'), [
    ["id", "name"],
    ["1", "A, B"],
  ]));
const players = {
  a: { position: "QB" },
  b: { position: "QB" },
  c: { position: "QB" },
};
const map = { id: "id", points: "points", week: "week" };
test("CSV season metadata cannot be relabeled as a different season", () => {
  assert.throws(() =>
    importProjections(
      "id,points,week,season\na,12,10,2024",
      map,
      players,
      10,
      "2026",
    ),
  );
  assert.equal(
    importProjections(
      "id,points,week,season\na,12,10,2026",
      map,
      players,
      10,
      "2026",
    ).a,
    12,
  );
});
test("projection import validates all rows atomically", () => {
  const r = importProjections(
    "id,points,week\na,12,10\nb,14,10",
    map,
    players,
    10,
  );
  assert.equal(r.a, 12);
  for (const csv of [
    "id,points,week\na,12,10\na,13,10",
    "id,points,week\na,,10",
    "id,points,week\nz,12,10",
    "id,points,week\na,12,9",
  ])
    assert.throws(() => importProjections(csv, map, players, 10));
});
test("projection plan compares legal before and after and blocks missing coverage", () => {
  const data = {
    players,
    league: { roster_positions: ["QB"] },
    rosters: [
      { roster_id: 1, players: ["a"] },
      { roster_id: 2, players: ["b"] },
    ],
  };
  const r = projectionPlan(data, 1, { a: 12, b: 15, c: 18 });
  assert.equal(r.lineup.score, 12);
  assert.equal(r.moves[0].add, "c");
  assert.equal(r.moves[0].gain, 6);
  assert.equal(projectionPlan(data, 1, { c: 18 }).lineup, null);
});
test("IR and taxi players cannot occupy an active projected lineup", () => {
  const data = {
    players,
    league: { roster_positions: ["QB"] },
    rosters: [
      { roster_id: 1, players: ["a", "b", "c"], reserve: ["b"], taxi: ["c"] },
    ],
  };
  const r = projectionPlan(data, 1, { a: 10, b: 30, c: 40 });
  assert.equal(r.lineup.score, 10);
});
