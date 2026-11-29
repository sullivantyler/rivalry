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
    if(!(bid>0 && ask>=bid && ask<1 && ask-bid<=.16 && updated<=time)) continue;
    const name=m.yes_sub_title.split(':')[0].trim(),line=m.floor_strike;
    if(!name || !Number.isFinite(line)) continue;
    const id=[game,name,stat].join('/');
    if(!groups.has(id))groups.set(id,{...fixture,id,name,stat,created:now,thresholds:[]});
    groups.get(id).thresholds.push({line,bid,ask,at:m.updated_time,ticker:m.ticker});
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
export async function liveExchange() {
  const read=async url=>{const r=await fetch(url,{signal:AbortSignal.timeout(14000)});if(!r.ok)throw Error('Market source is currently unavailable.');return r;};
  const schedule=await(read(gameSource).then(r=>r.text()));
  // Only recent seasons are relevant for future fixtures.
  const year=new Date().getUTCFullYear();
  const [header,...all]=schedule.trim().split(/\r?\n/);
  const games=eventSchedule([header,...all.filter(l=>Number(l.slice(0,4))>=year-1)].join('\n'));
  const bySeries=await Promise.all(Object.keys(seriesKeys).map(async series=>{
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
  return {created,rows:extractMarketEstimates(bySeries.flat(),games,created)};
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
    row.history=entries;
    if(entries.length)row.baseline=entries.reduce((sum,r)=>sum+r.yards,0)/entries.length;
  }
  return snapshot;
}
let latestExchange=null;
export async function exchangeAPI(env) {
  const seed=JSON.parse(assets['/data/exchange.json']);
  if(!latestExchange || Date.now()-Date.parse(latestExchange.created)>900000) {
    try {latestExchange=await enrichExchange(await liveExchange());}
    catch {return reply({...seed,cached:true});}
  }
  if(env.DB) {
    const records=latestExchange.rows.filter(r=>Number.isFinite(r.baseline)).map(r=>({...r,
      id:'kalshi-v1/'+r.season+'/'+r.id,kind:'exchange',model:'threshold-interpolation-v1'}));
    await insertRows(env.DB,records);
  }
  return reply(latestExchange);
}
