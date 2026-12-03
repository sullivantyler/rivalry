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
  assert.ok(f.p > 0.5 && f.p < 0.75);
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
  assert.ok(a.brier > 0 && a.brier < a.baseline);
  assert.equal(a.baseline, 0.25);
  const mutated = structuredClone(weeks);
  mutated[6][0].points = 0;
  const b = backtest(mutated);
  assert.deepEqual(a.rows.slice(0, 2), b.rows.slice(0, 2));
  assert.equal(a.rows[2].p, b.rows[2].p);
});
test('adaptive forecast responds to a recent scoring shift without extreme certainty',()=>{
  const flat=Array.from({length:7},(_,i)=>[
    {roster_id:1,matchup_id:1,points:i<4?90:140},
    {roster_id:2,matchup_id:1,points:110},
  ]);
  const early=forecast(flat.slice(0,4),1,2,'adaptive');
  const late=forecast(flat,1,2,'adaptive');
  assert.ok(late.a>early.a);
  assert.ok(late.p>early.p);
  assert.ok(late.p<0.9);
});
test('all models preserve symmetry and avoid small-sample 0 or 100 percent',()=>{
  for(const model of ['adaptive','empirical','pooled']){
    const a=forecast(weeks.slice(0,4),1,2,model);
    const b=forecast(weeks.slice(0,4),2,1,model);
    assert.ok(a.p>0 && a.p<1);
    assert.ok(Math.abs(a.p+b.p-1)<1e-12);
  }
});
test('Brier and calibration use held-out outcomes and prior-only record baseline',()=>{
  const report=backtest(weeks,'adaptive');
  assert.equal(report.n,3);
  assert.ok(Math.abs(report.brier-report.rows.reduce((sum,row)=>sum+(row.p-row.result)**2,0)/3)<1e-12);
  assert.ok(Math.abs(report.recordBaseline-report.rows.reduce((sum,row)=>sum+(row.recordP-row.result)**2,0)/3)<1e-12);
  assert.equal(report.bins.reduce((sum,bin)=>sum+bin.n,0),report.n);
  const altered=structuredClone(weeks);
  altered[6][0].points=0;
  assert.equal(backtest(altered,'adaptive').rows[2].recordP,report.rows[2].recordP);
});
test('different leagues produce forecasts only from their own scoring histories',()=>{
  const leagueB=weeks.map(week=>week.map(row=>({...row,points:row.roster_id===1?75:125})));
  const a=forecast(weeks,1,2,'adaptive');
  const b=forecast(leagueB,1,2,'adaptive');
  assert.ok(a.p>0.5 && b.p<0.5);
  assert.equal(backtest(leagueB,'adaptive').n,3);
});
test("missing and nonfinite scores are never zero observations", () => {
  const bad = weeks.slice(0, 4).map((w) => w.map((r) => ({ ...r })));
  delete bad[0][0].points;
  assert.equal(forecast(bad, 1, 2), null);
});
