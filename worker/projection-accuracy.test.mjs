import test from 'node:test';
import assert from 'node:assert/strict';
import {predictionRows, gradePrediction, accuracySummary, actualCorePoints, eligibleGame,
  captureProjectionSnapshots,parseCompletedGames,projectionAccuracyAPI,evaluateProjectionResults,
  evaluationOffset,registerProjectionLeague,runProjectionCapture,unseenSourceRows,
  marketProjectionSnapshotsAPI,cachedMarketProjectionSnapshotsAPI} from './projection-accuracy.js';
import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';

const scoring={pass_yd:.04,pass_td:4,pass_int:-2,rush_yd:.1,rush_td:6,rec_yd:.1,rec_td:6,rec:1,bonus_rush_yd_100:3};
const kickoff='2026-12-06T18:00:00.000Z';
const market=(stat,expected)=>({eventId:'game-a',playerId:'123',player:'Test Runner',position:'RB',home:'Atlanta Falcons',away:'Detroit Lions',kickoff,stat,status:'available',freshness:'current',distribution:stat.endsWith('_yd')?'normal':'poisson',expected,estimatedUncertainty:stat.endsWith('_yd')?25:null,source:'PropLine',providerObservedAt:'2026-12-06T16:58:00.000Z',bookmakerPublishedAt:null});
const markets=[market('rush_yd',95),market('rush_td',.6),market('rec_yd',30),market('rec_td',.2),market('rec',4)];
const context={leagueId:'123456789012345678',leagueName:'Test League',season:2026,scoring};
const game={gameId:'2026_13_DET_ATL',season:2026,week:13,home:'ATL',away:'DET',kickoff,final:false};

test('archive queries have a kind-and-created index',async()=>{
  const db=new DatabaseSync(':memory:');
  db.exec(await readFile(new URL('../drizzle/0000_forecast_archive.sql',import.meta.url),'utf8'));
  db.exec(await readFile(new URL('../drizzle/0001_archive_kind_created.sql',import.meta.url),'utf8'));
  const indexes=db.prepare("PRAGMA index_list('forecast_archive')").all();
  assert.ok(indexes.some(i=>i.name==='forecast_archive_kind_created'));
});

test('scheduled capture records a bounded failure reason instead of silently disappearing',async()=>{
  const db=new DatabaseSync(':memory:');
  db.exec(await readFile(new URL('../drizzle/0000_forecast_archive.sql',import.meta.url),'utf8'));
  const DB={prepare(sql){const statement=db.prepare(sql);let args=[];return {
    bind(...values){args=values;return this},run(){return statement.run(...args)}}}};
  const result=await runProjectionCapture({DB},{now:Date.parse('2026-12-05T03:01:00Z'),
    fetcher:async()=>{throw Error('schedule fetch failed');}});
  assert.equal(result.status,'error');
  assert.equal(result.reason,'schedule fetch failed');
  const state=JSON.parse(db.prepare("SELECT payload FROM forecast_archive WHERE kind='market-projection-capture-state'").get().payload);
  assert.equal(state.status,'error');
  assert.equal(state.reason,'schedule fetch failed');
  db.close();
});

test('pregame prediction captures model, scoring, source times, expected stats and core status',()=>{
  const rows=predictionRows({markets,contexts:[context],games:[game],capturedAt:'2026-12-06T17:01:00.000Z'});
  assert.equal(rows.length,1);
  assert.equal(rows[0].playerId,'123');
  assert.equal(rows[0].gameId,game.gameId);
  assert.equal(rows[0].leagueId,context.leagueId);
  assert.equal(rows[0].scoring.rec,1);
  assert.equal(rows[0].expected.rec,4);
  assert.equal(rows[0].providerObservedAt,'2026-12-06T16:58:00.000Z');
  assert.equal(rows[0].coreStatus,'complete');
  assert.ok(Number.isFinite(rows[0].corePoints));
  assert.equal(predictionRows({markets,contexts:[context],games:[game],capturedAt:kickoff}).length,0);
  assert.equal(predictionRows({markets:[{...markets[0],playerId:null}],contexts:[context],games:[game],capturedAt:'2026-12-06T17:01:00.000Z'}).length,0);
  assert.equal(predictionRows({markets:[{...markets[0],providerObservedAt:'2026-12-06T17:02:00Z'}],contexts:[context],games:[game],capturedAt:'2026-12-06T17:01:00.000Z'}).length,0);
  assert.equal(predictionRows({markets:[{...markets[0],providerObservedAt:null}],contexts:[context],games:[game],capturedAt:'2026-12-06T17:01:00.000Z'}).length,0);
});

test('inactive Sleeper player markets are not archived as pregame predictions',()=>{
  const input={markets:markets.map(m=>({...m,playerStatus:'Inactive'})),
    contexts:[context],games:[game],capturedAt:'2026-12-06T17:01:00.000Z'};
  assert.equal(predictionRows(input).length,0);
  assert.equal(predictionRows({...input,markets:markets.map(m=>({...m,playerStatus:'Active'}))}).length,1);
});

test('a retry cannot archive weaker snapshots from the same source capture',async()=>{
  const db=new DatabaseSync(':memory:');
  db.exec(await readFile(new URL('../drizzle/0000_forecast_archive.sql',import.meta.url),'utf8'));
  db.exec(await readFile(new URL('../drizzle/0001_archive_kind_created.sql',import.meta.url),'utf8'));
  const sourceCapturedAt='2026-12-06T17:00:00.000Z';
  const original=predictionRows({markets,contexts:[context],games:[game],
    capturedAt:'2026-12-06T17:01:00.000Z',sourceCapturedAt})[0];
  db.prepare('INSERT INTO forecast_archive (id,kind,season,created,kickoff,payload) VALUES (?,?,?,?,?,?)')
    .run(original.id,original.kind,original.season,original.created,original.kickoff,JSON.stringify(original));
  const DB={prepare(sql){const statement=db.prepare(sql);let args=[];return {
    bind(...values){args=values;return this},all(){return {results:statement.all(...args)}}}}};
  const weaker=predictionRows({markets:markets.slice(0,2),contexts:[context],games:[game],
    capturedAt:'2026-12-06T17:02:00.000Z',sourceCapturedAt})[0];
  assert.notEqual(original.id,weaker.id);
  assert.equal((await unseenSourceRows(DB,[weaker],sourceCapturedAt)).length,0);
  const newLeague={...weaker,leagueId:'223456789012345678'};
  assert.equal((await unseenSourceRows(DB,[newLeague],sourceCapturedAt)).length,1);
  const newSource={...weaker,sourceCapturedAt:'2026-12-06T17:01:00.000Z'};
  assert.equal((await unseenSourceRows(DB,[newSource],newSource.sourceCapturedAt)).length,1);
  db.close();
});

test('player market endpoint returns only latest genuine pregame estimates for its league and week',async()=>{
  const db=new DatabaseSync(':memory:');
  db.exec(await readFile(new URL('../drizzle/0000_forecast_archive.sql',import.meta.url),'utf8'));
  const insert=db.prepare('INSERT INTO forecast_archive VALUES (?,?,?,?,?,?)');
  const sourceCapturedAt='2026-12-06T17:00:00.000Z';
  const row=predictionRows({markets,contexts:[context],games:[game],
    capturedAt:'2026-12-06T17:01:00.000Z',sourceCapturedAt})[0];
  const later={...row,id:row.id+'-later',created:'2026-12-06T17:02:00.000Z',expected:{rush_yd:88.582}};
  for(const item of [row,later,{...row,id:'other-league',leagueId:'223456789012345678'},
    {...row,id:'postkickoff',created:kickoff}])
    insert.run(item.id,item.season,item.kind,item.created,item.kickoff,JSON.stringify(item));
  const DB={prepare(sql){const statement=db.prepare(sql);let args=[];return {
    bind(...values){args=values;return this},all(){return {results:statement.all(...args)}}}}};
  const request=new Request('https://example.org/api/market-projections?leagueId='+context.leagueId+'&season=2026&week=13');
  const response=await marketProjectionSnapshotsAPI(request,{DB},{now:Date.parse('2026-12-06T17:03:00Z')});
  const data=await response.json();
  assert.equal(data.snapshots.length,1);
  assert.equal(data.snapshots[0].expected.rec,row.expected.rec);
  assert.equal(data.snapshots[0].expected.rush_yd,88.582);
  assert.equal(data.snapshots[0].expectedCaptures.rec,row.created);
  assert.equal(data.snapshots[0].expectedCaptures.rush_yd,later.created);
  assert.equal(data.snapshots[0].playerId,'123');
  assert.equal(data.snapshots[0].gameId,game.gameId);
  assert.equal(data.snapshots[0].sourceCapturedAt,sourceCapturedAt);
  assert.equal(data.snapshots[0].coreStatus,'complete');
  assert.equal(data.snapshots[0].scoring,undefined);
  const prefix=`market-prediction-v1/${context.leagueId}/2026_13_`;
  const plan=db.prepare("EXPLAIN QUERY PLAN SELECT payload FROM forecast_archive INDEXED BY sqlite_autoindex_forecast_archive_1 WHERE id>=? AND id<? AND kind='market-player-prediction' AND season=? AND kickoff>? AND created<kickoff AND created<=? ORDER BY created DESC LIMIT 2001")
    .all(prefix,prefix+'\uffff',2026,'2026-12-06T17:03:00Z','2026-12-06T17:03:00Z');
  assert.ok(plan.some(step=>/sqlite_autoindex_forecast_archive_1/.test(step.detail)));
  assert.equal((await marketProjectionSnapshotsAPI(new Request('https://example.org/api/market-projections?leagueId=bad&season=2026&week=13'),{DB})).status,400);
  db.close();
});

test('page-load archive retries reuse cached estimates during D1 row-read failures',async()=>{
  const db=new DatabaseSync(':memory:');
  db.exec(await readFile(new URL('../drizzle/0000_forecast_archive.sql',import.meta.url),'utf8'));
  const row=predictionRows({markets,contexts:[context],games:[game],
    capturedAt:'2026-12-06T17:01:00.000Z',sourceCapturedAt:'2026-12-06T17:00:00.000Z'})[0];
  db.prepare('INSERT INTO forecast_archive VALUES (?,?,?,?,?,?)')
    .run(row.id,row.season,row.kind,row.created,row.kickoff,JSON.stringify(row));
  let reads=0,fail=false;
  const DB={prepare(sql){reads++;if(fail)throw Error('D1 row read limit exceeded');
    const statement=db.prepare(sql);let args=[];return {bind(...values){args=values;return this},
      all(){return {results:statement.all(...args)}}}}};
  const entries=new Map();
  const cache={match:async key=>entries.get(key.url)?.clone(),put:async(key,response)=>{
    entries.set(key.url,response.clone());}};
  const request=new Request(`https://example.org/api/market-projections?leagueId=${context.leagueId}&season=2026&week=13`);
  const options={cache,now:Date.parse('2026-12-06T17:03:00Z')};
  const first=await cachedMarketProjectionSnapshotsAPI(request,{DB},options);
  assert.equal((await first.json()).snapshots[0].expected.rec,4);
  assert.equal(reads,1);
  fail=true;
  const retry=new Request(request.url+'&retry=123');
  assert.equal((await cachedMarketProjectionSnapshotsAPI(retry,{DB},options)).status,200);
  assert.equal(reads,1);
  entries.delete(request.url+'&archiveCache=fresh');
  const fallback=await cachedMarketProjectionSnapshotsAPI(retry,{DB},options);
  assert.equal((await fallback.json()).snapshots[0].expectedCaptures.rec,row.created);
  db.close();
});

test('each league retains its own scoring and separate immutable captures',()=>{
  const second={...context,leagueId:'223456789012345678',scoring:{...scoring,rec:.5}};
  const first=predictionRows({markets,contexts:[context,second],games:[game],capturedAt:'2026-12-06T17:01:00.000Z'});
  assert.equal(first.length,2);
  assert.notEqual(first[0].id,first[1].id);
  assert.notEqual(first[0].corePoints,first[1].corePoints);
  const later=predictionRows({markets,contexts:[context],games:[game],capturedAt:'2026-12-06T17:59:00.000Z'});
  assert.equal(later.length,0); // source quote is stale even before kickoff
});

test('unchanged estimates share a capture bucket while changed evidence stays distinct',()=>{
  const futureKickoff='2026-12-08T18:00:00.000Z';
  const futureGame={...game,kickoff:futureKickoff};
  const before=markets.map(m=>({...m,kickoff:futureKickoff,providerObservedAt:'2026-12-06T16:58:00Z'}));
  const a=predictionRows({markets:before,contexts:[context],games:[futureGame],capturedAt:'2026-12-06T17:01:00Z'})[0];
  const refreshed=before.map(m=>({...m,providerObservedAt:'2026-12-06T17:04:00Z'}));
  const b=predictionRows({markets:refreshed,contexts:[context],games:[futureGame],capturedAt:'2026-12-06T17:05:00Z'})[0];
  assert.equal(a.id,b.id);
  const changed=refreshed.map(m=>m.stat==='rec'?{...m,expected:5}:m);
  const c=predictionRows({markets:changed,contexts:[context],games:[futureGame],capturedAt:'2026-12-06T17:05:00Z'})[0];
  assert.notEqual(a.id,c.id);
  const uncertain=refreshed.map(m=>m.stat==='rush_yd'?{...m,estimatedUncertainty:35}:m);
  const d=predictionRows({markets:uncertain,contexts:[context],games:[futureGame],capturedAt:'2026-12-06T17:05:00Z'})[0];
  assert.notEqual(a.id,d.id);
  assert.notEqual(a.corePoints,d.corePoints);
});

test('actual scoring uses recorded rules and exact yardage bonuses',()=>{
  assert.equal(actualCorePoints({rush_yd:105,rush_td:1,rec_yd:25,rec_td:0,rec:4},scoring,'RB'),26);
});

test('completed game and verified player are required; no missing result becomes zero',()=>{
  const prediction=predictionRows({markets,contexts:[context],games:[game],capturedAt:'2026-12-06T17:01:00.000Z'})[0];
  assert.equal(eligibleGame({...game,final:false},'2026-12-07T03:00:00Z'),false);
  assert.equal(gradePrediction(prediction,null,{...game,final:true},'2026-12-07T03:00:00Z'),null);
  assert.equal(gradePrediction(prediction,{gp:0},{...game,final:true},'2026-12-07T03:00:00Z'),null);
  assert.equal(gradePrediction(prediction,{gp:1},{...game,final:true},'2026-12-07T03:00:00Z'),null);
  assert.equal(gradePrediction(prediction,{gp:1,team:'CAR',rush_yd:105},{...game,final:true},'2026-12-07T03:00:00Z'),null);
  assert.equal(gradePrediction(prediction,{gp:1,rush_yd:105},{...game,final:true,
    kickoff:'2026-12-07T18:00:00.000Z'},'2026-12-08T04:00:00Z'),null);
  const graded=gradePrediction(prediction,{gp:1,rush_yd:105,rush_td:1,rec_yd:25,rec_td:0,rec:4},{...game,final:true},'2026-12-07T03:00:00Z');
  assert.equal(graded.actualCorePoints,26);
  assert.equal(graded.actualFullPoints,26);
  assert.equal(graded.absoluteError,Math.abs(prediction.corePoints-26));
  assert.equal(graded.statErrors.rec,0);
  assert.equal(graded.statErrors.rush_yd,-10);
  const omitted=gradePrediction({...prediction,omittedScoring:['fum_lost']},
    {gp:1,rush_yd:105,rush_td:1,rec_yd:25,rec_td:0,rec:4},
    {...game,final:true},'2026-12-07T03:00:00Z');
  assert.equal(omitted.actualFullPoints,null);
});

test('multiple snapshots are kept distinct and summary math uses sample sizes',()=>{
  const first={id:'one',position:'RB',season:2026,week:13,corePoints:10,actualCorePoints:14,absoluteError:4,signedError:-4,statErrors:{rec:-1},baselinePoints:12};
  const second={id:'two',position:'QB',season:2026,week:13,corePoints:20,actualCorePoints:18,absoluteError:2,signedError:2,statErrors:{rec:2},baselinePoints:null};
  const summary=accuracySummary([first,second]);
  assert.equal(summary.overall.n,2);
  assert.equal(summary.overall.mae,3);
  assert.equal(summary.overall.rmse,Math.sqrt(10));
  assert.equal(summary.overall.bias,-1);
  assert.equal(summary.positions.RB.n,1);
  assert.equal(summary.baselines.trailing3.n,1);
  assert.equal(summary.categories.rec.n,2);
  assert.equal(summary.weeks['2026-W13'].n,2);
  assert.equal(summary.weeks['2026-W13'].categories.rec.n,2);
});

test('partial prediction can grade covered statistics without entering fantasy-point MAE',()=>{
  const partial=predictionRows({markets:markets.slice(0,2),contexts:[context],games:[game],capturedAt:'2026-12-06T17:01:00.000Z'})[0];
  assert.equal(partial.coreStatus,'partial');
  const result=gradePrediction(partial,{gp:1,rush_yd:100,rush_td:1},{...game,final:true},'2026-12-07T03:00:00Z');
  assert.equal(result.actualCorePoints,null);
  assert.equal(result.statErrors.rush_yd,-5);
  const summary=accuracySummary([result]);
  assert.equal(summary.overall.n,0);
  assert.equal(summary.categories.rush_yd.n,1);
  assert.equal(summary.weeks['2026-W13'].categories.rush_yd.n,1);
});

test('scheduled evaluation rotates through pending pages so missing results cannot starve others',()=>{
  assert.equal(evaluationOffset(0,0),0);
  assert.equal(evaluationOffset(501,0),0);
  assert.equal(evaluationOffset(501,3600000),500);
  assert.equal(evaluationOffset(501,7200000),0);
});

test('scheduled archive stores only pregame observations once, with no later backfill',async()=>{
  const sqlite=new DatabaseSync(':memory:');
  sqlite.exec(await readFile(new URL('../drizzle/0000_forecast_archive.sql',import.meta.url),'utf8'));
  const DB={prepare(sql){const statement=sqlite.prepare(sql);let args=[];const wrapper={
    bind(...values){args=values;return wrapper},all(){return {results:statement.all(...args)}},
    first(){return statement.get(...args)},run(){return statement.run(...args)}};return wrapper},
    batch(statements){return statements.map(statement=>statement.run())}};
  const capture='2026-12-06T17:01:00.000Z',observed='2026-12-06T17:00:00.000Z';
  const insert=sqlite.prepare('INSERT INTO forecast_archive VALUES (?,?,?,?,?,?)');
  const state={kind:'propline-capture-state',status:'partial',capturedAt:capture};
  insert.run('state',2026,state.kind,capture,capture,JSON.stringify(state));
  const bundle={kind:'propline-bundle',eventId:'game-a',home:'Atlanta Falcons',away:'Detroit Lions',
    kickoff,season:2026,bookmaker:'fanduel',bookmakerName:'FanDuel',
    marketType:'player_receptions',player:'Test Runner',playerId:'123',position:'RB',playerTeam:'ATL',
    capturedAt:capture,pairs:[{line:3.5,over:2,under:2,sourceUpdatedAt:observed}]};
  insert.run('bundle',2026,bundle.kind,capture,kickoff,JSON.stringify(bundle));
  const csv='game_id,season,week,game_type,home_team,away_team,gameday,gametime,home_score,away_score\n'+
    '2026_13_DET_ATL,2026,13,REG,ATL,DET,2026-12-06,13:00,,\n';
  assert.equal(parseCompletedGames(csv)[0].final,false);
  const fetcher=async()=>new Response(csv);
  const originalFetch=globalThis.fetch;
  let secondReception=.5;
  globalThis.fetch=async url=>String(url).includes('/league/')?Response.json({league_id:String(url).split('/').at(-1),
    name:'Sleeper League',season:2026,scoring_settings:{rec:String(url).endsWith('222222222222222222')?secondReception:1}}):
    String(url).includes('/stats/nfl/regular/')?Response.json({'123':String(url).endsWith('/12')?{gp:0}:
      {gp:1,rec:String(url).endsWith('/13')?5:String(url).endsWith('/11')?4:
        String(url).endsWith('/10')?6:8}}):originalFetch(url);
  try{
    const env={DB};
    const first=await captureProjectionSnapshots(env,{now:Date.parse('2026-12-06T17:02:00Z'),fetcher,
      clock:()=>Date.parse('2026-12-06T17:02:00Z')});
    assert.equal(first.written,1);
    const repeat=await captureProjectionSnapshots(env,{now:Date.parse('2026-12-06T17:02:00Z'),fetcher,
      clock:()=>Date.parse('2026-12-06T17:02:00Z')});
    assert.equal(repeat.written,0);
    const archived=JSON.parse(sqlite.prepare("SELECT payload FROM forecast_archive WHERE kind='market-player-prediction'").get().payload);
    assert.equal(archived.created,'2026-12-06T17:02:00.000Z');
    assert.equal(archived.sourceCapturedAt,capture);
    assert.ok(archived.expected.rec>0);
    assert.equal(archived.coreStatus,'complete');
    assert.equal((await captureProjectionSnapshots(env,{now:Date.parse('2026-12-06T18:01:00Z'),fetcher})).written,0);
    assert.equal((await captureProjectionSnapshots(env,{now:Date.parse('2026-12-06T17:02:00Z'),fetcher,
      clock:()=>Date.parse('2026-12-06T18:01:00Z')})).written,0);
    const summary=await (await projectionAccuracyAPI(new Request('https://example.org/api/market-accuracy?leagueId=1388739529300529152'),env)).json();
    assert.equal(summary.predictionSnapshots,1);
    assert.equal(summary.distinctGradedPlayers,0);
    const finalCsv=csv.replace('13:00,,','13:00,27,21');
    assert.equal(parseCompletedGames(finalCsv)[0].final,true);
    assert.ok(gradePrediction(archived,{gp:1,rec:5},parseCompletedGames(finalCsv)[0],
      '2026-12-07T06:00:00.000Z'));
    const grader=()=>evaluateProjectionResults(env,{now:Date.parse('2026-12-07T06:00:00Z'),
      fetcher:async()=>new Response(finalCsv)});
    assert.deepEqual(await grader(),{status:'ok',checked:1,eligible:1,written:1});
    assert.equal((await grader()).written,0);
    const graded=await (await projectionAccuracyAPI(new Request('https://example.org/api/market-accuracy?leagueId=1388739529300529152'),env)).json();
    assert.equal(graded.distinctGradedPlayers,1);
    assert.equal(graded.summary.baselines.trailing3.n,1);
    assert.equal(graded.recent[0].baseline,6);
    assert.equal(graded.recent[0].player,'Test Runner');
    const oldResult={...JSON.parse(sqlite.prepare("SELECT payload FROM forecast_archive WHERE kind='market-player-result'").get().payload),
      id:'market-result-v1/older',predictionCreated:'2026-12-06T15:00:00Z',
      created:'2026-12-07T07:00:00Z',signedError:100,absoluteError:100};
    insert.run(oldResult.id,2026,oldResult.kind,oldResult.created,oldResult.kickoff,JSON.stringify(oldResult));
    const latest=await (await projectionAccuracyAPI(new Request('https://example.org/api/market-accuracy?leagueId=1388739529300529152'),env)).json();
    assert.equal(latest.gradedSnapshots,2);
    assert.equal(latest.summary.overall.n,1);
    assert.notEqual(latest.summary.overall.mae,100);
    const rejected=await registerProjectionLeague(new Request('https://example.org/api/market-accuracy/register',{
      method:'POST',headers:{origin:'https://foreign.example'},body:JSON.stringify({leagueId:'222222222222222222'})}),env);
    assert.equal(rejected.status,403);
    const registered=await registerProjectionLeague(new Request('https://example.org/api/market-accuracy/register',{
      method:'POST',headers:{origin:'https://example.org'},body:JSON.stringify({leagueId:'222222222222222222',
        scoring:{rec:99}})}),env);
    assert.equal(registered.status,200);
    const ownContext=JSON.parse(sqlite.prepare("SELECT payload FROM forecast_archive WHERE kind='market-projection-context' AND id LIKE 'market-projection-context-v1/222222222222222222/%'").get().payload);
    assert.equal(ownContext.scoring.rec,.5);
    secondReception=1;
    await registerProjectionLeague(new Request('https://example.org/api/market-accuracy/register',{
      method:'POST',body:JSON.stringify({leagueId:'222222222222222222'})}),env);
    secondReception=.5;
    await registerProjectionLeague(new Request('https://example.org/api/market-accuracy/register',{
      method:'POST',body:JSON.stringify({leagueId:'222222222222222222'})}),env);
    const reverted=JSON.parse(sqlite.prepare("SELECT payload FROM forecast_archive WHERE kind='market-projection-context' AND id LIKE 'market-projection-context-v1/222222222222222222/%' ORDER BY rowid DESC LIMIT 1").get().payload);
    assert.equal(reverted.scoring.rec,.5);
    for(let i=0;i<48;i++){
      const leagueId=String(300000000000000000n+BigInt(i));
      const row={kind:'market-projection-context',season:2026,leagueId,created:capture,
        scoring:{rec:1}};
      insert.run('context-extra-'+i,2026,row.kind,capture,capture,JSON.stringify(row));
    }
    const full=await registerProjectionLeague(new Request('https://example.org/api/market-accuracy/register',{
      method:'POST',headers:{origin:'https://example.org'},body:JSON.stringify({leagueId:'444444444444444444'})}),env);
    assert.equal(full.status,503);
    assert.match((await full.json()).error,/capacity/i);
  }finally{globalThis.fetch=originalFetch;sqlite.close();}
});
