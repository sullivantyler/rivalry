import { test } from "node:test";
import assert from "node:assert/strict";
import { forecast, backtest } from "../dist/forecast.js";
const weeks = Array.from({ length: 7 }, (_, i) => [
  { roster_id: 1, matchup_id: 1, points: 100 + i },
  { roster_id: 2, matchup_id: 1, points: 90 + i },
]);
test("forecast uses only preceding weeks and requires four observations", () => {
  assert.equal(forecast(weeks.slice(0, 3), 1, 2), null);
  const f = forecast(weeks.slice(0, 4), 1, 2);
  assert.equal(f.p, 1);
  assert.equal(f.a, 101.5);
});
test("symmetry and ties", () => {
  const tied = weeks.map((w) => w.map((r) => ({ ...r, points: 100 })));
  assert.equal(forecast(tied, 1, 2).p, 0.5);
  for (const model of ["empirical", "pooled"])
    assert.ok(
      Math.abs(
        forecast(weeks, 1, 2, model).p + forecast(weeks, 2, 1, model).p - 1,
      ) < 1e-12,
    );
});
test("rolling origin never leaks held-out or future scores", () => {
  const a = backtest(weeks);
  assert.equal(a.rows.length, 3);
  assert.equal(a.brier, 0);
  assert.equal(a.baseline, 0.25);
  const mutated = structuredClone(weeks);
  mutated[6][0].points = 0;
  const b = backtest(mutated);
  assert.deepEqual(a.rows.slice(0, 2), b.rows.slice(0, 2));
  assert.equal(a.rows[2].p, b.rows[2].p);
});
test("missing and nonfinite scores are never zero observations", () => {
  const bad = weeks.slice(0, 4).map((w) => w.map((r) => ({ ...r })));
  delete bad[0][0].points;
  assert.equal(forecast(bad, 1, 2), null);
});
