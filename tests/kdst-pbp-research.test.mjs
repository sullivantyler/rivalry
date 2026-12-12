import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const data=JSON.parse(await readFile('data/kdst-research/pbp-team-games.json','utf8'));
const report=JSON.parse(await readFile('reports/kdst-pbp-walkforward.json','utf8'));
const drive=JSON.parse(await readFile('reports/kdst-drive-walkforward.json','utf8'));
const kicker=JSON.parse(await readFile('reports/kdst-kicker-walkforward.json','utf8'));
const marketWeather=JSON.parse(await readFile('reports/kdst-market-weather-walkforward.json','utf8'));
const kickerWeather=JSON.parse(await readFile('reports/kdst-kicker-weather-walkforward.json','utf8'));
const fourthDown=JSON.parse(await readFile('reports/kdst-fourth-down-walkforward.json','utf8'));
const opportunity=JSON.parse(await readFile('reports/kdst-opportunity-components-walkforward.json','utf8'));

test('PBP feature artifact joins schedules without treating historical context as pregame evidence',()=>{
 assert.equal(data.coverage.teamGames,5666);
 assert.equal(data.coverage.scheduleCoverage,data.coverage.teamGames);
 assert.equal(data.coverage.driveOutcomes,62856);
 assert.equal(data.coverage.fourthDownDecisions,data.fourthDownDecisions.length);
 assert.ok(data.coverage.playerAttributedFgAttempts>10000);
 assert.ok(data.coverage.playerAttributedPatAttempts>10000);
 assert.equal(data.coverage.weather,'Observed in-game weather only; retrospective experiments are labelled separately from archived forecasts');
 assert.equal(data.coverage.markets,'nflverse schedule spread/total are closing lines; benchmarked as close-only, with no opening or earlier-week line history');
 const row=data.games.find(g=>g.schedule?.marketObserved?.total!=null);
 assert.ok(row);
 assert.equal(row.schedule.marketObserved.capturedAt,null);
 assert.match(row.schedule.marketEligibility,/closing-line research only/);
 assert.match(row.schedule.weatherEligibility,/not an archived pregame forecast/);
 assert.ok(row.fieldPositionReach.opponent40>=row.fieldPositionReach.opponent30);
 assert.ok(row.fieldPositionReach.opponent30>=row.fieldPositionReach.opponent20);
});

test('fourth-down challenger uses prior-week policy and kicker-range factors on identical holdouts',()=>{
 assert.equal(data.fourthDownDecisions.length,40473);
 assert.deepEqual(fourthDown.folds.map(f=>f.season),[2023,2024,2025,2026]);
 const pooled=key=>{const n=fourthDown.folds.reduce((s,f)=>s+f.metrics[key].n,0);return {
   n,logLoss:fourthDown.folds.reduce((s,f)=>s+f.metrics[key].n*f.metrics[key].logLoss,0)/n,
   brier:fourthDown.folds.reduce((s,f)=>s+f.metrics[key].n*f.metrics[key].brier,0)/n};};
 for(const fold of fourthDown.folds){
  assert.ok(fold.trainingDecisions>0&&fold.trainingMaxSeason<fold.season);
  assert.equal(fold.metrics.core.n,fold.metrics.policy.n);
  assert.equal(fold.metrics.core.n,fold.metrics.range.n);
  assert.match(fourthDown.methodology.evaluation,/no same-week data/);
 }
 assert.equal(pooled('core').n,14458);
 assert.ok(pooled('range').logLoss<pooled('core').logLoss);
 assert.ok(pooled('range').brier<pooled('core').brier);
 assert.match(fourthDown.target,/not a fourth-down strategy optimizer/);
});

test('D/ST walk-forward report compares same-case learned folds against baselines',()=>{
 assert.equal(report.version,'pbp-learned-ridge-v1');
 assert.deepEqual(report.cohorts.map(c=>c.season),[2023,2024,2025,2026]);
 for(const cohort of report.cohorts)for(const key of ['def_sacks','def_interceptions']){
  const metric=cohort.byMetric[key];
  assert.ok(metric.trainingN>0);
  assert.equal(metric.learnedPbp.n,metric.v1FantasyStatComponent.n);
  assert.equal(metric.learnedPbp.n,metric.opponentAdjusted.n);
  assert.equal(metric.learnedPbp.n,metric.expandingMean.n);
  for(const method of ['learnedPbp','v1FantasyStatComponent','expandingMean']){
   assert.ok(Number.isFinite(metric[method].mae));
   assert.ok(Number.isFinite(metric[method].rmse));
   assert.ok(Number.isFinite(metric[method].bias));
  }
  assert.ok(Number.isFinite(metric.opponentAdjusted.mae));
 }
 assert.match(report.limitations[0],/not untouched holdout/);
 const sackN=report.cohorts.reduce((s,c)=>s+c.byMetric.def_sacks.opponentAdjusted.n,0);
 const sackMae=key=>report.cohorts.reduce((s,c)=>s+c.byMetric.def_sacks[key].n*c.byMetric.def_sacks[key].mae,0)/sackN;
 assert.ok(sackMae('opponentAdjusted')<sackMae('learnedPbp'));
});

test('closing-line market and hindsight-weather reports compare matched chronological cases',()=>{
 assert.equal(marketWeather.coverage.closingLineGames,5666);
 assert.equal(marketWeather.coverage.archivedForecastGames,0);
 for(const c of marketWeather.marketCohorts){assert.equal(c.metrics.closingLine.n,c.metrics.v1.n);assert.equal(c.metrics.marketRidge.n,c.metrics.v1.n);}
 for(const c of marketWeather.weatherCohorts){assert.equal(c.metrics.marketHistorySameWeatherCases.n,c.metrics.observedWeatherSameCases.n);assert.ok(c.weatherCases>0);}
 assert.equal(marketWeather.coverage.gustFieldGames,2);
 assert.equal(kickerWeather.coverage.gustObservations,4);
 for(const c of kickerWeather.cohorts)assert.equal(c.distanceOnly.n,c.observedWeatherDistanceInteraction.n);
 const pooled=(rows,key,metric)=>{const n=rows.reduce((s,c)=>s+c[metric][key].n,0);return rows.reduce((s,c)=>s+c[metric][key].n*c[metric][key].mae,0)/n;};
 assert.ok(pooled(marketWeather.marketCohorts,'closingLine','metrics')<pooled(marketWeather.marketCohorts,'v1','metrics'));
 const weatherN=marketWeather.weatherCohorts.reduce((s,c)=>s+c.weatherCases,0);
 assert.equal(weatherN,1812);
});

test('weather additions are not described as a meaningful kicker accuracy gain',()=>{
 const n=kickerWeather.cohorts.reduce((s,c)=>s+c.distanceOnly.n,0);
 const brier=key=>kickerWeather.cohorts.reduce((s,c)=>s+c[key].n*c[key].brier,0)/n;
 assert.ok(brier('observedWeatherDistanceInteraction')>brier('distanceOnly'));
});

test('drive and kicker challengers report chronological samples and honest coverage',()=>{
 assert.deepEqual(drive.cohorts.map(c=>c.season),[2023,2024,2025,2026]);
 for(const c of drive.cohorts)assert.equal(c.pbpDrive.n,c.v1TeamOpportunity.n);
 assert.ok(kicker.coverage.eligibleAttempts>10000);
 assert.ok(kicker.coverage.uniqueVerifiedKickers>50);
 assert.equal(kicker.cohorts[0].overall.distanceOnly.n,kicker.cohorts[0].overall.empiricalBayes.n);
 assert.match(kicker.limitations[0],/does not predict/);
});

test('kicker opportunity components are separate, chronological targets with eligibility-aware samples',()=>{
 assert.equal(opportunity.version,'kdst-opportunity-components-v1');
 assert.deepEqual(opportunity.targets,['scoringRangeEntry','scoringRangeStall','touchdownDrive','fieldGoalAttempt','conditionalAttemptDistance']);
 assert.match(opportunity.evaluation,/prior weeks only/);
 assert.match(opportunity.limitations[0],/not a joint drive simulator/);
 for(const row of data.games){
  const reach=row.fieldPositionReach?.opponent40;
  assert.equal(row.scoringRangeOutcomes?.entry40,reach);
  const scoring=row.scoringRangeOutcomes;
  if(scoring)assert.ok(scoring.touchdown+scoring.fieldGoal+scoring.stalled<=scoring.entry40);
 }
 for(const target of opportunity.targets){
  const folds=opportunity.results[target].folds;
  assert.deepEqual(folds.map(f=>f.season),[2023,2024,2025,2026]);
  for(const fold of folds){
   const methods=fold.metrics;
   if(target==='conditionalAttemptDistance'){
    assert.ok(methods.ridge.n>0&&methods.expandingMean.n===methods.ridge.n);
    assert.equal(methods.poisson.n,0);
   }else{
    assert.ok(methods.ridge.n>0);
    assert.equal(methods.ridge.n,methods.poisson.n);
    assert.equal(methods.ridge.n,methods.expandingMean.n);
   }
   for(const key of ['ridge','expandingMean']){
    assert.ok(Number.isFinite(methods[key].mae));
    assert.ok(Number.isFinite(methods[key].rmse));
   }
  }
 }
});
