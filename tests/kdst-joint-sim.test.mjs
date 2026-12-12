import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {marketGameEnvironment,forecastJointGame,actualFgSourceCounts,outOfRangeCategoryRates} from '../scripts/kdst-joint-sim.mjs';

const game={id:'2026_15_MIN_DAL',season:2026,week:15,home:'DAL',away:'MIN',kickoff:'2026-12-20T18:00:00.000Z'};
function quote(marketType,selection,line,sourceUpdatedAt='2026-12-20T16:00:00.000Z',capturedAt='2026-12-20T16:01:00.000Z',sourceType='bookmaker'){
 return {sourceType,provider:'odds-api',bookmaker:'testbook',eventId:'event-1',home:'Dallas Cowboys',away:'Minnesota Vikings',kickoff:game.kickoff,
   marketType,selection,line,priceDecimal:1.91,sourceUpdatedAt,capturedAt};
}

test('market game environment requires fresh paired total and spread markets',()=>{
 const qs=[quote('totals','Over',47.5),quote('totals','Under',47.5),quote('spreads','Dallas Cowboys',-2.5),quote('spreads','Minnesota Vikings',2.5)];
 const market=marketGameEnvironment(qs,game,{asOf:Date.parse('2026-12-20T16:02:00.000Z')});
 assert.equal(market.total,47.5);assert.equal(market.homePoints,25);assert.equal(market.awayPoints,22.5);
 assert.equal(market.bookmakerCount,1);
});

test('market environment rejects exchanges, stale quotes, post-capture lines and post-kickoff reads',()=>{
 const paired=[quote('totals','Over',47.5),quote('totals','Under',47.5),quote('spreads','Dallas Cowboys',-2.5),quote('spreads','Minnesota Vikings',2.5)];
 assert.equal(marketGameEnvironment(paired.map(q=>({...q,sourceType:'exchange'})),game,{asOf:Date.parse('2026-12-20T16:02:00Z')}),null);
 assert.equal(marketGameEnvironment(paired.map(q=>({...q,sourceUpdatedAt:'2026-12-20T14:00:00Z',capturedAt:'2026-12-20T14:01:00Z'})),game,{asOf:Date.parse('2026-12-20T16:02:00Z')}),null);
 assert.equal(marketGameEnvironment(paired.map(q=>({...q,sourceUpdatedAt:'2026-12-20T16:03:00Z'})),game,{asOf:Date.parse('2026-12-20T16:02:00Z')}),null);
 assert.equal(marketGameEnvironment(paired,game,{asOf:Date.parse(game.kickoff)}),null);
});

const scoring={sack:1,int:2,ff:.5,fum_rec:2,def_td:6,st_td:6,safe:2,pts_allow_0:10,pts_allow_1_6:5,pts_allow_7_13:3,pts_allow_14_20:1,
  pts_allow_21_27:0,pts_allow_28_34:-1,pts_allow_35p:-4,yds_allow_0_100:10,yds_allow_100_199:3,yds_allow_200_299:2,yds_allow_300_349:0,
  yds_allow_350_399:-1,yds_allow_400_449:-3,yds_allow_450_499:-5,yds_allow_500_549:-6,yds_allow_550p:-7,
  fgm_0_19:3,fgm_20_29:3,fgm_30_39:3,fgm_40_49:4,fgm_50_59:5,fgm_60p:6,xpm:1};
function prior(team,opponent,season=2026,week=14){
 const driveSamples=[{id:'1',plays:8,dropbacks:4,sacks:1,interceptions:0,fumblesLost:0,yards:44,deepest:35,result:'Field goal',outcome:'fieldGoal',fourthDowns:[],kicks:[]},
  {id:'2',plays:7,dropbacks:3,sacks:0,interceptions:0,fumblesLost:0,yards:39,deepest:12,result:'Punt',outcome:'punt',fourthDowns:[],kicks:[]}];
 return {gameId:`${season}_${week}_${team}_${opponent}`,season,week,team,opponent,driveCount:2,pointsAllowed:20,yardsAllowed:330,pointsScored:21,
  scoringRangeOutcomes:{entry40:1,entry30:1,entry20:1,touchdown:0,fieldGoal:1,stalled:0},driveSamples,
  qbs:[{playerId:`qb-${team}`,dropbacks:8,sacks:1,attempts:6,interceptions:0}]};
}
const target={id:'2026_15_DAL_MIN',season:2026,week:15,home:'DAL',away:'MIN',kickoff:'2026-12-20T18:00:00Z'};
const baseHistory=[prior('DAL','MIN'),prior('MIN','DAL')];
const basePbp=[prior('DAL','MIN'),prior('MIN','DAL')];

test('joint fantasy simulation is reproducible and future rows cannot leak into a pregame forecast',()=>{
 const args={game:target,history:baseHistory,pbpRows:basePbp,decisions:[],kicks:[],model:null,scoring,kickerIds:{},simulations:30,seed:91};
 const first=forecastJointGame(args),second=forecastJointGame(args);
 assert.deepEqual(first.teams.DAL.DEF.samples,second.teams.DAL.DEF.samples);
 const withFuture=forecastJointGame({...args,history:[...baseHistory,prior('DAL','MIN',2027,1)],pbpRows:[...basePbp,prior('DAL','MIN',2027,1)],
   decisions:[{season:2027,week:1,team:'DAL',opponent:'MIN',yardline100:5,yardsToGo:1,secondsRemaining:1,scoreDiff:30,action:'fieldGoal'}],
   kicks:[{season:2027,week:1,team:'DAL',kind:'FG',distance:50,result:'made'}]});
 assert.deepEqual(first.teams.DAL.DEF.samples,withFuture.teams.DAL.DEF.samples);
 assert.equal(first.teams.DAL.KTeam.samples.length,30);
 assert.equal(first.teams.DAL.KIndividual.samples.length,30);
});

test('fourth downs outside scoring range do not create in-range kicker decisions',()=>{
 const outside={...prior('DAL','MIN'),driveSamples:[
  {id:'1',plays:8,dropbacks:4,sacks:1,interceptions:0,fumblesLost:0,yards:44,deepest:35,result:'Field goal',outcome:'fieldGoal',
   fourthDowns:[{yardline100:55,yardsToGo:2,secondsRemaining:1800,scoreDiff:0,action:'fieldGoal'}],kicks:[]},
  {id:'2',plays:7,dropbacks:3,sacks:0,interceptions:0,fumblesLost:0,yards:39,deepest:12,result:'Punt',outcome:'punt',fourthDowns:[],kicks:[]}
 ]};
 const result=forecastJointGame({game:target,history:[],pbpRows:[outside,{...outside,team:'MIN',opponent:'DAL'}],decisions:[],kicks:[],model:null,scoring,kickerIds:{},simulations:4,seed:3});
 assert.equal(result.teams.DAL.driveModel.fourthDownEventProbabilityInRange,.02);
});

test('missed field goals do not count as made scoring-range field goals',async()=>{
 const data=JSON.parse(await readFile(new URL('../data/kdst-research/pbp-team-games.json',import.meta.url),'utf8'));
 const rows=data.games.flatMap(g=>g.driveSamples.map(d=>({g,d}))).filter(({d})=>/missed field goal/i.test(d.result||''));
 assert.ok(rows.length>0);
 for(const {d} of rows)assert.equal(d.outcome,'other');
 for(const g of data.games){
  const expected=g.driveSamples.filter(d=>Number.isFinite(d.deepest)&&d.deepest<=40&&/field goal/i.test(d.result||'')&&!/miss/i.test(d.result||'')).length;
  assert.equal(g.scoringRangeOutcomes.fieldGoal,expected);
 }
});
test('historical field-goal bias attribution matches kicks to fourth-down and drive evidence',()=>{
 const gameId='2026_15_MIN_DAL';
 const kicks=[
  {gameId,team:'DAL',kind:'FG',driveId:'1',distance:42,result:'made'},
  {gameId,team:'DAL',kind:'FG',driveId:'2',distance:35,result:'missed'},
  {gameId,team:'DAL',kind:'FG',driveId:'3',distance:54,result:'made'},
  {gameId,team:'DAL',kind:'FG',driveId:'missing',distance:44,result:'made'},
  {gameId,team:'DAL',kind:'FG',driveId:'4',distance:30,result:'made',blocked:true},
  {gameId,team:'MIN',kind:'FG',driveId:'1',distance:42,result:'made'}
 ];
 const driveSamples=[
  {id:'1',deepest:32,fourthDowns:[{action:'fieldGoal'}]},
  {id:'2',deepest:28,fourthDowns:[]},
  {id:'3',deepest:53,fourthDowns:[]},
  {id:'4',deepest:24,fourthDowns:[]}
 ];
 assert.deepEqual(actualFgSourceCounts({kicks,driveSamples,gameId,team:'DAL'}),
  {fourthDown:1,scoringRange:1,outsideRange:1,unclassified:1});
});

test('out-of-range scoring mix is conditioned on out-of-range drives',()=>{
 const rates=outOfRangeCategoryRates(
  [{driveSamples:[{deepest:72,outcome:'punt'},{deepest:55,outcome:'fieldGoal'},{deepest:25,outcome:'fieldGoal'}]}],
  [{driveSamples:[{deepest:67,outcome:'punt'},{deepest:60,outcome:'turnover'},{deepest:18,outcome:'touchdown'}]}]
 );
 assert.equal(rates.length,5);
 assert.ok(rates[1]<.4,'field-goal rate should reflect only out-of-range drive examples');
 assert.ok(rates[3]>.4,'out-of-range punts should retain their observed frequency');
 assert.ok(Math.abs(rates.reduce((a,b)=>a+b,0)-1)<1e-12);
});
