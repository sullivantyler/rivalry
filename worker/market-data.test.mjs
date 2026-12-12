import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';
import {upcomingSlate,normalizeBookmakers,fetchOddsSlate,captureMarketQuotes,marketQuotesAPI} from './market-data.js';
import {marketConsensusAPI} from './market-consensus.js';
import {ledgerAPI} from './ledger.js';
import worker from '../dist/server/index.js';

// Keep the synthetic slate ahead of wall time so the public endpoint's
// real-clock upcoming-game filter remains a meaningful assertion.
const now=Date.parse('2030-12-03T12:00:00Z');
const updated='2030-12-03T11:55:00Z';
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
  const headers={'x-requests-remaining':remaining,'x-requests-last':path.endsWith('/events')?'0':'2',
    'x-requests-used':'20'};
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
  const full=await fetchOddsSlate('test-secret',{fetcher:mock(),now,maxCredits:50});
  assert.equal(full.coverage.available,5);
  assert.equal(full.coverage.checked,5);
  assert.equal(full.coverage.partial,false);
  assert.equal(full.quotes.length,20);
  const limited=await fetchOddsSlate('test-secret',{fetcher:mock('5'),now,maxCredits:50});
  assert.equal(limited.coverage.checked,0);
  assert.equal(limited.coverage.partial,true);
  assert.match(limited.failures[0],/quota/);
});
test('D1 snapshots are immutable, rate-limited and explicitly stale after source freshness expires',async()=>{
  const {DB,db}=await database(),env={DB,ODDS_API_KEY:'secret',ODDS_CAPTURE_MAX_CREDITS:'50',
    ODDS_DAILY_CREDIT_LIMIT:'50',ODDS_MONTHLY_CREDIT_LIMIT:'100'};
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
  const {DB}=await database(),env={DB,ODDS_API_KEY:'private-key',ODDS_CAPTURE_MAX_CREDITS:'50',
    ODDS_DAILY_CREDIT_LIMIT:'50',ODDS_MONTHLY_CREDIT_LIMIT:'100'};
  const result=await captureMarketQuotes(env,{now,fetcher:async()=>{throw Error('network unavailable')}});
  assert.equal(result.status,'failed');
  assert.ok(!JSON.stringify(result).includes('private-key'));
  const read=await (await marketQuotesAPI(env,now)).json();
  assert.equal(read.quotes.length,0);
  assert.equal(read.status,'failed');
  assert.equal((await captureMarketQuotes({DB},{now})).status,'not-configured');
});
test('manual capture is rate-limited by persisted state without calling the provider',async()=>{
  const {DB,db}=await database();
  const attemptedAt=new Date().toISOString();
  const state={attemptedAt,status:'ok'};
  db.prepare('INSERT INTO forecast_archive VALUES (?,?,?,?,?,?)').run('market-state-fixture',2026,
    'market-capture-state',attemptedAt,attemptedAt,JSON.stringify(state));
  const request=new Request('https://example.org/api/capture-props',{method:'POST',
    headers:{origin:'https://example.org','content-type':'application/json'},body:'{}'});
  const response=await ledgerAPI(request,{DB,ODDS_API_KEY:'secret',CAPTURE_ACCESS_AUD:'owner',
    ODDS_CAPTURE_MAX_CREDITS:'20',ODDS_DAILY_CREDIT_LIMIT:'20',ODDS_MONTHLY_CREDIT_LIMIT:'100'},[],{access:{aud:'owner'}});
  assert.equal(response.status,429);
  assert.match((await response.json()).error,/24 hours/);
});
test('a missing credit configuration makes no paid requests',async()=>{
  const {DB}=await database();let calls=0;
  const result=await captureMarketQuotes({DB,ODDS_API_KEY:'secret'},{now,fetcher:async()=>{calls++;throw Error('called')}});
  assert.equal(result.status,'not-configured');assert.equal(calls,0);
});
test('credit cap selects supported markets and stops before the quota reserve',async()=>{
  const requested=[];
  const fetcher=async url=>{requested.push(new URL(url));return mock('16')(url)};
  const result=await fetchOddsSlate('secret',{fetcher,now,maxCredits:6});
  assert.equal(result.coverage.checked,3);
  assert.equal(result.coverage.partial,true);
  assert.equal(requested.length,4);
  assert.equal(requested[1].searchParams.get('markets'),playerMarketPrefix(6));
  assert.equal(requested[2].searchParams.get('markets'),playerMarketPrefix(4));
  assert.equal(requested[3].searchParams.get('markets'),playerMarketPrefix(2));
  assert.ok(result.creditsSpent<=6);
});
function playerMarketPrefix(n){return ['player_pass_yds','player_rush_yds','player_reception_yds',
  'player_receptions','player_pass_tds','player_rush_tds'].slice(0,n).join(',')}
test('concurrent and repeated captures share a daily D1 lease',async()=>{
  const {DB}=await database(),env={DB,ODDS_API_KEY:'secret',ODDS_CAPTURE_MAX_CREDITS:'20',
    ODDS_DAILY_CREDIT_LIMIT:'20',ODDS_MONTHLY_CREDIT_LIMIT:'100'};
  let calls=0;const fetcher=async url=>{calls++;return mock()(url)};
  const results=await Promise.all([captureMarketQuotes(env,{now,fetcher}),captureMarketQuotes(env,{now,fetcher})]);
  assert.equal(results.filter(r=>r.status==='throttled').length,1);
  const firstCalls=calls;
  assert.equal((await captureMarketQuotes(env,{now:now+3600_000,fetcher})).cacheHit,true);
  assert.equal(calls,firstCalls);
});
test('monthly reservations stop later captures even after the daily throttle expires',async()=>{
  const {DB}=await database(),env={DB,ODDS_API_KEY:'secret',ODDS_CAPTURE_MAX_CREDITS:'6',
    ODDS_DAILY_CREDIT_LIMIT:'6',ODDS_MONTHLY_CREDIT_LIMIT:'2'};
  let calls=0;const fetcher=async url=>{calls++;return mock()(url)};
  const first=await captureMarketQuotes(env,{now,fetcher});
  assert.equal(first.creditsSpent,2);
  const before=calls;
  const next=await captureMarketQuotes(env,{now:now+25*3600_000,fetcher});
  assert.equal(next.status,'budget-exhausted');
  assert.equal(calls,before);
});
test('invalid, stale and mismatched provider observations do not become consensus',async()=>{
  const e=events[0];
  const malformed=odds(e);
  malformed.bookmakers[0].markets[0].outcomes[0].price=0;
  malformed.bookmakers[1].markets[0].last_update='2026-12-01T11:55:00Z';
  const rows=normalizeBookmakers([malformed],new Date(now).toISOString());
  assert.equal(rows.length,1);
  assert.equal(rows[0].selection,'Under');
  const mismatched=await fetchOddsSlate('secret',{now,maxCredits:8,fetcher:async url=>{
    const path=new URL(url).pathname;
    if(path.endsWith('/events'))return Response.json([e],{headers:{'x-requests-remaining':'100'}});
    return Response.json({...odds(e),home_team:'Other Team'},
      {headers:{'x-requests-remaining':'99','x-requests-last':'8'}});
  }});
  assert.equal(mismatched.quotes.length,0);
  assert.equal(mismatched.coverage.partial,true);
});
test('public consensus reads stored quotes and reports bookmaker and capture times without provider requests',async()=>{
  const {DB}=await database(),env={DB,ODDS_API_KEY:'secret',ODDS_CAPTURE_MAX_CREDITS:'20',
    ODDS_DAILY_CREDIT_LIMIT:'20',ODDS_MONTHLY_CREDIT_LIMIT:'100'};
  await captureMarketQuotes(env,{now,fetcher:mock()});
  const result=await (await marketConsensusAPI(new Request('https://example.org/api/market-consensus?asOf='+encodeURIComponent(new Date(now+60_000).toISOString())),env)).json();
  assert.equal(result.feed.bookmakerCount,2);
  assert.equal(Date.parse(result.feed.latestBookmakerUpdate),Date.parse(updated));
  assert.equal(result.feed.lastCapture,new Date(now).toISOString());
  assert.ok(result.markets.length>0);
});
test('market quotes page reuses a short cache and does not repeat D1 reads',async()=>{
  const {DB,db}=await database(),entries=new Map(),cache={
    async match(key){return entries.get(key.url)?.clone();},
    async put(key,response){entries.set(key.url,response.clone());}
  };
  const first=await marketQuotesAPI({DB},now,0,cache);
  assert.equal(first.status,200);
  assert.match(first.headers.get('cache-control'),/max-age=30/);
  const cached=await marketQuotesAPI({DB:{prepare(){throw Error('D1 should not be queried on cache hit');}}},now,0,cache);
  assert.equal(cached.status,200);
  assert.deepEqual(await cached.json(),await first.json());
  db.close();
});
