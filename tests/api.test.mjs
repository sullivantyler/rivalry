import test from "node:test";
import assert from "node:assert/strict";
import { validateWeek } from "../dist/api.js";
test("missing completed roster rejects an incomplete statistical sample", () =>
  assert.throws(
    () => validateWeek([{ roster_id: 1, points: 10 }], 2, 2, true),
    /Incomplete/,
  ));
test("null completed scores are not fabricated as zero", () =>
  assert.throws(
    () => validateWeek([{ roster_id: 1, points: null }], 1, 2, true),
    /score/,
  ));
test("future unavailable schedule remains empty", () =>
  assert.deepEqual(validateWeek(null, 12, 12, false), []));
test("zero commissioner override is a valid observed score", () =>
  assert.equal(
    validateWeek(
      [{ roster_id: 1, points: null, custom_points: 0 }],
      1,
      1,
      true,
    )[0].custom_points,
    0,
  ));
