import test from 'node:test';
import assert from 'node:assert/strict';
import { propForecasts } from '../worker/prop-model.js';
import { DatabaseSync } from 'node:sqlite';
import { readFile } from 'node:fs/promises';
import { ledgerAPI } from '../worker/ledger.js';

const now='2026-11-28T18:00:00Z', kickoff='2026-11-29T18:00:00Z';
const bookmaker=(key,line,last_update=now)=>({key,markets:[{key:'player_rush_yds',last_update,
  outcomes:['Over','Under'].map(name=>({name,description:'Example Runner',point:line,price:1.91}))}]});
const event={id:'sample',sport_key:'americanfootball_nfl',commence_time:kickoff,bookmakers:[bookmaker('a',50.5),bookmaker('b',52.5)]};
test('pregame consensus uses paired, dated prices and actual league weights',()=>{
  const [p]=propForecasts(event,{rush_yd:.1},now);
  assert.equal(p.components[0].line,51.5); assert.equal(p.points,5.15);
  assert.equal(p.components[0].quotes.length,2);
  assert.deepEqual(propForecasts(event,{},kickoff),[]);
  assert.deepEqual(propForecasts({...event,bookmakers:[bookmaker('a',50,'2026-11-15T18:00:00Z')]},{},now),[]);
  assert.deepEqual(propForecasts({...event,bookmakers:[bookmaker('a',50,kickoff)]},{},now),[]);
});
test('ledger seeds are persisted append-only across repeated visits',async()=>{
  const db=new DatabaseSync(':memory:');
  db.exec(await readFile(new URL('../drizzle/0000_forecast_archive.sql',import.meta.url),'utf8'));
  const env={DB:{prepare(q){let stmt=db.prepare(q);return {bind(...args){return ()=>stmt.run(...args)},all(){return {results:stmt.all()}}}},batch(work){work.forEach(fn=>fn())}}};
  const seed=JSON.parse(await readFile(new URL('../dist/data/forecast-seed.json',import.meta.url),'utf8'));
  const request=new Request('https://example.org/api/forecast-ledger');
  assert.ok(seed.length);assert.ok(seed.every(r=>Date.parse(r.created)<Date.parse(r.kickoff)));
  await ledgerAPI(request,env,seed);
  const replay=await ledgerAPI(request,env,seed.map(r=>({...r,left:0})));
  const {rows}=await replay.json();
  assert.equal(rows.length,seed.length);assert.ok(rows.every(r=>r.left>0));
});
test('count forecasts invert paired prices including integer-line pushes',()=>{
  const e = structuredClone(event);
  e.bookmakers = [bookmaker('a',.5)];
  const market=e.bookmakers[0].markets[0];
  market.key='player_pass_tds';
  market.outcomes[0].price=1.5;market.outcomes[1].price=3;
  assert.ok(Math.abs(propForecasts(e,{pass_td:6},now)[0].points - 6*Math.log(3))<1e-8);
  market.outcomes.forEach(o=>o.point=1);
  const mean=propForecasts(e,{pass_td:1},now)[0].points;
  const zero=Math.exp(-mean),one=mean*zero;
  assert.ok(Math.abs((1-zero-one)/(1-one)-2/3)<1e-8);
});
test('half-touchdown threshold inverts the no-vig probability', () => {
  const book=bookmaker('book',0.5);
  book.markets[0].key='player_pass_tds';
  const [p]=propForecasts({...event,bookmakers:[book]}, {pass_td:4}, now);
  assert.ok(Math.abs(p.points-4*Math.log(2))<1e-8);
});
