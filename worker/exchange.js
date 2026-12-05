const seriesKeys={KXNFLPASSYDS:'pass_yd',KXNFLRSHYDS:'rush_yd',KXNFLRECYDS:'rec_yd'};
const gameSource='https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv';
export function eventSchedule(csv) {
  const [h,...lines]=csv.trim().split(/\r?\n/),keys=h.split(','),games=new Map();
  for(const l of lines) {
    const v=l.split(','),get=k=>v[keys.indexOf(k)];
    if(get('game_type')!=='REG' || !get('gametime')) continue;
    const [year,month,day]=get('gameday').split('-');
    const token=year.slice(-2)+'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' ')[+month-1]+day;
    const kickoff=easternUTC(get('gameday'),get('gametime'));
    const away=get('away_team'),home=get('home_team');
    const alias=t=>t==='LA'?['LA','LAR']:t==='JAX'?['JAX','JAC']:t==='WAS'?['WAS','WSH']: [t];
    for(const a of alias(away)) for(const b of alias(home)) games.set(token+a+b,{week:+get('week'),season:+get('season'),kickoff,away,home});
  }
  return games;
}
export function extractMarketEstimates(raw,schedule,now) {
  const groups=new Map(),time=Date.parse(now);
  for(const m of raw) {
    const [series,game]=m.event_ticker.split('-'),stat=seriesKeys[series],fixture=schedule.get(game);
    if(!stat || !fixture || Date.parse(fixture.kickoff)<=time) continue;
    const bid=Number(m.yes_bid_dollars),ask=Number(m.yes_ask_dollars),updated=Date.parse(m.updated_time);
    if(!(Number(m.yes_bid_size_fp)>0 && Number(m.yes_ask_size_fp)>0 && m.status==='active' && bid>0 && ask>=bid && ask<1 && ask-bid<=.16 && updated<=time)) continue;
    const name=m.yes_sub_title.split(':')[0].trim(),line=m.floor_strike;
    if(!name || !Number.isFinite(line)) continue;
    const id=[game,name,stat].join('/');
    if(!groups.has(id))groups.set(id,{...fixture,id,name,stat,created:now,thresholds:[]});
    groups.get(id).thresholds.push({line,bid,ask,at:m.updated_time,observed:now,sourceAgeHours:(time-updated)/3600000,ticker:m.ticker});
  }
  const rows=[];
  for(const g of groups.values()) {
    const quotes=g.thresholds.sort((a,b)=>a.line-b.line);
    for(let i=1;i<quotes.length;i++) {
      const a=quotes[i-1],b=quotes[i],p=(a.bid+a.ask)/2,q=(b.bid+b.ask)/2;
      if(p<.5 || q>.5 || p===q || p-q<.01) continue;
      rows.push({...g,thresholds:[a,b],estimate:a.line+(.5-p)/(q-p)*(b.line-a.line)}); break;
    }
  }
  return rows;
}
export function touchdownQuotes(markets,schedule,created){
  return markets.flatMap(m=>{
    const fixture=schedule.get(m.event_ticker?.split('-')[1]);
    const bid=Number(m.yes_bid_dollars),ask=Number(m.yes_ask_dollars);
    if(!fixture || Date.parse(fixture.kickoff)<=Date.parse(created) || m.floor_strike!==0.5 ||
      !(bid>0 && ask<1 && ask>=bid && ask-bid<=0.16) || !(Date.parse(m.updated_time)<=Date.parse(created)))return [];
    return [{...fixture,name:m.yes_sub_title.split(':')[0].trim(),probability:(bid+ask)/2,bid,ask,at:m.updated_time,created}];
  });
}
export async function liveExchange() {
  const read=async url=>{const r=await fetch(url,{signal:AbortSignal.timeout(14000)});if(!r.ok)throw Error('Market source is currently unavailable.');return r;};
  const schedule=await(read(gameSource).then(r=>r.text()));
  // Only recent seasons are relevant for future fixtures.
  const year=new Date().getUTCFullYear();
  const [header,...all]=schedule.trim().split(/\r?\n/);
  const games=eventSchedule([header,...all.filter(l=>Number(l.slice(0,4))>=year-1)].join('\n'));
  const bySeries=await Promise.all([...Object.keys(seriesKeys),'KXNFLTD'].map(async series=>{
    const results=[];
    let cursor='';
    for(let page=0;page<3;page++) {
      const url=new URL('https://api.elections.kalshi.com/trade-api/v2/markets');
      url.search=new URLSearchParams({series_ticker:series,status:'open',limit:'1000',cursor});
      const data=await (await read(url)).json();results.push(...data.markets);cursor=data.cursor;
      if(!cursor)break;
    }
    return results;
  }));
  const created=new Date().toISOString();
  return {created,rows:extractMarketEstimates(bySeries.slice(0,3).flat(),games,created),touchdowns:touchdownQuotes(bySeries[3],games,created)};
}

import { easternUTC, sleeper } from './matchups.js';
const exchangeCache = new Map();
async function compactStats(season,week) {
  const key=season+'/'+week;
  if(exchangeCache.has(key)) return exchangeCache.get(key);
  const response=await fetch('https://api.sleeper.app/v1/stats/nfl/regular/'+key,{signal:AbortSignal.timeout(8000)});
  if(!response.ok) throw Error('Sleeper weekly player stats are unavailable.');
  const stats=await response.json();
  if(exchangeCache.size>20) exchangeCache.clear();
  exchangeCache.set(key,stats); return stats;
}
function normalizeName(s) {return String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\b(jr|sr|ii|iii|iv)\b/g,'').replace(/[^a-z]/g,'');}
export async function enrichExchange(snapshot) {
  if(!snapshot.rows.length)return snapshot;
  const [directory,state]=await Promise.all([sleeper('players/nfl'),sleeper('state/nfl')]);
  const index=new Map();
  for(const [id,p] of Object.entries(directory)) {
    if(!p.team)continue;
    const name=normalizeName(p.full_name);
    if(!index.has(name)) index.set(name,[]);
    index.get(name).push([id,p]);
  }
  const week=Math.min(...snapshot.rows.map(r=>r.week),state.week), season=snapshot.rows[0].season;
  const weeks=Array.from({length:Math.min(3,week-1)},(_,i)=>week-1-i);
  const history=await Promise.all(weeks.map(w=>compactStats(season,w)));
  for(const row of snapshot.rows) {
    const candidates=(index.get(normalizeName(row.name))??[]).filter(([,p])=>[row.home,row.away].includes(p.team==='LAR'?'LA':p.team==='JAC'?'JAX':p.team));
    if(candidates.length!==1) continue;
    const [id,p]=candidates[0];row.playerId=id;row.position=p.position;
    const entries=history.flatMap((stats,i)=>{const s=stats[id];if(!s || !(s.gp>0 || s.gms_active>0)) return [];
      return [{week:weeks[i],yards:Number(s[row.stat]??0),targets:s.rec_tgt??0,carries:s.rush_att??0,attempts:s.pass_att??0}];});
    row.history=entries;row.baselineThrough=weeks[0]??null;
    if(entries.length)row.baseline=entries.reduce((sum,r)=>sum+r.yards,0)/entries.length;
  }
  return snapshot;
}
// A single immutable observation per player/stat per fifteen-minute interval.
// The unique database key also prevents duplicate captures by concurrent Workers.
export function exchangeRecords(snapshot) {
  return snapshot.rows.filter(r=>r.playerId && Number.isFinite(r.estimate) &&
    Number.isFinite(Date.parse(r.created)) && Date.parse(r.created)<Date.parse(r.kickoff)).map(r=>{
      const bucket=Math.floor(Date.parse(r.created)/900000);
      return {...r,marketId:r.id,id:'exchange-v2/'+r.season+'/'+r.id+'/'+bucket,
        kind:'exchange',model:'threshold-interpolation-v1'};
    });
}
let latestExchange=null,exchangePending=null,archivedCapture='';
export function exchangeStale(snapshot,now=Date.now()) {
  const times=[...(snapshot.rows??[]).flatMap(r=>(r.thresholds??[]).map(q=>q.at)),
    ...(snapshot.touchdowns??[]).map(r=>r.at)];
  return !times.length || times.some(at=>!Number.isFinite(Date.parse(at)) ||
    Date.parse(at)>now || now-Date.parse(at)>15*60_000);
}
let seededArchive=false;
async function seedExchange(db,seed) {
  if(seededArchive) return;
  await insertRows(db,[...exchangeRecords(seed),...exchangeRecords(JSON.parse(assets['/data/exchange-latest.json']))]);
  seededArchive=true;
}
export async function exchangeAPI(env) {
  const seed=JSON.parse(assets['/data/exchange.json']);
  if(!latestExchange || Date.now()-Date.parse(latestExchange.created)>900000) {
    if(!exchangePending) exchangePending=enrichLive().finally(()=>{exchangePending=null;});
    try {latestExchange=await exchangePending;}
    catch {return reply({...((latestExchange ?? JSON.parse(assets['/data/exchange-latest.json']))),cached:true,stale:true});}
  }
  async function enrichLive(){return enrichExchange(await liveExchange());}
  if(env.DB && archivedCapture!==latestExchange.created) {
    try {
      await seedExchange(env.DB,seed);
      await insertRows(env.DB,exchangeRecords(latestExchange));
      archivedCapture=latestExchange.created;
    } catch { return reply({...latestExchange,archiveUnavailable:true,cached:false,stale:exchangeStale(latestExchange)}); }
  }
  return reply({...latestExchange,cached:false,stale:exchangeStale(latestExchange)});
}

// Active-list status alone cannot establish an actual zero for an unused player.
export function settledYards(s,stat) {
  if(!s || !(s.off_snp>0 || s.gp>0 || s.rush_att>0 || s.rec_tgt>0 || s.pass_att>0)) return null;
  const value=s[stat]??0;
  return Number.isFinite(value)?value:null;
}
const outcomeKey=r=>['outcome-v1',r.season,r.week,r.playerId,r.stat].join('/');
export async function marketHistory(request,env,seed) {
  if(!env.DB)return reply({rows:seed.rows.map(r=>({...r,marketId:r.id,actual:null})),cached:true});
  await seedExchange(env.DB,seed);
  const offset=Math.max(0,Math.min(10000000,parseInt(new URL(request.url).searchParams.get('offset'),10)||0));
  const pageSize=800;
  // The kind/created index includes rowid as its tie-breaker. Ordering by id
  // instead forced a full exchange-history scan for every paginated request.
  const query=env.DB.prepare("SELECT payload FROM forecast_archive INDEXED BY forecast_archive_kind_created WHERE kind='exchange' ORDER BY created DESC,rowid DESC LIMIT ? OFFSET ?");
  const {results}=await query.bind(pageSize+1,offset).all();
  const rows=results.slice(0,pageSize).map(v=>JSON.parse(v.payload));
  const resolved=new Map();
  const needed=[...new Set(rows.map(outcomeKey))];
  for(let i=0;i<needed.length;i+=75) {
    const chunk=needed.slice(i,i+75),marks=chunk.map(()=>'?').join(',');
    const outcomes=await env.DB.prepare('SELECT payload FROM forecast_archive WHERE id IN ('+marks+')').bind(...chunk).all();
    for(const {payload} of outcomes.results) {const o=JSON.parse(payload);resolved.set(o.id,o);}
  }
  const past=rows.filter(r=>Date.parse(r.kickoff)<Date.now() && !resolved.has(outcomeKey(r)));
  if(past.length) {
    try {
      const state=await sleeper('state/nfl');
      const final=past.filter(r=>r.season<Number(state.season) || (r.season===Number(state.season) &&
        (state.season_type==='post' || (state.season_type==='regular' && r.week<state.week))));
      const byWeek=new Map();
      for(const r of final){
        const wk=r.season+'/'+r.week;
        if(!byWeek.has(wk))byWeek.set(wk,[]);
        byWeek.get(wk).push(r);
      }
      const saves=[];
      for(const group of [...byWeek.values()].slice(0,8)) {
        const stats=await compactStats(group[0].season,group[0].week);
        for(const r of group) {
          const id=outcomeKey(r);
          if(resolved.has(id))continue;
          const actual=settledYards(stats[r.playerId],r.stat);
          if(actual===null) continue;
          const o={id,kind:'exchange-outcome',season:r.season,kickoff:r.kickoff,
            created:new Date().toISOString(),actual,source:'Sleeper weekly stats'};
          resolved.set(id,o);saves.push(o);
        }
      }
      await insertRows(env.DB,saves);
    } catch { /* Preserve access to captures while a results feed is down. */ }
  }
  return reply({rows:rows.map(r=>({...r,captureId:r.id,id:r.marketId??r.id,
    actual:resolved.get(outcomeKey(r))?.actual??null,settledAt:resolved.get(outcomeKey(r))?.created??null})),
    nextOffset:results.length>pageSize?offset+pageSize:null});
}
