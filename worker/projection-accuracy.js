import {scoreMarketStats} from '../dist/player-market-projection.js';
import {teamIdentity} from '../dist/nfl-teams.js';
import {sleeper, leagueContext, easternUTC} from './matchups.js';
import {marketConsensusAPI} from './market-consensus.js';

export const projectionModel='market-consensus-4a-v1';
const trackingCapacity=50;
const stats=['pass_yd','pass_td','pass_int','rush_yd','rush_td','rec_yd','rec_td','rec'];
const bonusThresholds={bonus_pass_yd_300:['pass_yd',300],bonus_pass_yd_400:['pass_yd',400],
  bonus_rush_yd_100:['rush_yd',100],bonus_rush_yd_200:['rush_yd',200],
  bonus_rec_yd_100:['rec_yd',100],bonus_rec_yd_200:['rec_yd',200]};
const finite=value=>typeof value==='number'&&Number.isFinite(value);
const hash=value=>{let h=2166136261;for(const ch of JSON.stringify(value)){h=Math.imul(h^ch.charCodeAt(0),16777619);}return(h>>>0).toString(16);};
const gameKey=game=>[teamIdentity(game.home).abbr,teamIdentity(game.away).abbr];
const matchingGame=(market,game)=>{
  const [home,away]=gameKey(game);
  return teamIdentity(home).name===market.home&&teamIdentity(away).name===market.away&&
    Math.abs(Date.parse(game.kickoff)-Date.parse(market.kickoff))<=3600000;
};

export function predictionRows({markets=[],contexts=[],games=[],capturedAt,sourceCapturedAt=null}) {
  const at=Date.parse(capturedAt);
  if(!Number.isFinite(at))return [];
  const grouped=new Map();
  for(const market of markets){
    const game=games.find(candidate=>matchingGame(market,candidate));
    const sourceTime=Date.parse(market.providerObservedAt??market.asOf??'');
    const bookTime=market.bookmakerPublishedAt?Date.parse(market.bookmakerPublishedAt):null;
    if(!/^\d+$/.test(String(market.playerId??''))||!market.eventId||
      market.playerStatus&&market.playerStatus!=='Active'||
      !Number.isFinite(Date.parse(market.kickoff))||Date.parse(market.kickoff)<=at||
      !game||(market.playerTeam&&![market.home,market.away,...gameKey(game)].includes(market.playerTeam))||
      !Number.isFinite(sourceTime)||sourceTime>at||at-sourceTime>15*60000||
      bookTime!==null&&(!Number.isFinite(bookTime)||bookTime>at))continue;
    const key=market.eventId+'/'+market.playerId;
    if(!grouped.has(key))grouped.set(key,[]);
    grouped.get(key).push(market);
  }
  const result=[];
  for(const group of grouped.values()){
    const first=group[0],game=games.find(g=>matchingGame(first,g));
    if(!game||game.final||Date.parse(game.kickoff)<=at)continue;
    for(const context of contexts){
      if(Number(context.season)!==Number(game.season)||!context.scoring||!/^\d{10,25}$/.test(String(context.leagueId)))continue;
      const scored=scoreMarketStats(group,context.scoring,first.position);
      if(scored.coreProjectionStatus==='unavailable')continue;
      const expected=Object.fromEntries(group.filter(m=>m.status==='available'&&m.freshness==='current'&&finite(m.expected))
        .map(m=>[m.stat,m.expected]));
      const fingerprint=hash([expected,context.scoring,scored.coreProjectedPoints,
        scored.partialPoints,scored.bonuses,scored.missingStats,group.map(m=>
        [m.stat,m.status,m.estimationBasis,m.distribution,m.estimatedUncertainty,m.bookmakerCount])]);
      const remaining=Date.parse(game.kickoff)-at;
      const cadence=remaining>24*3600000?'day':remaining>6*3600000?'six-hour':'hour';
      const interval=cadence==='day'?86400000:cadence==='six-hour'?6*3600000:3600000;
      const row={kind:'market-player-prediction',season:Number(game.season),week:Number(game.week),
        gameId:game.gameId,eventId:first.eventId,playerId:String(first.playerId),player:first.player,
        position:first.position,playerTeam:first.playerTeam??null,home:first.home,away:first.away,
        leagueId:String(context.leagueId),leagueName:context.leagueName,scoring:structuredClone(context.scoring),
        created:new Date(at).toISOString(),sourceCapturedAt,kickoff:game.kickoff,model:projectionModel,
        snapshotCadence:cadence,
        providerObservedAt:group.reduce((max,m)=>m.providerObservedAt>max?m.providerObservedAt:max,''),
        bookmakerPublishedAt:group.reduce((max,m)=>m.bookmakerPublishedAt>max?m.bookmakerPublishedAt:max,'')||null,
        source:[...new Set(group.map(m=>m.source??'Sportsbook consensus'))].join(', '),
        expected,marketModels:Object.fromEntries(group.map(m=>
          [m.stat,{status:m.status,distribution:m.distribution,estimationBasis:m.estimationBasis,
            bookmakerCount:m.bookmakerCount??null,sourceUpdatedAt:m.providerObservedAt??null}])),
        coreStatus:scored.coreProjectionStatus,fullStatus:scored.projectionStatus,
        corePoints:scored.coreProjectedPoints,fullPoints:scored.projectedPoints,
        includedStats:scored.includedStats,missingStats:scored.missingStats,
        omittedScoring:scored.unsupportedScoring,bonusExpectations:scored.bonuses};
      row.id='market-prediction-v1/'+row.leagueId+'/'+row.gameId+'/'+row.playerId+'/'+
        cadence+'/'+Math.floor(at/interval)+'/'+fingerprint;
      result.push(row);
    }
  }
  return result;
}

export function actualCorePoints(actual,scoring,position,includedStats=null){
  const included=includedStats?new Set(includedStats):null;
  let points=0;
  for(const stat of stats){
    if(!finite(scoring[stat])||!scoring[stat]||(included&&!included.has(stat)))continue;
    points+=(finite(actual?.[stat])?actual[stat]:0)*scoring[stat];
  }
  const positionBonus='bonus_rec_'+String(position).toLowerCase();
  if(finite(scoring[positionBonus])&&scoring[positionBonus]&&(!included||included.has('rec'))){
    points+=(finite(actual?.rec)?actual.rec:0)*scoring[positionBonus];
  }
  for(const [key,[stat,threshold]] of Object.entries(bonusThresholds)){
    if(!finite(scoring[key])||!scoring[key]||(included&&!included.has(stat)))continue;
    if((finite(actual?.[stat])?actual[stat]:0)>=threshold)points+=scoring[key];
  }
  return points;
}

export function eligibleGame(game,now){
  const current=typeof now==='number'?now:Date.parse(now);
  return Boolean(game?.final&&Number.isFinite(Date.parse(game.kickoff))&&
    Number.isFinite(current)&&current>=Date.parse(game.kickoff)+8*3600000);
}
export function gradePrediction(prediction,playerStats,game,gradedAt,{baselinePoints=null}={}){
  if(!prediction||!eligibleGame(game,gradedAt)||prediction.gameId!==game.gameId||
    Math.abs(Date.parse(prediction.kickoff)-Date.parse(game.kickoff))>3600000||
    prediction.coreStatus==='unavailable'||
    !(playerStats?.gp>0||playerStats?.gms_active>0)||
    ![...stats,'pts_ppr','pts_half_ppr','pts_std'].some(key=>finite(playerStats?.[key]))||
    playerStats.team&&(!gameKey(game).includes(teamIdentity(playerStats.team).abbr)||
      prediction.playerTeam&&teamIdentity(playerStats.team).abbr!==teamIdentity(prediction.playerTeam).abbr))return null;
  // Sleeper omits zero-valued box-score categories for players it confirms played.
  const actual=Object.fromEntries(stats.map(stat=>[stat,finite(playerStats[stat])?playerStats[stat]:0]));
  const complete=prediction.coreStatus==='complete'&&finite(prediction.corePoints);
  const actualCore=complete?actualCorePoints(actual,prediction.scoring,prediction.position,prediction.includedStats):null;
  if(complete&&!finite(actualCore))return null;
  const actualFull=prediction.omittedScoring?.length?null:
    actualCorePoints(actual,prediction.scoring,prediction.position);
  const statErrors=Object.fromEntries(Object.entries(prediction.expected).filter(([stat,value])=>
    stats.includes(stat)&&finite(value)).map(([stat,value])=>[stat,value-actual[stat]]));
  const signedError=complete?prediction.corePoints-actualCore:null;
  return {id:'market-result-v1/'+prediction.id,kind:'market-player-result',predictionId:prediction.id,
    season:prediction.season,week:prediction.week,gameId:prediction.gameId,
    playerId:prediction.playerId,player:prediction.player,position:prediction.position,
    leagueId:prediction.leagueId,
    created:gradedAt,kickoff:prediction.kickoff,model:prediction.model,
    projectedCorePoints:complete?prediction.corePoints:null,actualCorePoints:actualCore,
    actualFullPoints:actualFull,omittedScoring:prediction.omittedScoring??[],
    predictionCreated:prediction.created,
    absoluteError:complete?Math.abs(signedError):null,signedError,statErrors,
    actualStats:actual,expectedStats:prediction.expected,
    baselinePoints:finite(baselinePoints)?baselinePoints:null,
    actualSource:'Sleeper NFL regular-season weekly stats',resultObservedAt:gradedAt,
    resultVerifiedBy:'nflverse final game score + Sleeper player game participation',
    fullPointsComparable:prediction.fullStatus==='complete'&&finite(prediction.fullPoints)&&
      finite(actualFull)&&stats.every(stat=>prediction.includedStats.includes(stat)||
        !finite(prediction.scoring[stat])||!prediction.scoring[stat]||actual[stat]===0)};
}

const metrics=rows=>{
  const n=rows.length;
  if(!n)return {n:0,mae:null,rmse:null,bias:null};
  return {n,mae:rows.reduce((s,r)=>s+Math.abs(r.signedError),0)/n,
    rmse:Math.sqrt(rows.reduce((s,r)=>s+r.signedError**2,0)/n),
    bias:rows.reduce((s,r)=>s+r.signedError,0)/n};
};
export function latestResults(rows){
  const latest=new Map();
  for(const row of rows){
    const key=[row.leagueId,row.gameId,row.playerId].join('/');
    if(!latest.has(key)||row.kickoff>latest.get(key).kickoff||
      row.predictionCreated>latest.get(key).predictionCreated)latest.set(key,row);
  }
  return [...latest.values()];
}
export function accuracySummary(rows=[]){
  const valid=rows.filter(r=>finite(r.actualCorePoints)&&finite(r.signedError));
  const positions=Object.fromEntries(['QB','RB','WR','TE'].map(p=>[p,metrics(valid.filter(r=>r.position===p))]));
  const categoryMetrics=items=>Object.fromEntries(stats.flatMap(stat=>{
    const values=items.map(r=>r.statErrors?.[stat]).filter(finite);
    if(!values.length)return [];
    const actuals=items.filter(r=>finite(r.statErrors?.[stat])&&finite(r.actualStats?.[stat]))
      .map(r=>Math.abs(r.actualStats[stat]));
    const mae=values.reduce((s,v)=>s+Math.abs(v),0)/values.length;
    const meanActual=actuals.length?actuals.reduce((s,v)=>s+v,0)/actuals.length:null;
    return [[stat,{n:values.length,mae,bias:values.reduce((s,v)=>s+v,0)/values.length,
      relativeMae:meanActual>0?mae/meanActual:null}]];
  }));
  const categories=categoryMetrics(rows);
  const baseline=valid.filter(r=>finite(r.baselinePoints)).map(r=>({...r,signedError:r.baselinePoints-r.actualCorePoints}));
  const weeks={};
  for(const row of rows){const key=row.season+'-W'+row.week;(weeks[key]??=[]).push(row);}
  return {overall:metrics(valid),positions,categories,baselines:{trailing3:{...metrics(baseline),
    matchedMarketMae:metrics(valid.filter(r=>finite(r.baselinePoints))).mae}},
    weeks:Object.fromEntries(Object.entries(weeks).sort().map(([k,v])=>[k,
      {...metrics(v.filter(r=>finite(r.actualCorePoints))),categories:categoryMetrics(v)}]))};
}

const archiveInsert=(db,row)=>db.prepare(
  'INSERT OR IGNORE INTO forecast_archive (id,season,kind,created,kickoff,payload) VALUES (?,?,?,?,?,?)')
  .bind(row.id,row.season,row.kind,row.created,row.kickoff,JSON.stringify(row));
async function insertBatch(db,rows){
  let written=0;
  for(let i=0;i<rows.length;i+=40){
    const batch=await db.batch(rows.slice(i,i+40).map(row=>archiveInsert(db,row)));
    written+=batch.reduce((n,result)=>n+Number(result.meta?.changes??result.changes??0),0);
  }
  return written;
}
let gameCache=null;
export function parseCompletedGames(csv){
  const [header,...lines]=csv.trim().split(/\r?\n/),keys=header.split(',');
  const index=Object.fromEntries(keys.map((k,i)=>[k,i]));
  return lines.map(line=>{
    const values=line.split(','),get=k=>values[index[k]]??'';
    const kickoff=get('gametime')?easternUTC(get('gameday'),get('gametime')):null;
    return {gameId:get('game_id'),season:Number(get('season')),week:Number(get('week')),
      gameType:get('game_type'),
      home:get('home_team'),away:get('away_team'),kickoff,
      final:get('home_score')!==''&&get('away_score')!==''&&
        Number.isFinite(Number(get('home_score')))&&Number.isFinite(Number(get('away_score')))};
  }).filter(g=>g.gameType==='REG'&&g.gameId&&Number.isInteger(g.season)&&Number.isInteger(g.week)&&
    g.kickoff&&g.home&&g.away);
}
async function gameSchedule(fetcher=fetch,now=Date.now()){
  if(gameCache&&now>=gameCache.at&&now-gameCache.at<3600000)return gameCache.games;
  const response=await fetcher('https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv',
    {signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw Error('NFL game schedule unavailable.');
  const games=parseCompletedGames(await response.text());
  if(!games.length)throw Error('NFL game schedule empty.');
  gameCache={at:now,games};return games;
}
async function contextFor(league,now=Date.now()){
  const leagueId=String(league?.league_id??'');
  if(!/^\d{10,25}$/.test(leagueId)||!league?.scoring_settings||
    !Number.isInteger(Number(league.season)))throw Error('Sleeper league context unavailable.');
  const scoring=league.scoring_settings,season=Number(league.season),
    created=new Date(now).toISOString();
  return {id:'market-projection-context-v1/'+leagueId+'/'+season+'/'+hash(scoring)+'/'+crypto.randomUUID(),
    kind:'market-projection-context',season,created,kickoff:created,leagueId,
    leagueName:league.name??'Sleeper league',scoring};
}
async function ensureContext(db,context){
  const latest=await db.prepare("SELECT payload FROM forecast_archive WHERE kind='market-projection-context'"+
    " AND season=? AND json_extract(payload,'$.leagueId')=? ORDER BY rowid DESC LIMIT 1")
    .bind(context.season,context.leagueId).first();
  if(latest&&hash(JSON.parse(latest.payload).scoring)===hash(context.scoring))return false;
  await archiveInsert(db,context).run();
  return true;
}
export async function registerProjectionLeague(request,env){
  if(!env.DB)return Response.json({error:'Accuracy archive unavailable.'},{status:503});
  if(request.method!=='POST')return Response.json({error:'POST required.'},{status:405});
  const origin=request.headers.get('origin');
  if(origin&&origin!==new URL(request.url).origin)return Response.json({error:'Same-origin request required.'},{status:403});
  const raw=await request.text();
  if(raw.length>100)return Response.json({error:'Invalid league selection.'},{status:400});
  let leagueId;
  try{leagueId=String(JSON.parse(raw).leagueId??'');}catch{return Response.json({error:'Invalid JSON.'},{status:400});}
  if(!/^\d{10,25}$/.test(leagueId))return Response.json({error:'Invalid Sleeper league ID.'},{status:400});
  const league=await sleeper('league/'+leagueId);
  if(String(league?.league_id)!==leagueId)return Response.json({error:'Sleeper league not found.'},{status:404});
  const context=await contextFor(league);
  const existing=await env.DB.prepare("SELECT id FROM forecast_archive WHERE kind='market-projection-context'"+
    " AND season=? AND json_extract(payload,'$.leagueId')=? LIMIT 1")
    .bind(context.season,leagueId).first();
  if(!existing){
    const occupied=await env.DB.prepare("SELECT COUNT(DISTINCT json_extract(payload,'$.leagueId')) AS n"+
      " FROM forecast_archive WHERE kind='market-projection-context' AND season=?")
      .bind(context.season).first();
    if(Number(occupied?.n??0)>=trackingCapacity)return Response.json({
      error:'Projection tracking capacity is full; this league was not registered.'},{status:503});
  }
  await ensureContext(env.DB,context);
  return Response.json({status:'registered',leagueId,season:context.season});
}
async function activeContexts(db,season){
  const {results}=await db.prepare(
    "SELECT payload FROM (SELECT payload,ROW_NUMBER() OVER ("+
    " PARTITION BY json_extract(payload,'$.leagueId') ORDER BY rowid DESC) AS row_number"+
    " FROM forecast_archive WHERE kind='market-projection-context' AND season=?)"+
    " WHERE row_number=1 LIMIT 50")
    .bind(season).all();
  return results.map(row=>JSON.parse(row.payload));
}
export async function unseenSourceRows(db,rows,sourceCapturedAt){
  if(!rows.length||!sourceCapturedAt)return rows;
  const {results}=await db.prepare(
    "SELECT json_extract(payload,'$.leagueId') AS leagueId,"+
    " json_extract(payload,'$.gameId') AS gameId,"+
    " json_extract(payload,'$.playerId') AS playerId,"+
    " json_extract(payload,'$.sourceCapturedAt') AS sourceCapturedAt"+
    " FROM forecast_archive WHERE kind='market-player-prediction' AND created>=?")
    .bind(sourceCapturedAt).all();
  const key=row=>[row.leagueId,row.gameId,row.playerId,row.sourceCapturedAt].join('/');
  const seen=new Set(results.map(key));
  return rows.filter(row=>!seen.has(key(row)));
}
export async function captureProjectionSnapshots(env,{now=Date.now(),fetcher=fetch,clock=Date.now}={}){
  if(!env.DB)return {status:'unavailable',written:0};
  const games=await gameSchedule(fetcher,now);
  const upcoming=games.filter(g=>!g.final&&Date.parse(g.kickoff)>now&&
    Date.parse(g.kickoff)<now+8*86400000);
  if(!upcoming.length)return {status:'no-upcoming-games',written:0};
  // The sample league is a valid league context, never a substitute for visitor leagues.
  try{const sample=await contextFor(await leagueContext(),now);
    await ensureContext(env.DB,sample);}catch{ /* Registered visitor leagues still capture. */ }
  const contexts=await activeContexts(env.DB,upcoming[0].season);
  if(!contexts.length)return {status:'no-registered-leagues',written:0};
  const response=await marketConsensusAPI(new Request('https://rivalryff.win/api/market-consensus?asOf='+
    encodeURIComponent(new Date(now).toISOString())),env);
  if(!response.ok)return {status:'market-unavailable',written:0};
  const data=await response.json();
  if(!['current','partial'].includes(data.feed?.status)||!data.feed?.lastCapture||
    now-Date.parse(data.feed.lastCapture)>15*60000)return {status:'market-stale',written:0};
  const evaluatedAt=new Date(Math.max(now,clock())).toISOString();
  const rows=predictionRows({markets:data.markets,contexts,games:upcoming,
    capturedAt:evaluatedAt,sourceCapturedAt:data.feed.lastCapture});
  const unseen=await unseenSourceRows(env.DB,rows,data.feed.lastCapture);
  return {status:'ok',written:await insertBatch(env.DB,unseen),eligible:rows.length,
    leagues:contexts.length,capturedAt:data.feed.lastCapture};
}
export async function runProjectionCapture(env,options={}){
  const now=options.now??Date.now(),created=new Date(now).toISOString();
  let result;
  try{result=await captureProjectionSnapshots(env,{...options,now});}
  catch(error){result={status:'error',written:0,reason:String(error?.message??error).slice(0,300)};}
  if(env.DB){
    const state={id:'market-projection-capture-state-v1/'+created+'/'+crypto.randomUUID(),
      kind:'market-projection-capture-state',season:new Date(now).getUTCFullYear(),
      created,kickoff:created,...result};
    await archiveInsert(env.DB,state).run();
  }
  return result;
}
async function sleeperWeek(season,week,cache){
  const key=season+'/'+week;
  if(!cache.has(key))cache.set(key,sleeper('stats/nfl/regular/'+key));
  return cache.get(key);
}
async function priorBaseline(row,cache){
  const scores=[];
  for(let week=row.week-1;week>=1&&scores.length<3;week--){
    const weekly=await sleeperWeek(row.season,week,cache),stat=weekly?.[row.playerId];
    if(!(stat?.gp>0||stat?.gms_active>0)||
      ![...stats,'pts_ppr','pts_half_ppr','pts_std'].some(key=>finite(stat[key])))continue;
    const points=actualCorePoints(stat,row.scoring,row.position,row.includedStats);
    if(finite(points))scores.push(points);
  }
  return scores.length?scores.reduce((a,b)=>a+b,0)/scores.length:null;
}
export async function evaluateProjectionResults(env,{now=Date.now(),fetcher=fetch}={}){
  if(!env.DB)return {status:'unavailable',written:0};
  const games=await gameSchedule(fetcher,now),byId=new Map(games.map(g=>[g.gameId,g]));
  const cutoff=new Date(now-8*3600000).toISOString();
  const pendingWhere=" FROM forecast_archive p WHERE p.kind='market-player-prediction' AND p.kickoff<?"+
    " AND NOT EXISTS (SELECT 1 FROM forecast_archive r WHERE r.id='market-result-v1/'||p.id)";
  const pending=await env.DB.prepare('SELECT COUNT(*) AS n'+pendingWhere).bind(cutoff).first();
  const offset=evaluationOffset(Number(pending?.n??0),now);
  const {results}=await env.DB.prepare(
    'SELECT p.payload'+pendingWhere+' ORDER BY p.kickoff DESC,p.created DESC LIMIT 500 OFFSET ?')
    .bind(cutoff,offset).all();
  const cache=new Map(),grades=[];
  for(const item of results){
    const prediction=JSON.parse(item.payload),game=byId.get(prediction.gameId);
    if(!eligibleGame(game,now))continue;
    const weekly=await sleeperWeek(prediction.season,prediction.week,cache);
    const stats=weekly?.[prediction.playerId];
    const baseline=await priorBaseline(prediction,cache);
    const result=gradePrediction(prediction,stats,game,new Date(now).toISOString(),{baselinePoints:baseline});
    if(result)grades.push(result);
  }
  return {status:'ok',checked:results.length,eligible:grades.length,
    written:await insertBatch(env.DB,grades)};
}
export function evaluationOffset(pending,now){
  if(!Number.isFinite(pending)||pending<=500)return 0;
  return (Math.floor(now/3600000)%Math.ceil(pending/500))*500;
}
export async function marketProjectionSnapshotsAPI(request,env,{now=Date.now()}={}){
  if(!env.DB)return Response.json({status:'unavailable',reason:'database-unbound',snapshots:[]},{status:503});
  const params=new URL(request.url).searchParams;
  const leagueId=params.get('leagueId'),season=Number(params.get('season')),week=Number(params.get('week'));
  if(!/^\d{10,25}$/.test(String(leagueId??''))||!Number.isInteger(season)||
    season<2000||season>2100||!Number.isInteger(week)||week<1||week>18)
    return Response.json({error:'Invalid league, season, or week.'},{status:400});
  // Prediction IDs begin with league/game. The primary-key range avoids scanning
  // every archived quote and prediction to evaluate JSON predicates.
  const prefix=`market-prediction-v1/${leagueId}/${season}_${week}_`;
  const {results}=await env.DB.prepare(
    "SELECT payload FROM forecast_archive INDEXED BY sqlite_autoindex_forecast_archive_1 WHERE id>=? AND id<?"+
    " AND kind='market-player-prediction' AND season=? AND kickoff>?"+
    " AND created<kickoff AND created<=? ORDER BY created DESC LIMIT 2001")
    .bind(prefix,prefix+'\uffff',season,new Date(now).toISOString(),new Date(now).toISOString()).all();
  const seen=new Map(),snapshots=[];
  for(const item of results.slice(0,2000)){
    const row=JSON.parse(item.payload),key=row.gameId+'/'+row.playerId;
    if(!/^\d+$/.test(String(row.playerId??''))||
      !Number.isFinite(Date.parse(row.sourceCapturedAt))||
      Date.parse(row.sourceCapturedAt)>Date.parse(row.created))continue;
    let snapshot=seen.get(key);
    if(snapshot&&(snapshot.player!==row.player||snapshot.playerTeam!==row.playerTeam||
      snapshot.kickoff!==row.kickoff))continue;
    if(!snapshot){
      snapshot={gameId:row.gameId,playerId:row.playerId,player:row.player,
      position:row.position,playerTeam:row.playerTeam,home:row.home,away:row.away,
      kickoff:row.kickoff,created:row.created,sourceCapturedAt:row.sourceCapturedAt,
      providerObservedAt:row.providerObservedAt,model:row.model,
      coreStatus:row.coreStatus,fullStatus:row.fullStatus,
      expected:{},expectedCaptures:{}};
      seen.set(key,snapshot);snapshots.push(snapshot);
    }
    for(const [stat,value] of Object.entries(row.expected??{})){
      if(stats.includes(stat)&&finite(value)&&value>=0&&!Object.hasOwn(snapshot.expected,stat)){
        snapshot.expected[stat]=value;
        snapshot.expectedCaptures[stat]=row.created;
      }
    }
  }
  return Response.json({status:'available',leagueId,season,week,
    truncated:results.length>2000,snapshots},{headers:{'cache-control':'public, max-age=120'}});
}
export async function cachedMarketProjectionSnapshotsAPI(request,env,{cache=globalThis.caches?.default,now=Date.now()}={}){
  if(!cache)return marketProjectionSnapshotsAPI(request,env,{now});
  const url=new URL(request.url);
  // Retry parameters and browser cache directives must not create distinct keys.
  url.searchParams.delete('retry');
  const fresh=new Request(url.toString()+'&archiveCache=fresh');
  const fallback=new Request(url.toString()+'&archiveCache=fallback');
  const hit=await cache.match(fresh);
  if(hit)return hit;
  try{
    const response=await marketProjectionSnapshotsAPI(request,env,{now});
    if(response.ok){
      const short=new Response(response.clone().body,response);
      short.headers.set('cache-control','public, max-age=600');
      const long=new Response(response.clone().body,response);
      long.headers.set('cache-control','public, max-age=172800');
      await Promise.all([cache.put(fresh,short),cache.put(fallback,long)]);
    }
    return response;
  }catch(error){
    const last=await cache.match(fallback);
    if(last)return last;
    throw error;
  }
}
export async function projectionAccuracyAPI(request,env){
  if(!env.DB)return Response.json({status:'unavailable',reason:'Accuracy archive unavailable.'},{status:503});
  const leagueId=new URL(request.url).searchParams.get('leagueId');
  if(!/^\d{10,25}$/.test(String(leagueId??'')))return Response.json({error:'Invalid league ID.'},{status:400});
  const {results}=await env.DB.prepare(
    "SELECT payload FROM (SELECT payload,created,ROW_NUMBER() OVER ("+
    " PARTITION BY json_extract(payload,'$.gameId'),json_extract(payload,'$.playerId')"+
    " ORDER BY json_extract(payload,'$.predictionCreated') DESC,id DESC) AS row_number"+
    " FROM forecast_archive WHERE kind='market-player-result'"+
    " AND json_extract(payload,'$.leagueId')=?) WHERE row_number=1 ORDER BY created DESC LIMIT 5001")
    .bind(leagueId).all();
  const all=results.slice(0,5000).map(r=>JSON.parse(r.payload));
  const summary=accuracySummary(all);
  const graded=await env.DB.prepare("SELECT COUNT(*) AS n FROM forecast_archive WHERE kind='market-player-result'"+
    " AND json_extract(payload,'$.leagueId')=?").bind(leagueId).first();
  const predictions=await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM forecast_archive WHERE kind='market-player-prediction'"+
    " AND json_extract(payload,'$.leagueId')=?").bind(leagueId).first();
  return Response.json({status:summary.overall.n?'available':'awaiting-results',leagueId,
    predictionSnapshots:Number(predictions?.n??0),gradedSnapshots:Number(graded?.n??0),
    distinctGradedPlayers:summary.overall.n,truncated:results.length>5000,
    summary,recent:all.slice(0,50).map(r=>({season:r.season,week:r.week,position:r.position,
      playerId:r.playerId,player:r.player,gameId:r.gameId,
      projected:r.projectedCorePoints,actual:r.actualCorePoints,
      error:r.signedError,baseline:r.baselinePoints,predictionCreated:r.predictionCreated}))},
    {headers:{'cache-control':'public, max-age=120'}});
}
