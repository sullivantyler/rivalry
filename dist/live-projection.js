import {teamIdentity} from './nfl-teams.js';

export function normalizeNflGames(payload,season,week,fetchedAt=Date.now()){
  const byTeam={};
  for(const event of payload?.events||[]){
    const state=event?.status?.type?.state;
    if(!['pre','in','post'].includes(state))continue;
    const period=Number(event.status.period),clock=Number(event.status.clock);
    const elapsed=state==='in'&&Number.isInteger(period)&&period>=1&&period<=4&&Number.isFinite(clock)&&clock>=0&&clock<=900
      ?Math.max(0,Math.min(1,((period-1)*900+900-clock)/3600)):null;
    if(state==='in'&&elapsed===null)continue;
    const teams=event?.competitions?.[0]?.competitors?.map(row=>teamIdentity(row.team?.abbreviation).abbr)||[];
    if(teams.length!==2||!teams[0]||!teams[1]||teams[0]===teams[1])continue;
    for(const team of teams)byTeam[team]={state,elapsed,eventId:String(event.id||''),kickoff:event.date};
  }
  return {season:Number(season),week:Number(week),fetchedAt,byTeam};
}

export async function fetchNflGames(season,week,request=fetch){
  if(!/^20\d{2}$/.test(String(season))||!Number.isInteger(Number(week))||week<1||week>18)throw Error('Invalid NFL game week.');
  const url=`/api/nfl-games?season=${season}&week=${week}`;
  const response=await request(url,{signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw Error(`NFL scoreboard returned ${response.status}`);
  return normalizeNflGames(await response.json(),season,week);
}

export function liveTeamEstimate(row,players,projections,games,now=Date.now()){
  if(!row?.starters?.length||!games?.fetchedAt||now-games.fetchedAt>120000||now<games.fetchedAt)return null;
  const actual=Number(row.points);
  if(row.points==null||!Number.isFinite(actual))return null;
  let remaining=0;
  for(const id of row.starters){
    const team=teamIdentity(players?.[id]?.team).abbr,game=games.byTeam?.[team];
    if(!game)return null;
    if(game.state==='post'){
      if(!Number.isFinite(Number(row.players_points?.[id])))return null;
      continue;
    }
    const projected=projections?.[id];
    if(projected==null||!Number.isFinite(Number(projected))||Number(projected)<0)return null;
    if(game.state==='pre'){
      const scored=row.players_points?.[id];
      if(scored!=null&&Number(scored)!==0)return null;
      remaining+=Number(projected);continue;
    }
    const scored=row.players_points?.[id];
    if(scored==null||!Number.isFinite(Number(scored))||game.elapsed==null)return null;
    const fraction=1-game.elapsed;
    remaining+=fraction*((1-game.elapsed)*Number(projected)+Number(scored));
  }
  return {total:actual+remaining,remaining};
}
