import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';
import {exchangeRecords,exchangeStale,settledYards} from './exchange.js';

test('Kalshi freshness reflects the underlying quote timestamps',()=>{
  const now=Date.parse('2026-12-03T12:00:00Z');
  assert.equal(exchangeStale({rows:[{thresholds:[{at:'2026-12-03T11:55:00Z'}]}]},now),false);
  assert.equal(exchangeStale({rows:[{thresholds:[{at:'2026-12-03T11:40:00Z'}]}]},now),true);
  assert.equal(exchangeStale({rows:[]},now),true);
});
test('exchange history page uses the kind/created index without sorting the whole archive',async()=>{
  const db=new DatabaseSync(':memory:');
  db.exec(await readFile(new URL('../drizzle/0000_forecast_archive.sql',import.meta.url),'utf8'));
  db.exec(await readFile(new URL('../drizzle/0001_archive_kind_created.sql',import.meta.url),'utf8'));
  const plan=db.prepare("EXPLAIN QUERY PLAN SELECT payload FROM forecast_archive INDEXED BY forecast_archive_kind_created WHERE kind='exchange' ORDER BY created DESC,rowid DESC LIMIT ? OFFSET ?").all(801,0);
  assert.ok(plan.some(step=>/forecast_archive_kind_created/.test(step.detail)));
  assert.ok(plan.every(step=>!/USE TEMP B-TREE FOR ORDER BY/.test(step.detail)));
  db.close();
});
import worker from '../dist/server/index.js';

test('exchange records lock observations within an interval and reject post-kickoff inputs',()=>{
  const r={id:'game/name/pass_yd',estimate:200,season:2026,playerId:'1',created:'2026-11-28T20:00:00Z',kickoff:'2026-11-29T18:00:00Z'};
  const records=(created)=>exchangeRecords({rows:[{...r,created}]});
  assert.equal(records(r.created)[0].id,records('2026-11-28T20:05:00Z')[0].id);
  assert.notEqual(records(r.created)[0].id,records('2026-11-28T20:15:00Z')[0].id);
  assert.deepEqual(records(r.kickoff),[]);
  assert.equal(settledYards({gms_active:1},'rush_yd'),null);
  assert.equal(settledYards({off_snp:1},'rush_yd'),0);
  assert.equal(settledYards({rush_att:1,rush_yd:-2},'rush_yd'),-2);
});

test('built history route preserves repeated source observations, joins a final Sleeper outcome, and keeps actual zero',async()=>{
  const db=new DatabaseSync(':memory:');
  db.exec(await readFile(new URL('../drizzle/0000_forecast_archive.sql',import.meta.url),'utf8'));
  db.exec(await readFile(new URL('../drizzle/0001_archive_kind_created.sql',import.meta.url),'utf8'));
  const wrap=(stmt,args=[])=>({bind(...values){return wrap(stmt,values)},all(){return {results:stmt.all(...args)}},run(){stmt.run(...args)}});
  const env={DB:{prepare(query){return wrap(db.prepare(query))},batch(items){items.forEach(v=>v.run())}}};
  const rr={id:'2025/player/rush_yd',season:2025,week:1,name:'Historical fixture',stat:'rush_yd',baseline:3,estimate:5,playerId:'fixture',created:'2025-09-01T18:00:00Z',kickoff:'2025-09-07T18:00:00Z'};
  const sql=db.prepare('INSERT INTO forecast_archive VALUES (?,?,?,?,?,?)');
  for(const r of exchangeRecords({rows:[rr,{...rr,created:'2025-09-02T18:00:00Z'}]})) sql.run(r.id,r.season,r.kind,r.created,r.kickoff,JSON.stringify(r));
  const original=globalThis.fetch;
  globalThis.fetch=async input=>String(input).endsWith('/state/nfl')?Response.json({season:'2026',week:12,season_type:'regular'}):Response.json({fixture:{off_snp:12}});
  try {
    const req=new Request('https://example.org/api/market-history');
    for(let i=0;i<2;i++) {
      const res=await worker.fetch(req,env);
      assert.equal(res.status,200);
      const rows=(await res.json()).rows.filter(r=>r.playerId==='fixture');
      assert.equal(rows.length,2);
      assert.ok(rows.every(r=>r.actual===0 && r.settledAt));
      assert.notEqual(rows[0].captureId,rows[1].captureId);
    }
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM forecast_archive WHERE kind='exchange-outcome'").get().n,1);
  } finally {globalThis.fetch=original;}
});
test('snapshot settlement ignores partial current week scores',async()=>{
  const db=new DatabaseSync(':memory:');
  db.exec(await readFile(new URL('../drizzle/0000_forecast_archive.sql',import.meta.url),'utf8'));
  db.exec(await readFile(new URL('../drizzle/0001_archive_kind_created.sql',import.meta.url),'utf8'));
  const wrap=(stmt,args=[])=>({bind(...v){return wrap(stmt,v)},all(){return {results:stmt.all(...args)}},run(){stmt.run(...args)}});
  const env={DB:{prepare(q){return wrap(db.prepare(q))},batch(items){items.forEach(v=>v.run())}}};
  const r=exchangeRecords({rows:[{id:'now/p/rush_yd',season:2025,week:1,playerId:'p',stat:'rush_yd',estimate:8,baseline:7,created:'2025-09-01T00:00:00Z',kickoff:'2025-09-07T18:00:00Z'}]})[0];
  db.prepare('INSERT INTO forecast_archive VALUES(?,?,?,?,?,?)').run(r.id,r.season,r.kind,r.created,r.kickoff,JSON.stringify(r));
  const original=globalThis.fetch;let statCalls=0;
  globalThis.fetch=async u=>{
    if(String(u).endsWith('/state/nfl'))return Response.json({season:'2025',week:1,season_type:'regular'});
    statCalls++;return Response.json({p:{gp:1,rush_yd:4}});
  };
  try{
    const res=await worker.fetch(new Request('https://example.org/api/market-history'),env);
    assert.equal((await res.json()).rows.find(row=>row.playerId==='p').actual,null);assert.equal(statCalls,0);
  }finally{globalThis.fetch=original;}
});
