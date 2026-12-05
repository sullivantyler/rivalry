import {writeFile,mkdir} from 'node:fs/promises';
import {scoreMarketStats} from '../dist/player-market-projection.js';
import {parseCompletedGames,predictionRows} from '../worker/projection-accuracy.js';

const base='https://rivalryff.win';
const get=async url=>{const r=await fetch(url);if(!r.ok)throw Error(`${r.status} ${url}`);return r.json();};
const csv=async()=>{const r=await fetch('https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv');
  if(!r.ok)throw Error('nflverse schedule unavailable');return r.text();};
const escape=value=>'"'+String(value??'').replaceAll('"','""')+'"';
const leagueId=process.argv[2]??'1388739529300529152';
const [state,league,players,live,scheduleText]=await Promise.all([
  get('https://api.sleeper.app/v1/state/nfl'),
  get(`https://api.sleeper.app/v1/league/${leagueId}`),
  get('https://api.sleeper.app/v1/players/nfl'),
  get(`${base}/api/market-consensus`),csv()]);
const season=Number(state.season),week=Number(state.week),at=new Date().toISOString();
const [header,...lines]=scheduleText.trim().split(/\r?\n/),keys=header.split(',');
const games=lines.map(line=>Object.fromEntries(line.split(',').map((v,i)=>[keys[i],v])))
  .filter(g=>Number(g.season)===season&&Number(g.week)===week&&g.game_type==='REG');
const last=live.feed?.lastCapture;
const observed=last?await get(`${base}/api/market-consensus?asOf=${encodeURIComponent(new Date(Date.parse(last)+1000).toISOString())}`):null;
const team=code=>code==='LA'?'LAR':code;
const byTeam=new Map(games.flatMap(g=>[g.home_team,g.away_team].map(t=>[team(t),g])));
const byId=new Map((observed?.markets??[]).filter(m=>/^\d+$/.test(String(m.playerId??'')))
  .map(m=>[String(m.playerId),m]));
const marketRows=new Map();
for(const m of observed?.markets??[]){
  const id=String(m.playerId??'');if(!byId.has(id))continue;
  if(!marketRows.has(id))marketRows.set(id,[]);marketRows.get(id).push(m);
}
const statNames=['pass_yd','pass_td','pass_int','rush_yd','rush_td','rec_yd','rec_td','rec'];
const rows=Object.entries(players).filter(([id,p])=>/^\d+$/.test(id)&&p?.full_name&&
  ['QB','RB','WR','TE'].includes(p.position)&&byTeam.has(p.team)&&
  (p.status==='Active'||marketRows.has(id)))
  .map(([id,p])=>{
    const game=byTeam.get(p.team),kickoff=new Date(`${game.gameday}T${game.gametime}:00-05:00`).toISOString();
    const played=Date.parse(kickoff)<=Date.parse(at),markets=marketRows.get(id)??[];
    const matched=markets.filter(m=>m.kickoff===kickoff&&m.playerTeam===p.team);
    const scored=played?null:scoreMarketStats(matched,league.scoring_settings,p.position);
    const status=played||p.status!=='Active'?'unavailable':scored.projectionStatus;
    const marketByStat=Object.fromEntries(matched.map(m=>[m.stat,m]));
    const statStatus=Object.fromEntries(statNames.map(s=>[s,marketByStat[s]?.status??'missing']));
    let reason=played?'Game kicked off before audit; no archived pregame market returned':
      p.status!=='Active'?`Sleeper player status ${p.status}; model would show ${scored.projectionStatus}`:
      !matched.length?'No matched sportsbook markets':
      status==='complete'?'All applicable priced stats and scoring supported':
      status==='partial'?`Missing priced means: ${scored.missingStats.join(', ')||'none'}; outside model: ${scored.unsupportedScoring.join(', ')||'none'}`:
      'Markets exist but no applicable priced statistical mean';
    const rejected=matched.filter(m=>m.status==='partial');
    if(rejected.length)reason+=`; model fit rejected: ${rejected.map(m=>m.stat).join(', ')}`;
    return {id,name:p.full_name,position:p.position,team:p.team,playerStatus:p.status,gameId:game.game_id,
      kickoff,gameState:played?'kicked-off':'upcoming',status,
      modelStatus:scored?.projectionStatus??'unavailable',reason,
      expectedPoints:scored?.projectedPoints??null,coreStatus:scored?.coreProjectionStatus??'unavailable',
      corePoints:scored?.coreProjectedPoints??null,partialPoints:scored?.partialPoints??null,
      matchedMarkets:matched.length,pricedStats:matched.filter(m=>m.status==='available').length,
      partialStats:rejected.length,missingStats:scored?.missingStats??[],
      unsupportedScoring:scored?.unsupportedScoring??[],statStatus};
  }).sort((a,b)=>a.gameId.localeCompare(b.gameId)||a.position.localeCompare(b.position)||a.name.localeCompare(b.name));
const counts=Object.fromEntries(['QB','RB','WR','TE'].map(pos=>{
  const group=rows.filter(r=>r.position===pos),stats=Object.fromEntries(statNames.map(s=>[s,{
    available:group.filter(r=>r.statStatus[s]==='available').length,
    partial:group.filter(r=>r.statStatus[s]==='partial').length,
    missing:group.filter(r=>r.statStatus[s]==='missing').length,
    denominator:group.length,availablePct:group.length?
      Math.round(1000*group.filter(r=>r.statStatus[s]==='available').length/group.length)/10:0}]));
  return [pos,{denominator:group.length,complete:group.filter(r=>r.status==='complete').length,
    partial:group.filter(r=>r.status==='partial').length,
    unavailable:group.filter(r=>r.status==='unavailable').length,
    coreComplete:group.filter(r=>r.status!=='unavailable'&&r.coreStatus==='complete').length,stats}];
}));
const summary={auditedAt:at,season,week,leagueId,leagueName:league.name,
  poolDefinition:'Sleeper NFL directory: Active QB/RB/WR/TE with a team scheduled this week, plus all matched prop players regardless of status',
  games:games.map(g=>({id:g.game_id,home:g.home_team,away:g.away_team,
    kickoff:new Date(`${g.gameday}T${g.gametime}:00-05:00`).toISOString(),
    kickedOff:Date.parse(new Date(`${g.gameday}T${g.gametime}:00-05:00`).toISOString())<=Date.parse(at),
    players:rows.filter(r=>r.gameId===g.game_id).length,
    partial:rows.filter(r=>r.gameId===g.game_id&&r.status==='partial').length,
    unavailable:rows.filter(r=>r.gameId===g.game_id&&r.status==='unavailable').length})),
  liveFeed:live.feed,observedFeed:observed?.feed??null,marketRowsAtCapture:observed?.markets.length??0,
  playerCount:rows.length,counts,
  marketRowsInPool:rows.reduce((sum,r)=>sum+r.matchedMarkets,0),
  unaccountedMarketRows:(observed?.markets.length??0)-rows.reduce((sum,r)=>sum+r.matchedMarkets,0)};
if(Object.values(counts).reduce((sum,x)=>sum+x.denominator,0)!==rows.length||
  Object.values(counts).some(x=>x.complete+x.partial+x.unavailable!==x.denominator))
  throw Error('Player-pool counts do not reconcile.');
if(observed?.feed?.status==='current'){
  const potential=predictionRows({markets:observed.markets,
    contexts:[{season,leagueId,leagueName:league.name,scoring:league.scoring_settings}],
    games:parseCompletedGames(scheduleText),
    capturedAt:observed.asOf,sourceCapturedAt:observed.feed.lastCapture});
  summary.potentialSnapshotRows=potential.length;
  summary.potentialSnapshotExamples=potential.slice(0,3).map(p=>({gameId:p.gameId,
    playerId:p.playerId,player:p.player,model:p.model,created:p.created,
    sourceCapturedAt:p.sourceCapturedAt,coreStatus:p.coreStatus,fullStatus:p.fullStatus,
    expected:p.expected,scoringRuleCount:Object.keys(p.scoring).length}));
}
await mkdir('reports',{recursive:true});
await writeFile('reports/priority-4c-summary.json',JSON.stringify(summary,null,2)+'\n');
const columns=['id','name','position','team','playerStatus','gameId','kickoff','gameState','status','modelStatus','reason',
  'expectedPoints','coreStatus','corePoints','partialPoints','matchedMarkets','pricedStats','partialStats',
  'missingStats','unsupportedScoring',...statNames.map(s=>'market_'+s)];
await writeFile('reports/priority-4c-players.csv',columns.join(',')+'\n'+rows.map(r=>columns.map(k=>
  escape(k.startsWith('market_')?r.statStatus[k.slice(7)]:Array.isArray(r[k])?r[k].join('; '):r[k])).join(',')).join('\n')+'\n');
console.log(JSON.stringify({at,week,games:games.length,players:rows.length,counts,
  feed:live.feed?.status,observed:observed?.feed?.status},null,2));
