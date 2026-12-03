import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';
import {upcomingSlate,normalizeBookmakers,fetchOddsSlate,captureMarketQuotes,marketQuotesAPI} from './market-data.js';
import {ledgerAPI} from './ledger.js';
import worker from '../dist/server/index.js';

const now=Date.parse('2026-12-03T12:00:00Z');
const updated='2026-12-03T11:55:00Z';
const event=i=>({id:'event-'+i,sport_key:'americanfootball_nfl',
  commence_time:new Date(now+3*86_400_000+i*3600_000).toISOString(),
  home_team:'Home '+i,away_team:'Away '+i});
const book=key=>({key,title:key==='fanduel'?'FanDuel':'DraftKings',markets:[
  {key:'player_rush_yds',last_update:updated,outcomes:[
    {name:'Over',description:'Example Runner',point:55.5,price:1.91},
    {name:'Under',description:'Example Runner',point:55.5,price:1.91}]},
]});
const events=Array.from({length:5},(_,i)=>event(i));
const odds=e=>({...e,bookmakers:[book('fanduel'),book('draftkings')]});
const mock=(remaining='1000')=>async url=>{
  const path=new URL(url).pathname;
  const headers={'x-requests-remaining':remaining};
  if(path.endsWith('/events'))return Response.json(events,{headers});
  if(path.endsWith('/odds')&&!path.includes('/events/'))return Response.json(events.map(e=>({...e,bookmakers:[]})),{headers});
  const id=path.split('/').at(-2);
  return Response.json(odds(events.find(e=>e.id===id)),{headers});
};
function database(){
  const db=new DatabaseSync(':memory:');
  return readFile(new URL('../drizzle/0000_forecast_archive.sql',import.meta.url),'utf8').then(sql=>{
    db.exec(sql);
    const wrap=(stmt,args=[])=>({bind(...next){return wrap(stmt,next)},
      all(){return {results:stmt.all(...args)}},first(){return stmt.get(...args)},
      run(){return stmt.run(...args)}});
    return {DB:{prepare(q){return wrap(db.prepare(q))},batch(items){items.forEach(item=>item.run())}},db};
  });
}

test('full upcoming slate is selected without a three-game cap',()=>{
  assert.equal(upcomingSlate([...events,event(300)],now).length,5);
});
test('FanDuel and DraftKings quotes preserve provider, game, player, line, price and timestamp',()=>{
  const rows=normalizeBookmakers([odds(events[0])],new Date(now).toISOString());
  assert.equal(rows.length,4);
  assert.deepEqual(new Set(rows.map(r=>r.bookmaker)),new Set(['fanduel','draftkings']));
  assert.ok(rows.every(r=>r.provider==='The Odds API'&&r.sourceType==='bookmaker'&&
    r.player==='Example Runner'&&r.marketType==='player_rush_yds'&&
    r.line===55.5&&r.priceDecimal===1.91&&Date.parse(r.sourceUpdatedAt)===Date.parse(updated)));
  assert.deepEqual(normalizeBookmakers([odds(events[0])],'bad timestamp'),[]);
  const [exchange]=normalizeBookmakers([{...events[0],bookmakers:[book('betfair_ex_us')]}],new Date(now).toISOString());
  assert.equal(exchange.sourceType,'exchange');
});
test('provider fetch checks all five games and respects quota exhaustion',async()=>{
  const full=await fetchOddsSlate('test-secret',{fetcher:mock(),now});
  assert.equal(full.coverage.available,5);
  assert.equal(full.coverage.checked,5);
  assert.equal(full.coverage.partial,false);
  assert.equal(full.quotes.length,20);
  const limited=await fetchOddsSlate('test-secret',{fetcher:mock('5'),now});
  assert.equal(limited.coverage.checked,0);
  assert.equal(limited.coverage.partial,true);
  assert.match(limited.failures[0],/quota/);
});
test('D1 snapshots are immutable, rate-limited and explicitly stale after source freshness expires',async()=>{
  const {DB,db}=await database(),env={DB,ODDS_API_KEY:'secret'};
  let calls=0;
  const fetcher=async url=>{calls++;return mock()(url)};
  const first=await captureMarketQuotes(env,{now,fetcher});
  assert.equal(first.status,'ok');
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM forecast_archive WHERE kind='market-quote'").get().n,20);
  const repeat=await captureMarketQuotes(env,{now:now+60_000,fetcher});
  assert.equal(repeat.status,'ok');
  assert.equal(repeat.cacheHit,true);
  assert.equal(calls,7);
  const current=await (await marketQuotesAPI(env,now+5*60_000)).json();
  assert.equal(current.quotes.length,20);
  assert.ok(current.quotes.every(q=>q.freshness==='current'));
  const stale=await (await marketQuotesAPI(env,now+21*60_000)).json();
  assert.ok(stale.quotes.every(q=>q.freshness==='stale'));
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM forecast_archive WHERE kind='market-quote'").get().n,20);
  const publicRead=await worker.fetch(new Request('https://example.org/api/market-quotes'),env);
  assert.equal(publicRead.status,200);
  assert.equal((await publicRead.json()).quotes.length,20);
});
test('provider failure is stored without fabricating quotes or exposing the secret',async()=>{
  const {DB}=await database(),env={DB,ODDS_API_KEY:'private-key'};
  const result=await captureMarketQuotes(env,{now,fetcher:async()=>{throw Error('network unavailable')}});
  assert.equal(result.status,'failed');
  assert.ok(!JSON.stringify(result).includes('private-key'));
  const read=await (await marketQuotesAPI(env,now)).json();
  assert.equal(read.quotes.length,0);
  assert.equal(read.status,'failed');
  assert.equal((await captureMarketQuotes({DB},{now})).status,'unavailable');
});
test('manual capture is rate-limited by persisted state without calling the provider',async()=>{
  const {DB,db}=await database();
  const attemptedAt=new Date().toISOString();
  const state={attemptedAt,status:'ok'};
  db.prepare('INSERT INTO forecast_archive VALUES (?,?,?,?,?,?)').run('market-state-fixture',2026,
    'market-capture-state',attemptedAt,attemptedAt,JSON.stringify(state));
  const request=new Request('https://example.org/api/capture-props',{method:'POST',
    headers:{origin:'https://example.org','content-type':'application/json'},body:'{}'});
  const response=await ledgerAPI(request,{DB,ODDS_API_KEY:'secret',CAPTURE_ACCESS_AUD:'owner'},[],{access:{aud:'owner'}});
  assert.equal(response.status,429);
  assert.match((await response.json()).error,/15 minutes/);
});
