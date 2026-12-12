import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const data=JSON.parse(await readFile('data/kdst-research/pbp-team-games.json','utf8'));
const report=JSON.parse(await readFile('reports/kdst-pbp-walkforward.json','utf8'));
const drive=JSON.parse(await readFile('reports/kdst-drive-walkforward.json','utf8'));
const kicker=JSON.parse(await readFile('reports/kdst-kicker-walkforward.json','utf8'));
const marketWeather=JSON.parse(await readFile('reports/kdst-market-weather-walkforward.json','utf8'));
const kickerWeather=JSON.parse(await readFile('reports/kdst-kicker-weather-walkforward.json','utf8'));

test('PBP feature artifact joins schedules without treating historical context as pregame evidence',()=>{
 assert.equal(data.coverage.teamGames,5666);
 assert.equal(data.coverage.scheduleCoverage,data.coverage.teamGames);
 assert.equal(data.coverage.driveOutcomes,62856);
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

test('D/ST walk-forward report compares same-case learned folds against baselines',()=>{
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
