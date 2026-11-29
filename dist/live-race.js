import { simulate } from './analytics.js';
export function gameRemaining(status) {
  if(status?.type?.completed) return 0;
  if(status?.type?.state === 'pre') return 1;
  if(status?.type?.state !== 'in' || !Number.isFinite(status.clock) || !status.period) return null;
  if(status.period>4) return Math.max(0,Math.min(600,status.clock))/3600;
  return Math.max(0,Math.min(1,((4-status.period)*900+status.clock)/3600));
}
export function liveRace(data,teams,week,rows,clocks,paths=1000) {
  const slots=data.league.settings.playoff_teams, end=data.league.settings.playoff_week_start-1;
  if(week!==data.league.settings.last_scored_leg+1 || week>end || ![4,6,8].includes(slots) || data.league.settings.divisions || data.league.settings.league_average_match) return null;
  const history=data.weeks.slice(0,week-1), scores={}, samples=new Map();
  for(const row of rows) {
    if(!row.starters?.length || !Number.isFinite(row.custom_points??row.points)) return null;
    const fractions=row.starters.filter(id=>id!=='0').map(id=>[id,clocks.get(data.players[id]?.team??id)]);
    if(fractions.some(([,v])=>v==null)) return null;
    scores[row.roster_id]=row.custom_points??row.points;
    const past=history.map(h=>Object.assign({},...h.map(r=>r.players_points||{})));
    let seed=row.roster_id;
    const draws=Array(120).fill(scores[row.roster_id]);
    for(const [id,f] of fractions){
      if(!f)continue;
      let values=past.map(h=>h[id]).filter(Number.isFinite);
      if(values.length<3){
        const position=data.players[id]?.position;
        if(!position)return null;
        values=past.flatMap(h=>Object.entries(h).filter(([other,v])=>data.players[other]?.position===position && Number.isFinite(v)).map(([,v])=>v));
      }
      if(!values.length)return null;
      for(let i=0;i<draws.length;i++){
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        draws[i]+=f*values[Math.floor(seed/4294967296*values.length)];
      }
    }
    samples.set(row.roster_id,draws);
  }
  const future=[rows,...data.weeks.slice(week,end)];
  if(future.length!==end-week+1||future.some(w=>w.length!==teams.length)||teams.some(t=>!samples.has(t.id)||!t.games.length))return null;
  const config={adaptive:true};
  const base=simulate(teams,future,slots,{},42,paths,config);
  const live=simulate(teams,future,slots,{},42,paths,{...config,liveDraws:Object.fromEntries(samples)});
  return {base,live,scores,samples};
}
export async function nflClocks(week,season) {
  const r=await fetch('https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?week='+week+'&seasontype=2&dates='+season,{signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw Error('NFL scoreboard unavailable');
  const body=await r.json(), clocks=new Map(), aliases={WSH:'WAS',LAR:'LA',JAX:'JAC'};
  for(const e of body.events??[]) {
    if(e.week?.number!==week || e.season?.year!==Number(season))continue;
    const f=gameRemaining(e.status);
    for(const c of e.competitions?.[0]?.competitors??[]) {
      const code=c.team.abbreviation;clocks.set(code,f);if(aliases[code])clocks.set(aliases[code],f);
    }
  }
  return clocks;
}
