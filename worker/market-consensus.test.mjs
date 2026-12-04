import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {consensus, fairOver, marketConsensusAPI} from './market-consensus.js';

test('verified Sleeper IDs keep same-name players in one game separate',()=>{
  const kickoff='2026-12-06T18:00:00Z',at='2026-12-04T16:00:00Z';
  const base={eventId:'game-1',home:'Chicago Bears',away:'Jacksonville Jaguars',
    kickoff,player:'Same Name',marketType:'player_rush_yds',line:50.5,
    provider:'PropLine',sourceType:'bookmaker',bookmaker:'draftkings',
    sourceUpdatedAt:at,capturedAt:at};
  const quotes=['101','202'].flatMap(playerId=>[
    {...base,playerId,selection:'Over',priceDecimal:1.91},
    {...base,playerId,selection:'Under',priceDecimal:1.91}]);
  const rows=consensus(quotes,{asOf:at});
  assert.equal(rows.length,2);
  assert.deepEqual(new Set(rows.map(r=>r.playerId)),new Set(['101','202']));
});

const observed='2026-12-03T12:00:00Z', kickoff='2026-12-06T18:00:00Z';
const quote=(bookmaker,line,selection,priceDecimal,extra={})=>({
  provider:'The Odds API',sourceType:'bookmaker',bookmaker,eventId:'game-1',
  home:'Buffalo Bills',away:'New England Patriots',kickoff,
  marketType:'player_receptions',player:'Example Receiver',selection,line,
  priceDecimal,sourceUpdatedAt:observed,capturedAt:observed,...extra});
const pair=(book,line,over,under,extra={})=>[
  quote(book,line,'Over',over,extra),quote(book,line,'Under',under,extra)];
const at='2026-12-03T12:05:00Z';

test('paired decimal prices remove margin and reject missing sides',()=>{
  assert.equal(fairOver(2,2),.5);
  assert.ok(Math.abs(fairOver(1.8,2.2)-.55)<1e-12);
  assert.equal(fairOver(1.9,null),null);
  assert.equal(fairOver(1,2),null);
});

test('distinct sportsbook thresholds stay separate and one line cannot imply a mean',()=>{
  const [row]=consensus([...pair('fanduel',4.5,2,2),...pair('draftkings',5.5,2,2)],{asOf:at});
  assert.equal(row.bookmakerCount,2);
  assert.equal(row.lowestLine,4.5);
  assert.equal(row.highestLine,5.5);
  assert.equal(row.expected,null);
  assert.equal(row.status,'partial');
  assert.equal(row.thresholds.length,2);
  assert.ok(row.thresholds.every(t=>t.fairOver===.5));
});

test('latest valid pregame quote wins per bookmaker and alternate threshold',()=>{
  const staleTime='2026-12-03T11:00:00Z';
  const rows=[...pair('fanduel',4.5,1.8,2.2,{sourceUpdatedAt:staleTime}),
    ...pair('fanduel',4.5,2,2),...pair('fanduel',4.5,2,2),
    ...pair('fanduel',5.5,1.5,3),...pair('draftkings',4.5,2,2)];
  const [row]=consensus(rows,{asOf:at});
  assert.equal(row.bookmakerCount,2);
  assert.equal(row.thresholds.find(t=>t.line===4.5).bookmakerCount,2);
  assert.equal(row.thresholds.find(t=>t.line===5.5).bookmakerCount,1);
  assert.equal(row.quotes.length,3);
});

test('inconsistent pair timestamps, stale, suspended, exchange and post-kickoff are rejected',()=>{
  const bad=[quote('fanduel',4.5,'Over',2),quote('fanduel',4.5,'Under',2,{sourceUpdatedAt:'2026-12-03T11:00:00Z'}),
    ...pair('draftkings',4.5,2,2,{suspended:true}),
    ...pair('kalshi',4.5,2,2,{sourceType:'exchange'}),
    ...pair('betrivers',4.5,2,2,{sourceUpdatedAt:'2026-12-06T19:00:00Z'})];
  const [row]=consensus(bad,{asOf:at});
  assert.equal(row.status,'unavailable');
  assert.equal(row.bookmakerCount,0);
  assert.equal(row.expected,null);
});

test('fixture game and player identities never mix',()=>{
  const rows=[...pair('fanduel',4.5,2,2),
    ...pair('fanduel',4.5,2,2,{player:'Other Receiver'}),
    ...pair('fanduel',4.5,2,2,{eventId:'game-2'})];
  assert.equal(consensus(rows,{asOf:at}).length,3);
});

test('same sportsbook supplied twice by providers contributes one vote',()=>{
  const rows=[...pair('fanduel',4.5,2,2),
    ...pair('fanduel',4.5,2,2,{provider:'Mirror Feed'})];
  const [row]=consensus(rows,{asOf:at});
  assert.equal(row.bookmakerCount,1);
  assert.equal(row.thresholds[0].bookmakerCount,1);
});

test('historical as-of excludes future observation and uses past quote when within its freshness window',()=>{
  const rows=[...pair('fanduel',4.5,2,2,{sourceUpdatedAt:'2026-12-03T12:00:00Z',capturedAt:'2026-12-03T12:00:00Z'}),
    ...pair('fanduel',4.5,1.5,3,{sourceUpdatedAt:'2026-12-03T12:10:00Z',capturedAt:'2026-12-03T12:10:00Z'})];
  const [row]=consensus(rows,{asOf:at});
  assert.equal(row.thresholds[0].fairOver,.5);
  assert.deepEqual(consensus(rows,{asOf:'2026-12-03T11:59:00Z'}),[]);
  assert.deepEqual(consensus(rows,{asOf:'2026-12-03T13:00:00Z'})[0].status,'unavailable');
});

test('yardage distribution needs two distinct thresholds and reports a supported normal fit',()=>{
  const rows=[...pair('fanduel',89.5,1.61,2.62,{marketType:'player_reception_yds'}),
    ...pair('fanduel',109.5,2.62,1.61,{marketType:'player_reception_yds'})];
  const [row]=consensus(rows,{asOf:at});
  assert.equal(row.distribution,'normal');
  assert.ok(Math.abs(row.expected-99.5)<1);
  assert.ok(row.estimatedUncertainty>0);
});

test('single 0.5 touchdown pair gives an assumption-labeled Poisson mean',()=>{
  const [row]=consensus(pair('fanduel',.5,1.8,2.2,{marketType:'player_rush_tds'}),{asOf:at});
  assert.equal(row.distribution,'poisson');
  assert.ok(Math.abs(row.noVigOverProbability-.55)<1e-12);
  assert.ok(Math.abs(row.expected-(-Math.log(.45)))<1e-6);
  assert.equal(row.estimationBasis,'single-threshold Poisson assumption');
});

test('single 3.5 receptions pair estimates a count mean rather than copying its line',()=>{
  const [row]=consensus(pair('draftkings',3.5,2,2),{asOf:at});
  assert.equal(row.distribution,'poisson');
  assert.ok(Math.abs(row.expected-3.67206)<.001);
  assert.ok(Math.abs(row.expected-3.5)>.1);
  assert.equal(row.estimationBasis,'single-threshold Poisson assumption');
});

test('invalid or unpaired touchdown prices never produce an estimate',()=>{
  for(const rows of [pair('fanduel',.5,1,2,{marketType:'player_reception_tds'}),
    [quote('fanduel',.5,'Over',2,{marketType:'player_reception_tds'})]]) {
    const [row]=consensus(rows,{asOf:at});
    assert.equal(row.expected,null);
    assert.equal(row.estimationBasis,null);
  }
});

test('opposing sportsbook probabilities at one threshold do not imply a count mean',()=>{
  const rows=[...pair('fanduel',.5,1.25,5,{marketType:'player_pass_tds'}),
    ...pair('draftkings',.5,5,1.25,{marketType:'player_pass_tds'})];
  const [row]=consensus(rows,{asOf:at});
  assert.equal(row.status,'partial');
  assert.equal(row.expected,null);
});

test('monotonic count thresholds support a reproducible Poisson estimate',()=>{
  const rows=[...pair('fanduel',.5,1.582,2.719),
    ...pair('fanduel',1.5,3.779,1.36)].map(r=>({...r,marketType:'player_pass_tds'}));
  const first=consensus(rows,{asOf:at})[0];
  assert.equal(first.distribution,'poisson');
  assert.ok(Math.abs(first.expected-1)<.08);
  assert.deepEqual(first,consensus([...rows].reverse(),{asOf:at})[0]);
});

test('integer push line retains conditional probability without fitting an incompatible mean',()=>{
  const rows=[...pair('fanduel',5,2,2),...pair('fanduel',6.5,2.8,1.6)];
  const [row]=consensus(rows,{asOf:at});
  assert.equal(row.thresholds.find(t=>t.line===5).pushRule,'push-at-line');
  assert.equal(row.expected,null);
});

test('read-only consensus endpoint uses D1 snapshots and honors a historical cutoff',async()=>{
  const db=new DatabaseSync(':memory:');
  db.exec('CREATE TABLE forecast_archive (id TEXT PRIMARY KEY,kind TEXT,created TEXT,kickoff TEXT,payload TEXT)');
  const old=[...pair('fanduel',4.5,2,2),...pair('draftkings',4.5,2,2)];
  const later=pair('fanduel',5.5,1.5,3,{sourceUpdatedAt:'2026-12-03T12:10:00Z',capturedAt:'2026-12-03T12:10:00Z'});
  for(const [i,q] of [...old,...later].entries())db.prepare('INSERT INTO forecast_archive VALUES (?,?,?,?,?)')
    .run('quote-'+i,'market-quote',q.capturedAt,q.kickoff,JSON.stringify(q));
  const DB={prepare(sql){const stmt=db.prepare(sql);return {bind(...args){return {all(){return {results:stmt.all(...args)}}}}}}};
  const request=new Request('https://rivalryff.win/api/market-consensus?eventId=game-1&asOf='+encodeURIComponent(at));
  const response=await marketConsensusAPI(request,{DB});
  assert.equal(response.status,200);
  const body=await response.json();
  assert.equal(body.markets.length,1);
  assert.equal(body.markets[0].bookmakerCount,2);
  assert.equal(body.markets[0].thresholds.length,1);
  assert.ok(Math.abs(body.markets[0].expected-4.67091)<.001);
  assert.equal(body.markets[0].estimationBasis,'single-threshold Poisson assumption');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM forecast_archive').get().n,6);
});
