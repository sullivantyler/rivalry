import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const data=JSON.parse(await readFile('data/kdst-research/pbp-team-games.json','utf8'));
const report=JSON.parse(await readFile('reports/kdst-pbp-walkforward.json','utf8'));

test('PBP feature artifact joins schedules without treating historical context as pregame evidence',()=>{
 assert.equal(data.coverage.teamGames,5666);
 assert.equal(data.coverage.scheduleCoverage,data.coverage.teamGames);
 assert.equal(data.coverage.weather,'Observed historical conditions only; not archived forecasts and excluded');
 assert.equal(data.coverage.markets,'Historical schedule lines have no reliable quote timestamp/cutoff; excluded from predictive comparisons');
 const row=data.games.find(g=>g.schedule?.marketObserved?.total!=null);
 assert.ok(row);
 assert.equal(row.schedule.marketTimestamp,null);
 assert.match(row.schedule.marketEligibility,/excluded/);
 assert.match(row.schedule.weatherEligibility,/excluded/);
});

test('walk-forward report compares each learned fold against same-case baselines',()=>{
 assert.equal(report.version,'pbp-learned-ridge-v1');
 assert.deepEqual(report.cohorts.map(c=>c.season),[2023,2024,2025,2026]);
 for(const cohort of report.cohorts)for(const key of ['def_sacks','def_interceptions']){
  const metric=cohort.byMetric[key];
  assert.ok(metric.trainingN>0);
  assert.equal(metric.learnedPbp.n,metric.v1FantasyStatComponent.n);
  assert.equal(metric.learnedPbp.n,metric.expandingMean.n);
  for(const method of ['learnedPbp','v1FantasyStatComponent','expandingMean']){
   assert.ok(Number.isFinite(metric[method].mae));
   assert.ok(Number.isFinite(metric[method].rmse));
   assert.ok(Number.isFinite(metric[method].bias));
  }
 }
 assert.match(report.limitations[0],/not untouched holdout/);
});
