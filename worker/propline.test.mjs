import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';
import {americanToDecimal, normalizePropLine, fetchPropLineSlate,capturePropLine} from './propline.js';
import {marketConsensusAPI} from './market-consensus.js';
import {buildPlayerProfiles} from '../dist/player-market-projection.js';

const now=Date.parse('2026-12-04T16:20:00Z');
const seen='2026-12-04T16:16:00Z';
const game={id:'nfl-1',sport_key:'football_nfl',home_team:'Chicago Bears',
  away_team:'Jacksonville Jaguars',commence_time:'2026-12-06T18:00:00Z'};
const outcome=(name,price,point=225.5)=>({name,description:'Caleb Williams',
  player_id:'espn:4431611',player_team:'CHI Bears',point,price,last_seen_at:seen,
  last_change_at:'2026-12-04T16:00:00Z',book_updated_at:null});
const market=(key,over=-110,under=-110)=>({key,last_update:seen,suspended_at:null,
  outcomes:[outcome('Over',over),outcome('Under',under)]});
const book=(key,markets)=>({key,title:key,markets});
const directory={'11560':{full_name:'Caleb Williams',team:'CHI',position:'QB',status:'Active'}};
const fullDirectory={...directory,...Object.fromEntries(Array.from({length:1000},(_,i)=>
  ['fixture-'+i,{full_name:'Fixture Player '+i,team:'CHI',position:'WR'}]))};

test('American prices convert to decimal without accepting invalid prices',()=>{
  assert.equal(americanToDecimal(-110),1+100/110);
  assert.equal(americanToDecimal(150),2.5);
  assert.equal(americanToDecimal(0),null);
  assert.equal(americanToDecimal('bad'),null);
});

test('PropLine normalization preserves verified identity, paired lines and distinct timestamps',()=>{
  const event={...game,bookmakers:[
    book('draftkings',[market('player_pass_yds'),market('player_pass_yds',-105,-115)]),
    book('fanduel',[market('player_pass_yds',100,-120)]),
    book('prizepicks',[market('player_pass_yds')]),
    book('kalshi',[market('player_pass_yds')])]};
  const result=normalizePropLine([event],directory,{now});
  assert.equal(result.bundles.length,2);
  assert.equal(result.quotes.length,4);
  assert.deepEqual(new Set(result.bundles.map(b=>b.bookmaker)),new Set(['draftkings','fanduel']));
  assert.ok(result.quotes.every(q=>q.playerId==='11560'&&q.providerPlayerId==='espn:4431611'&&
    q.player==='Caleb Williams'&&Date.parse(q.sourceUpdatedAt)===Date.parse(seen)&&q.bookUpdatedAt===null));
  assert.equal(result.quotes[0].priceDecimal,1+100/110);
  assert.equal(result.stats.excludedSources,4);
});

test('derived consensus keeps verified PropLine player position and NFL team',async()=>{
  const event={...game,bookmakers:[book('draftkings',[market('player_pass_yds')]),
    book('fanduel',[market('player_pass_yds',100,-120)])]};
  const normalized=normalizePropLine([event],directory,{now});
  const {consensus}=await import('./market-consensus.js');
  const row=consensus(normalized.quotes,{asOf:now})[0];
  assert.equal(row.playerId,'11560');
  assert.equal(row.position,'QB');
  assert.equal(row.playerTeam,'CHI');
});

test('derived market preserves the Sleeper roster status for capture eligibility',async()=>{
  const inactive={'11560':{...directory['11560'],status:'Inactive'}};
  const event={...game,bookmakers:[book('draftkings',[market('player_pass_yds')])]};
  const normalized=normalizePropLine([event],inactive,{now});
  const {consensus}=await import('./market-consensus.js');
  assert.equal(consensus(normalized.quotes,{asOf:now})[0].playerStatus,'Inactive');
});

test('PropLine rejects stale, suspended, unpaired, mismatched and unverified observations',()=>{
  const stale=market('player_pass_yds');stale.last_update='2026-12-04T15:00:00Z';
  const suspended=market('player_pass_tds');suspended.suspended_at=seen;
  const single=market('player_receptions');single.outcomes.pop();
  const mismatch=market('player_rush_yds');mismatch.outcomes.forEach(o=>o.player_team='GB Packers');
  const unknown=market('player_pass_interceptions');unknown.outcomes.forEach(o=>o.description='Unknown Player');
  const result=normalizePropLine([{...game,bookmakers:[book('draftkings',[stale,suspended,single,mismatch,unknown])]}],directory,{now});
  assert.equal(result.quotes.length,0);
  assert.equal(result.bundles.length,0);
});

test('one bulk request names all eight markets and reports quota without leaking the key',async()=>{
  let calls=0,requested;
  const fetcher=async (url,options)=>{calls++;requested={url:String(url),options};
    return Response.json([{...game,bookmakers:[]}],{headers:{'x-daily-limit':'1000',
      'x-daily-used':'2','x-daily-remaining':'998'}})};
  const result=await fetchPropLineSlate('fixture-secret',{fetcher,now});
  assert.equal(calls,1);
  assert.equal(new URL(requested.url).searchParams.get('markets').split(',').length,8);
  assert.ok(new URL(requested.url).searchParams.get('bookmakers').includes('fanduel'));
  assert.ok(!new URL(requested.url).searchParams.get('bookmakers').includes('prizepicks'));
  assert.equal(requested.options.headers['X-API-Key'],'fixture-secret');
  assert.ok(!requested.url.includes('fixture-secret'));
  assert.equal(result.quota.remaining,998);
  assert.equal(result.events.length,1);
});

async function database(){
  const db=new DatabaseSync(':memory:');
  db.exec(await readFile(new URL('../drizzle/0000_forecast_archive.sql',import.meta.url),'utf8'));
  const wrap=(stmt,args=[])=>({bind(...next){return wrap(stmt,next)},
    all(){return {results:stmt.all(...args)}},first(){return stmt.get(...args)},
    run(){return stmt.run(...args)}});
  return {DB:{prepare(sql){return wrap(db.prepare(sql))},
    batch(rows){rows.forEach(row=>row.run())}},db};
}
test('scheduled capture requires a secret and limits, uses one bulk call, and blocks overlap',async()=>{
  const {DB,db}=await database();
  let bulk=0;
  const fetcher=async url=>{
    if(String(url).includes('sleeper.app'))return Response.json(fullDirectory);
    bulk++;
    return Response.json([{...game,bookmakers:[book('draftkings',[market('player_pass_yds')]),
      book('fanduel',[market('player_pass_yds',100,-120)])]}],
    {headers:{'x-daily-limit':'1000','x-daily-used':'2','x-daily-remaining':'998'}});
  };
  const env={DB,PROPLINE_API_KEY:'fixture-secret',PROPLINE_CAPTURE_ENABLED:'true',
    PROPLINE_DAILY_REQUEST_LIMIT:'4',PROPLINE_CAPTURE_INTERVAL_HOURS:'6'};
  assert.equal((await capturePropLine({DB,PROPLINE_API_KEY:'fixture-secret'},{now,fetcher})).status,'not-configured');
  const [first,second]=await Promise.all([
    capturePropLine(env,{now,fetcher,clock:()=>now}),capturePropLine(env,{now,fetcher,clock:()=>now})]);
  assert.deepEqual([first.status,second.status].sort(),['ok','throttled']);
  assert.equal(bulk,1);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM forecast_archive WHERE kind='propline-bundle'").get().n,2);
  assert.equal((await capturePropLine(env,{now:now+60_000,fetcher,clock:()=>now+60_000})).cacheHit,true);
  assert.equal(bulk,1);
  const body=await (await marketConsensusAPI(
    new Request('https://rivalryff.win/api/market-consensus?asOf='+
      encodeURIComponent(new Date(now+60_000).toISOString())),env)).json();
  assert.equal(body.feed.source,'PropLine');
  assert.equal(body.markets.length,1);
  assert.equal(body.markets[0].playerId,'11560');
  assert.equal(body.markets[0].playerStatus,'Active');
  assert.equal(body.markets[0].quotes.length,0);
  assert.equal(body.markets[0].thresholds.length,0);
  assert.equal(body.markets[0].status,'partial');
  const staleBody=await (await marketConsensusAPI(
    new Request('https://rivalryff.win/api/market-consensus?asOf='+
      encodeURIComponent(new Date(now+21*60_000).toISOString())),env)).json();
  assert.equal(staleBody.feed.status,'stale');
  assert.equal(staleBody.markets[0].freshness,'stale');
  const profile=buildPlayerProfiles({markets:body.markets,players:directory,
    games:[{week:13,home:'CHI',away:'JAX',date:'2026-12-06'}],
    scoring:{pass_yd:.04,pass_td:4},season:2026,week:13,now:now+60_000});
  assert.equal(profile.profiles[0].playerId,'11560');
  assert.equal(profile.profiles[0].projectedPoints,null);
});

test('failed PropLine capture consumes no additional provider calls and exposes no key',async()=>{
  const {DB}=await database();let calls=0;
  const env={DB,PROPLINE_API_KEY:'fixture-secret',PROPLINE_CAPTURE_ENABLED:'true',
    PROPLINE_DAILY_REQUEST_LIMIT:'1',PROPLINE_CAPTURE_INTERVAL_HOURS:'1'};
  const fetcher=async url=>{
    if(String(url).includes('sleeper.app'))return Response.json(fullDirectory);
    calls++;return Response.json({error:'unauthorized'},{status:401});
  };
  const first=await capturePropLine(env,{now,fetcher});
  assert.equal(first.status,'failed');assert.equal(first.reason,'PropLine HTTP 401');
  assert.equal(calls,1);
  assert.ok(!JSON.stringify(first).includes('fixture-secret'));
  const second=await capturePropLine(env,{now:now+2*3600_000,fetcher});
  assert.equal(second.status,'budget-exhausted');
  assert.equal(calls,1);
});

test('capture time is response completion, so freshly updated quotes are not discarded',async()=>{
  const {DB}=await database(),later=new Date(now+10_000).toISOString(),
    updated=new Date(now+5_000).toISOString();
  const fresh=market('player_pass_yds');
  fresh.last_update=updated;
  fresh.outcomes.forEach(o=>o.last_seen_at=updated);
  const fetcher=async url=>String(url).includes('sleeper.app')?
    Response.json(fullDirectory):Response.json([{...game,bookmakers:[book('draftkings',[fresh])]}]);
  const state=await capturePropLine({DB,PROPLINE_API_KEY:'fixture-secret',
    PROPLINE_CAPTURE_ENABLED:'true',PROPLINE_DAILY_REQUEST_LIMIT:'1',
    PROPLINE_CAPTURE_INTERVAL_HOURS:'1'},{now,clock:()=>Date.parse(later),fetcher});
  assert.equal(state.coverage.pairedQuotes,2);
  assert.equal(state.capturedAt,later);
  const premature=await (await marketConsensusAPI(new Request(
    'https://rivalryff.win/api/market-consensus?asOf='+
    encodeURIComponent(new Date(now+5_000).toISOString())),{DB})).json();
  assert.notEqual(premature.feed?.source,'PropLine');
});
