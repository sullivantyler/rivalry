import test from "node:test";
import assert from "node:assert/strict";
import { playBracket, seedStandings } from "../dist/championship.js";
import { simulate } from "../dist/analytics.js";
const rows = Array.from({ length: 8 }, (_, i) => ({
  id: i + 1,
  w: 10 - i,
  p: 1000 - i,
  pa: 1000,
  lottery: i,
}));
test("six-team bracket gives top two seeds byes and one champion", () => {
  const b = playBracket(rows.slice(0, 6), (id) => 100 - id, {
    reseed: false,
    finalWeeks: 1,
  });
  assert.equal(b.champion, 1);
  assert.equal(b.finalists.length, 2);
  assert.equal(b.rounds[0].length, 2);
  assert.ok(b.rounds[0].every((g) => g.a > 2 && g.b > 2));
  assert.equal(b.rounds[1][0].a, 1);
});
test("playoff ties advance the higher seed", () =>
  assert.equal(playBracket(rows.slice(0, 4), () => 100, {}).champion, 1));
test("eight-team bracket has seven games with no duplicate entrants per round", () => {
  const b = playBracket(rows, () => 100, {});
  assert.equal(b.rounds.flat().length, 7);
  for (const round of b.rounds) {
    const ids = round.flatMap((g) => [g.a, g.b]);
    assert.equal(new Set(ids).size, ids.length);
  }
});
test("two-week final sums two draws per finalist", () => {
  let calls = 0;
  playBracket(
    rows.slice(0, 4),
    () => {
      calls++;
      return 100;
    },
    { finalWeeks: 2 },
  );
  assert.equal(calls, 8);
});
test("points against breaks equal-record equal-points standings ties", () => {
  const a = { id: 1, w: 5, p: 100, pa: 200, lottery: 0.1 },
    b = { id: 2, w: 5, p: 100, pa: 300, lottery: 0.9 };
  assert.equal(seedStandings([a, b])[0].id, 2);
});
test("unsupported bracket size is rejected", () =>
  assert.throws(
    () => playBracket(rows.slice(0, 5), () => 100, {}),
    /4, 6 or 8/,
  ));
test("complete simulations conserve one title and two finalists per path", () => {
  const t = rows
    .slice(0, 6)
    .map((r, i) => ({
      ...r,
      wins: 6 - i,
      ties: 0,
      pf: 900,
      pa: 800,
      games: [{ points: 100 + i }, { points: 110 + i }, { points: 130 + i }],
    }));
  const s = simulate(t, [], 6, {}, 42, 500, { reseed: true, finalWeeks: 2 });
  assert.equal(
    s.reduce((sum, r) => sum + r.champion, 0),
    500,
  );
  assert.equal(
    s.reduce((sum, r) => sum + r.finals, 0),
    1000,
  );
  assert.equal(
    s.reduce((sum, r) => sum + r.semifinals, 0),
    2000,
  );
  for (const r of s) {
    assert.ok(r.champion <= r.finals);
    assert.ok(r.finals <= r.semifinals);
    assert.ok(r.semifinals <= r.qualify);
  }
});
