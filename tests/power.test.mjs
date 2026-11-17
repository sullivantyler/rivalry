import test from "node:test";
import assert from "node:assert/strict";
import { powerEvidence } from "../dist/power.js";
const teams = [
  {
    id: 1,
    games: [
      { week: 1, expected: 1, points: 150, result: 1 },
      { week: 2, expected: 1, points: 140, result: 1 },
    ],
  },
  {
    id: 2,
    games: [
      { week: 1, expected: 0, points: 100, result: 0 },
      { week: 2, expected: 0, points: 90, result: 0 },
    ],
  },
];
test("consistently dominant team retains rank one in every bootstrap", () => {
  const r = powerEvidence(teams, 200);
  assert.equal(r[0].rank, 1);
  assert.equal(r[0].rankLow, 1);
  assert.equal(r[0].rankHigh, 1);
  assert.equal(r[0].top, 1);
});
test("power evidence is seeded and independent of wins as input", () => {
  const a = powerEvidence(teams, 200);
  assert.deepEqual(
    a,
    powerEvidence(
      teams.map((t) => ({ ...t, wins: 999 })),
      200,
    ),
  );
});
test("zero completed weeks never creates evidence", () =>
  assert.deepEqual(powerEvidence([{ id: 1, games: [] }]), []));
test('unchanged tied teams cannot gain rank from ID-based ordering',()=>{const tied=[1,2].map(id=>({id,games:[{week:1,expected:.5,points:100,result:.5},{week:2,expected:.5,points:100,result:.5}]}));for(const r of powerEvidence(tied,100)){assert.equal(r.rank,1);assert.equal(r.previous,1);assert.equal(r.movement,0)}});
