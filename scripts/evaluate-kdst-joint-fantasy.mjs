import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {fitKdst,projectKdst,pregameFeatures,residualKdst,targets} from '../dist/kdst-model.js';
import {scoreKdst} from '../dist/kdst-scoring.js';
import {kickoffUtc} from '../dist/kdst-data.js';
import {forecastJointGame,latestKickerIds,marketGameEnvironment,actualKickerStats,actualFgSourceCounts} from './kdst-joint-sim.mjs';
import {adaptiveKdstWalkForward,adaptiveKdstMetrics} from './kdst-adaptive.mjs';

const [gameData,pbp,league,depth]=await Promise.all([
  readFile('data/kdst-games.json','utf8').then(JSON.parse),
  readFile('data/kdst-research/pbp-team-games.json','utf8').then(JSON.parse),
  readFile('dist/data/initial.json','utf8').then(JSON.parse),
  readFile('dist/data/kdst-kickers.json','utf8').then(JSON.parse)
]);
const scoring=league.league.scoring_settings;
const rngFor=seed=>{let a=seed>>>0;return ()=>{a+=0x6D2B79F5;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};};
const avg=xs=>xs.length?xs.reduce((s,x)=>s+x,0)/xs.length:null;
const metric=rows=>{
 const errors=rows.map(r=>r.mean-r.actual),n=errors.length;
 if(!n)return {n:0,mae:null,rmse:null,bias:null,crps:null,intervalScore80:null,intervalCoverage80:null,intervals:{}};
 const abs=errors.reduce((s,x)=>s+Math.abs(x),0)/n,rmse=Math.sqrt(errors.reduce((s,x)=>s+x*x,0)/n),bias=avg(errors);
 const crps=avg(rows.map(r=>{
  const x=[...r.samples].sort((a,b)=>a-b),m=x.length;
  if(!m)return null;
  let first=0,second=0;for(let i=0;i<m;i++){first+=Math.abs(x[i]-r.actual);second+=(2*i-m+1)*x[i];}
  return first/m-second/(m*m);
 }).filter(Number.isFinite));
 const intervals=Object.fromEntries([.5,.8,.9,.95].map(level=>{
  const alpha=1-level,lower=rows.map(row=>quantile(row.samples,alpha/2)),upper=rows.map(row=>quantile(row.samples,1-alpha/2));
  const coverage=rows.filter((row,index)=>finite(lower[index])&&finite(upper[index])&&row.actual>=lower[index]&&row.actual<=upper[index]).length/n;
  const width=avg(lower.map((value,index)=>upper[index]-value).filter(Number.isFinite));
  const score=avg(rows.map((row,index)=>upper[index]-lower[index]+(2/alpha)*Math.max(0,lower[index]-row.actual)+(2/alpha)*Math.max(0,row.actual-upper[index])));
  return [`${Math.round(level*100)}%`,{coverage,meanWidth:width,intervalScore:score}];
 }));
 return {n,mae:abs,rmse,bias,crps,intervalScore80:intervals['80%'].intervalScore,intervalCoverage80:intervals['80%'].coverage,intervals};
};
const quantile=(values,p)=>{const x=[...values].sort((a,b)=>a-b),i=(x.length-1)*p,l=Math.floor(i),h=Math.ceil(i);return x[l]+(x[h]-x[l])*(i-l);};
function summarize(draws){return {mean:avg(draws),p10:quantile(draws,.1),p90:quantile(draws,.9),samples:draws};}
function sampleV1(game,team,model,residuals,position,seed,baseline=false){
 const projection=projectKdst(game,team,gameData.games,model),stats={};
 for(const field of targets){
  const f=pregameFeatures(game,team,field,gameData.games);
  const value=baseline?f?.base:projection.stats[field];
  stats[field]=finite(value)?value:null;
 }
 const random=rngFor(seed),out=[];
 for(let i=0;i<500;i++){
  const residual=residuals[Math.floor(random()*residuals.length)]||{};const sim={};
  for(const field of targets){const mean=stats[field],e=residual[field];sim[field]=finite(mean)&&finite(e)?Math.max(0,Math.round(mean+e)):mean;}
  const result=scoreKdst(sim,scoring,position);if(result.status==='complete')out.push(result.points);
 }
 return out.length?summarize(out):null;
}
const finite=x=>Number.isFinite(x);
function meanRanking(rows){
 let correct=0,total=0;
 for(const group of new Set(rows.map(r=>`${r.season}:${r.week}`))){
  const cohort=rows.filter(r=>`${r.season}:${r.week}`===group);
  for(let i=0;i<cohort.length;i++)for(let j=i+1;j<cohort.length;j++){
   const a=Math.sign(cohort[i].actual-cohort[j].actual),p=Math.sign(cohort[i].mean-cohort[j].mean);
   if(!a||!p)continue;total++;if(a===p)correct++;
  }
 }
 return {pairwiseAccuracy:total?correct/total:null,pairs:total};
}
function weeklyDecision(rows){
 const best={};for(const group of new Set(rows.map(r=>`${r.season}:${r.week}`))){
  const cohort=rows.filter(r=>`${r.season}:${r.week}`===group);if(!cohort.length)continue;
  const top=[...cohort].sort((a,b)=>b.mean-a.mean)[0];best[group]=top.actual;
 }
 return {weeks:Object.keys(best).length,topPickActualMean:avg(Object.values(best))};
}
function actualTeamKStats(kicks,gameId,team){
 const out={fg_made_0_19:0,fg_made_20_29:0,fg_made_30_39:0,fg_made_40_49:0,fg_made_50_59:0,fg_made_60_:0,fg_missed_0_19:0,fg_missed_20_29:0,fg_missed_30_39:0,fg_missed_40_49:0,fg_missed_50_59:0,fg_missed_60_:0,pat_made:0,pat_missed:0};
 const bin=d=>d<20?'0_19':d<30?'20_29':d<40?'30_39':d<50?'40_49':d<60?'50_59':'60_';
 for(const k of kicks){if(k.gameId!==gameId||k.team!==team||k.blocked)continue;
  if(k.kind==='FG'&&finite(k.distance)&&['made','missed'].includes(k.result))out[`fg_${k.result}_${bin(k.distance)}`]++;
  if(k.kind==='PAT'&&['good','failed','made','missed'].includes(k.result))out[k.result==='good'||k.result==='made'?'pat_made':'pat_missed']++;
 }
 return out;
}
function actualPlayerIdBefore(kicks,team,game){
 return kicks.filter(k=>k.team===team&&k.playerId&&(k.season<game.season||k.season===game.season&&k.week<game.week))
  .sort((a,b)=>b.season-a.season||b.week-a.week||String(b.gameId).localeCompare(String(a.gameId)))[0]?.playerId??null;
}
function lineClose(game){
 if(!finite(game.totalLine)||!finite(game.spreadLine))return null;
 return {homePoints:(game.totalLine+game.spreadLine)/2,awayPoints:(game.totalLine-game.spreadLine)/2,
   total:game.totalLine,spread:game.spreadLine,source:'nflverse schedule closing-line fields',closeOnly:true,
   capturedAt:null,eligibility:'closing-line retrospective; no line timestamp and not a deployable early-week quote'};
}
async function readQuoteArchive(){
 const path=process.env.KDST_MARKET_QUOTES_FILE;
 if(path){try{return {quotes:JSON.parse(await readFile(path,'utf8')),status:'local-archive-fixture'};}catch(error){return {quotes:[],status:'file-error: '+error.message};}}
 try{
  const response=await fetch('https://rivalryff.win/api/market-quotes?offset=0',{signal:AbortSignal.timeout(8000)});
  if(!response.ok)return {quotes:[],status:`HTTP ${response.status}`};
  const body=await response.json();return {quotes:body.quotes||[],status:body.feedStatus||body.status||'unknown',nextOffset:body.nextOffset??null};
 }catch(error){return {quotes:[],status:`unreachable: ${error.cause?.code??error.message}`};}
}

const quoteArchive=await readQuoteArchive(),now=Date.now(),actualRows=[],closeRows=[],individualRows=[],kickerDiagnostics=[];
const walkForwardDraws=Math.max(40,Number(process.env.KDST_WALKFORWARD_DRAWS)||120);
const currentSlateDraws=Math.max(100,Number(process.env.KDST_CURRENT_DRAWS)||250);
let walkForwardGamesDone=0;
const actualByGame=new Map(gameData.games.map(g=>[g.id,g]));
const attempts=pbp.kickingAttempts;
for(const season of (process.env.KDST_SKIP_BACKTEST==='1'?[]:[2024,2025,2026])){
 const trainEnd=season-1,model=fitKdst(gameData.games,trainEnd),residuals=residualKdst(gameData.games,model,season-1);
 let targetsForSeason=gameData.games.filter(g=>g.season===season);
 if(process.env.KDST_EVAL_MAX_GAMES)targetsForSeason=targetsForSeason.slice(0,Number(process.env.KDST_EVAL_MAX_GAMES));
 for(const gameRow of targetsForSeason){
  const game={...gameRow,kickoff:new Date(kickoffUtc(gameRow)).toISOString()};
  const seed=Number(String(game.id).replace(/\D/g,'').slice(-8))||game.week*911+season;
  const timedMarket=marketGameEnvironment(quoteArchive.quotes,game,{asOf:Date.parse(game.kickoff)});
  const simulation=forecastJointGame({game,history:gameData.games,pbpRows:pbp.games,decisions:pbp.fourthDownDecisions,
   kicks:attempts,model,scoring,kickerIds:Object.fromEntries([game.home,game.away].map(t=>[t,actualPlayerIdBefore(attempts,t,game)])),
   market:timedMarket,simulations:walkForwardDraws,seed});
  walkForwardGamesDone++;if(walkForwardGamesDone%50===0)console.log(`Walk-forward games simulated: ${walkForwardGamesDone}`);
  const close= lineClose(game);
  const closeSimulation=close&&process.env.KDST_SKIP_CLOSE_LINES!=='1'?forecastJointGame({game,history:gameData.games,pbpRows:pbp.games,decisions:pbp.fourthDownDecisions,
   kicks:attempts,model,scoring,kickerIds:Object.fromEntries([game.home,game.away].map(t=>[t,actualPlayerIdBefore(attempts,t,game)])),
   market:close,simulations:walkForwardDraws,seed}):null;
  const actualGame=actualByGame.get(game.id);if(!actualGame)continue;
  for(const team of [game.home,game.away]){
   const predicted=simulation.teams[team],pbpActual=pbp.games.find(row=>row.gameId===game.id&&row.team===team);
   const actualKicks=actualTeamKStats(attempts,game.id,team),fgBuckets=Object.keys(actualKicks).filter(key=>key.startsWith('fg_'));
   const actualFgAttempts=fgBuckets.reduce((sum,key)=>sum+actualKicks[key],0),actualFgMakes=fgBuckets.filter(key=>key.startsWith('fg_made_')).reduce((sum,key)=>sum+actualKicks[key],0);
   const actualPatAttempts=actualKicks.pat_made+actualKicks.pat_missed;
   const actualFgSources=actualFgSourceCounts({kicks:attempts,driveSamples:pbpActual.driveSamples,gameId:game.id,team});
   const actualFourth=pbp.fourthDownDecisions.filter(row=>row.gameId===game.id&&row.team===team&&Number.isFinite(row.yardline100)&&row.yardline100<=40).length;
   if(predicted&&pbpActual)kickerDiagnostics.push({season,week:game.week,gameId:game.id,team,
    predictedDrives:predicted.driveModel.meanDrives,actualDrives:pbpActual.driveCount,
    predictedRangeEntries:predicted.kicking.meanScoringRangeEntries,actualRangeEntries:pbpActual.scoringRangeOutcomes?.entry40,
    predictedFourthDowns:predicted.kicking.meanFourthDownEvents,actualFourthDowns:actualFourth,
    predictedFgAttempts:predicted.kicking.team?.fgAttempts,actualFgAttempts,
   predictedFgFromFourthDown:predicted.kicking.fgFromFourthDown,
   predictedFgFromScoringRangeOutcome:predicted.kicking.fgFromScoringRangeOutcome,
   predictedFgFromOutsideRangeOutcome:predicted.kicking.fgFromOutsideRangeOutcome,
    actualFgFromFourthDown:actualFgSources.fourthDown,actualFgFromScoringRangeOutcome:actualFgSources.scoringRange,
    actualFgFromOutsideRangeOutcome:actualFgSources.outsideRange,actualFgUnclassified:actualFgSources.unclassified,
    predictedFgMakes:predicted.kicking.team?.fgMakes,actualFgMakes,
    predictedPatAttempts:predicted.kicking.team?.patAttempts,actualPatAttempts,
    predictedKickerPoints:predicted.KTeam?.mean,actualKickerPoints:scoreKdst(actualKicks,scoring,'K').points});
   const actualDef=scoreKdst(actualGame.teams[team],scoring,'DEF');
   const actualKTeam=scoreKdst(actualKicks,scoring,'K');
   if(actualDef.status!=='complete'||actualKTeam.status!=='complete')continue;
   const v1Model=sampleV1(game,team,model,residuals,'DEF',seed+team.charCodeAt(0),false);
   const simple=sampleV1(game,team,model,residuals,'DEF',seed+team.charCodeAt(0),true);
   const result=simulation.teams[team].DEF;
   if(v1Model&&simple&&result){
    const base={season,week:game.week,gameId:game.id,team,actual:actualDef.points};
   actualRows.push({position:'DEF',...base,joint:{mean:result.mean,p10:result.p10,p90:result.p90,samples:result.samples},simple:{...simple,actual:actualDef.points},
      v1:{...v1Model,actual:actualDef.points}});
   }
   const v1K=sampleV1(game,team,model,residuals,'K',seed+team.charCodeAt(0),false);
   const simpleK=sampleV1(game,team,model,residuals,'K',seed+team.charCodeAt(0),true);
   const teamK=simulation.teams[team].KTeam;
   if(v1K&&simpleK&&teamK)actualRows.push({position:'KTeam',season,week:game.week,gameId:game.id,team,actual:actualKTeam.points,
     joint:{mean:teamK.mean,p10:teamK.p10,p90:teamK.p90,samples:teamK.samples},v1:{...v1K,actual:actualKTeam.points},simple:{...simpleK,actual:actualKTeam.points}});
   if(closeSimulation){
    const c=closeSimulation.teams[team].DEF;
    if(c&&v1Model&&simple)closeRows.push({position:'DEF',season,week:game.week,gameId:game.id,team,actual:actualDef.points,
      joint:{mean:c.mean,p10:c.p10,p90:c.p90,samples:c.samples},v1:{...v1Model,actual:actualDef.points},simple:{...simple,actual:actualDef.points}});
    const ck=closeSimulation.teams[team].KTeam;
    if(ck&&v1K&&simpleK)closeRows.push({position:'KTeam',season,week:game.week,gameId:game.id,team,actual:actualKTeam.points,
      joint:{mean:ck.mean,p10:ck.p10,p90:ck.p90,samples:ck.samples},v1:{...v1K,actual:actualKTeam.points},simple:{...simpleK,actual:actualKTeam.points}});
   }
   const lastId=actualPlayerIdBefore(attempts,team,game);
   if(lastId){const actualPlayer=scoreKdst(actualKickerStats(attempts,lastId,game.id),scoring,'K'),p=simulation.teams[team].KIndividual;
    if(actualPlayer.status==='complete'&&p)individualRows.push({season,week:game.week,gameId:game.id,team,playerId:lastId,actual:actualPlayer.points,
      mean:p.mean,p10:p.p10,p90:p.p90,samples:p.samples,identity:'last kicker with a prior attributed kick; historical depth chart/active status unavailable'});}
  }
 }
}

const summarizePosition=(rows,position)=>{
 const selected=rows.filter(r=>r.position===position);
 const make=key=>metric(selected.map(r=>({...r[key],actual:r.actual})));
 return {sampleN:selected.length,jointDrive:make('joint'),v1:make('v1'),simpleBaseline:make('simple'),
  ranking:{jointDrive:meanRanking(selected.map(r=>({season:r.season,week:r.week,team:r.team,actual:r.actual,mean:r.joint.mean}))),
    v1:meanRanking(selected.map(r=>({season:r.season,week:r.week,team:r.team,actual:r.actual,mean:r.v1.mean}))),
    simpleBaseline:meanRanking(selected.map(r=>({season:r.season,week:r.week,team:r.team,actual:r.actual,mean:r.simple.mean})))},
  decisionValue:{jointDrive:weeklyDecision(selected.map(r=>({season:r.season,week:r.week,team:r.team,actual:r.actual,mean:r.joint.mean}))),
    v1:weeklyDecision(selected.map(r=>({season:r.season,week:r.week,team:r.team,actual:r.actual,mean:r.v1.mean}))),
    simpleBaseline:weeklyDecision(selected.map(r=>({season:r.season,week:r.week,team:r.team,actual:r.actual,mean:r.simple.mean})))}};
};
let archivedReport=null;try{archivedReport=await readFile('reports/kdst-joint-fantasy-walkforward.json','utf8').then(JSON.parse);}catch{}
const previousReport=process.env.KDST_SKIP_BACKTEST==='1'?archivedReport:null;
const adaptiveRun=process.env.KDST_SKIP_BACKTEST==='1'?null:adaptiveKdstWalkForward(actualRows,{minRows:80,minValidation:20});
const summarizeAdaptive=rows=>adaptiveKdstMetrics(rows.map(row=>({adaptiveMean:row.adaptiveMean,actual:row.actual,
  p10:row.p10,p90:row.p90,samples:row.samples})));
const adaptiveAccuracy=adaptiveRun?Object.fromEntries(['DEF','KTeam'].map(position=>[position,{
  bySeason:Object.fromEntries([...new Set(adaptiveRun.rows.filter(row=>row.position===position).map(row=>row.season))]
    .sort((a,b)=>a-b).map(season=>[season,summarizeAdaptive(adaptiveRun.rows.filter(row=>row.position===position&&row.season===season))])),
  pooled:summarizeAdaptive(adaptiveRun.rows.filter(row=>row.position===position)),
  adoption:'Research-only candidate; future use requires persisted pregame and graded records.'
}])):previousReport?.adaptiveAccuracy??null;
const adaptiveTrace=adaptiveRun?.trace??previousReport?.adaptiveBlendTrace??[];
const summarizeDiagnostic=rows=>{
 const result=Object.fromEntries(['Drives','RangeEntries','FourthDowns','FgAttempts','FgFromFourthDown','FgFromScoringRangeOutcome',
 'FgFromOutsideRangeOutcome','FgMakes','PatAttempts','KickerPoints'].map(suffix=>{
 const pairs=rows.map(row=>[row['predicted'+suffix],row['actual'+suffix]]).filter(([predicted,actual])=>finite(predicted)&&finite(actual));
 return [suffix.toLowerCase(),{n:pairs.length,predictedMean:pairs.length?avg(pairs.map(row=>row[0])):null,
  actualMean:pairs.length?avg(pairs.map(row=>row[1])):null,
  bias:pairs.length?avg(pairs.map(([predicted,actual])=>predicted-actual)):null}];
 }));
 const unclassified=rows.map(row=>row.actualFgUnclassified).filter(finite);
 result.fieldGoalSourceClassification={n:unclassified.length,unclassifiedAttempts:unclassified.reduce((a,b)=>a+b,0),
  excludedFromSourceComparisons:true};
 return result;
};
const kickerBiasDiagnostics=process.env.KDST_SKIP_BACKTEST==='1'?previousReport?.kickerBiasDiagnostics??null:
 {pooled:summarizeDiagnostic(kickerDiagnostics),bySeason:Object.fromEntries([...new Set(kickerDiagnostics.map(row=>row.season))]
  .sort((a,b)=>a-b).map(season=>[season,summarizeDiagnostic(kickerDiagnostics.filter(row=>row.season===season))]))};
const metricSummaries=previousReport?.fantasyAccuracy??{};if(!previousReport)for(const pos of ['DEF','KTeam'])metricSummaries[pos]={2024:summarizePosition(actualRows.filter(r=>r.season===2024),pos),2025:summarizePosition(actualRows.filter(r=>r.season===2025),pos),2026:summarizePosition(actualRows.filter(r=>r.season===2026),pos),pooled:summarizePosition(actualRows,pos)};
const closeSummaries=previousReport?.closingMarketFantasyAccuracy??(closeRows.length?{}:archivedReport?.closingMarketFantasyAccuracy??{});if(!previousReport&&closeRows.length)for(const pos of ['DEF','KTeam'])closeSummaries[pos]={2024:summarizePosition(closeRows.filter(r=>r.season===2024),pos),2025:summarizePosition(closeRows.filter(r=>r.season===2025),pos),2026:summarizePosition(closeRows.filter(r=>r.season===2026),pos),pooled:summarizePosition(closeRows,pos)};
const individualSummary=previousReport?.kickerIndividualHistorical??{sampleN:individualRows.length,metrics:individualRows.length?metric(individualRows):null,
  note:'Conditional last-kicker identity comparison; not comparable to team-level V1. See limitation.'};
const currentCandidates=gameData.upcoming.filter(g=>g.season===new Date(now).getUTCFullYear()&&!g.final&&kickoffUtc(g)>now);
const currentWeek=currentCandidates.length?Math.min(...currentCandidates.map(game=>game.week)):null;
const current=currentCandidates.filter(game=>game.week===currentWeek);
const currentRows=[];
const currentSeason=current[0]?.season??new Date(now).getUTCFullYear(),currentModel=fitKdst(gameData.games,currentSeason-1),
 currentResiduals=residualKdst(gameData.games,currentModel,currentSeason-1),timedPairs=[];
for(const raw of current){
 const game={...raw,kickoff:new Date(kickoffUtc(raw)).toISOString()};
 const market=marketGameEnvironment(quoteArchive.quotes,game,{asOf:now});
 if(market)timedPairs.push({gameId:game.id,market});
 const ids=latestKickerIds(attempts,depth,game,{asOf:now});
 const forecast=forecastJointGame({game,history:gameData.games,pbpRows:pbp.games,decisions:pbp.fourthDownDecisions,
  kicks:attempts,model:currentModel,scoring,kickerIds:ids,market,simulations:currentSlateDraws,seed:game.week*5003+game.home.charCodeAt(0)});
 const forecastCapturedAt=Date.now();
 for(const team of [game.home,game.away]){
  const row=forecast.teams[team],player=depth.starters.find(x=>x.team===team),scheduleLine={total:game.totalLine,spread:game.spreadLine,
   source:'nflverse schedule fields',timestamp:null,usedAsModelInput:false};
  const seed=game.week*5003+game.home.charCodeAt(0)+team.charCodeAt(0);
  const v1Def=sampleV1(game,team,currentModel,currentResiduals,'DEF',seed,false),v1K=sampleV1(game,team,currentModel,currentResiduals,'K',seed+1,false);
  const gateFor=position=>adaptiveTrace.find(item=>item.week===`${game.season}:${game.week}`&&item.position===position)??null;
  const defGate=gateFor('DEF'),kGate=gateFor('KTeam');
  const gatedEstimate=(gate,base,challenger)=>({points:(1-(gate?.weight??0))*base.mean+(gate?.weight??0)*challenger.mean+(gate?.bias??0),
    status:gate?.status??'insufficient-history',model:gate?.status==='validated'?'validated historical blend':'V1 fallback',
    challengerWeight:gate?.weight??0,validationLower95:gate?.validationImprovement?.lower95??null});
  currentRows.push({season:game.season,week:game.week,gameId:game.id,kickoff:game.kickoff,team,opponent:row.opponent,
    capturedAt:new Date(forecastCapturedAt).toISOString(),capturedBeforeKickoff:Date.parse(game.kickoff)>forecastCapturedAt,
    modelVersion:'kdst-joint-fantasy-drive-v4',marketUsed:forecast.environment.source==='timestamped-market',scheduleLine,
    DEF:{points:row.DEF?.mean,p10:row.DEF?.p10,p90:row.DEF?.p90},
    DEFV1:v1Def?{points:v1Def.mean,p10:v1Def.p10,p90:v1Def.p90}:null,
    DEFAdaptive:v1Def&&row.DEF?gatedEstimate(defGate,v1Def,row.DEF):null,
    KTeam:{points:row.KTeam?.mean,p10:row.KTeam?.p10,p90:row.KTeam?.p90},
    KTeamV1:v1K?{points:v1K.mean,p10:v1K.p10,p90:v1K.p90}:null,
    KTeamAdaptive:v1K&&row.KTeam?gatedEstimate(kGate,v1K,row.KTeam):null,
    K:{player:player?.name??null,gsisId:row.kicker,availability:'current depth-chart starter; game-day active status not verified',
      points:row.KIndividual?.mean,p10:row.KIndividual?.p10,p90:row.KIndividual?.p90,
      expectedStats:row.kicking?.individual,
      conversionEvidence:row.kicker?'distance-adjusted kicker history shrunk to league rates and simulated drive opportunities':'league kicker rates; no verified player identity'},
    driveModel:row.driveModel,
    environment:forecast.environment});
 }
}
const ranking=(key)=>currentRows.filter(r=>finite(r[key]?.points)).sort((a,b)=>b[key].points-a[key].points).map((r,i)=>({rank:i+1,team:r.team,opponent:r.opponent,gameId:r.gameId,kickoff:r.kickoff,...r[key]}));
const report={version:'kdst-joint-fantasy-drive-v4',generatedAt:new Date().toISOString(),source:{pbp:'nflverse play-by-play drive sequences',defenseActual:'Sleeper weekly D/ST scoring stats where available',kickerActual:'nflverse player-attributed kicking attempts',marketArchive:quoteArchive.status},
 evaluationDraws:{walkForward:walkForwardDraws,currentSlate:currentSlateDraws},
 scoring:{leagueName:league.league.name,leagueId:league.league.league_id,season:league.league.season,settings:scoring,source:'bundled Sleeper league snapshot dist/data/initial.json; actual settings, not user-selected request context'},
 evaluation:{cohorts:[2024,2025,2026],target:'complete fantasy points under the saved Sleeper scoring settings; team-level K compares to team total scoring, individual K is separately evaluated conditional on prior kicker identity',chronology:'Base model training ends before each target season. Adaptive blends are tuned and validated only on earlier completed forecast weeks; the target week is held out.',distributionMetrics:['MAE','RMSE','bias','CRPS','50/80/90/95% interval coverage, width and interval score'],comparators:['existing V1 component model plus prior-season residual bootstrap','expanding historical component means plus same prior-season residual bootstrap','gated prior-week V1/challenger blend with past residual calibration'],decisionMetrics:'pairwise weekly ranking accuracy and actual points from the top projected team each week',limitations:['These are retrospective rolling cohorts, not untouched prospective production validation. The adaptive candidate is research-only and is not promoted by this evaluator.','The drive model is a research challenger. It uses empirical drive templates and historical fourth-down behavior; it is not a fully calibrated optimal-policy or play-by-play simulator.','Passing QB identity is inferred from the latest prior team PBP row, not point-in-time starter/active data.','Historical schedule lines have no original timestamps and are closing-line retrospective only.','Observed weather is hindsight and is not substituted for archived pregame forecasts.','Individual kicker historical metrics assume last-attributed kicker remains the forecast player; no historical weekly depth chart archive exists for these backtest folds.']},
 quoteArchive:{status:quoteArchive.status,quotesReturned:quoteArchive.quotes.length,gameMarketsUsed:timedPairs.length,
  currentMarketGameIds:timedPairs.map(x=>x.gameId),timestampRule:'bookmaker only; paired total and spread; exact game identity; source update <= capture < kickoff; no older than 15 minutes; exchange quotes excluded'},
 fantasyAccuracy:metricSummaries,adaptiveAccuracy,adaptiveBlendTrace:adaptiveTrace,kickerBiasDiagnostics,closingMarketFantasyAccuracy:closeSummaries,
 kickerIndividualHistorical:individualSummary,
 currentSlate:{season:currentSeason,week:currentWeek,asOf:new Date(now).toISOString(),status:'research-only; not promoted or served by RIVALRY',remainingGames:current.length,usedTimestampedMarkets:timedPairs.length,
  localPregameForecastRecords:currentRows.filter(r=>r.capturedBeforeKickoff).length,
  archiveForecastsAvailable:0,weatherStatus:'No verified live pregame archive rows were read in this research run.',
  kickerDepthCapturedAt:depth.capturedAt,kickerDepthSource:depth.source,defenseRanking:ranking('DEF'),defenseV1Ranking:ranking('DEFV1'),
  kickerTeamRanking:ranking('KTeam'),kickerTeamV1Ranking:ranking('KTeamV1'),kickerRanking:ranking('K'),records:currentRows}};
await mkdir('reports',{recursive:true});await writeFile('reports/kdst-joint-fantasy-walkforward.json',JSON.stringify(report,null,2));
if(currentWeek)await writeFile(`reports/kdst-week${currentWeek}-rankings.json`,JSON.stringify(report.currentSlate,null,2));
console.log(JSON.stringify({league:report.scoring,quoteArchive:report.quoteArchive,accuracy:Object.fromEntries(Object.entries(metricSummaries).map(([p,s])=>[p,{2025:s[2025].pooled,2026:s[2026].pooled,all:s.pooled}])),adaptiveAccuracy,marketClose:Object.fromEntries(Object.entries(closeSummaries).map(([p,s])=>[p,s.pooled])),individual:report.kickerIndividualHistorical,currentSlate:{season:currentSeason,week:currentWeek,remainingGames:current.length,markets:timedPairs.length,defense:report.currentSlate.defenseRanking.slice(0,8),kicker:report.currentSlate.kickerRanking.slice(0,8)}}));
