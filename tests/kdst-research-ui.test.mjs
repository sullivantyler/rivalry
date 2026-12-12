import test from 'node:test';
import assert from 'node:assert/strict';
import {renderKdstResearch} from '../dist/kdst-research-ui.js';
const stats={def_sacks:2,fg_made_40_49:1};
const artifact={generatedAt:'2026-12-11T00:00:00Z',projections:[
 {gameId:'g1',team:'CLE',opponent:'SF',season:2026,week:15,date:'2026-12-20',time:'13:00',stats},
 {gameId:'g1',team:'SF',opponent:'CLE',season:2026,week:15,date:'2026-12-20',time:'13:00',stats}
],residuals:[{def_sacks:0,fg_made_40_49:0}]};
const data={league:{season:'2026',scoring_settings:{sack:2,fgm_40_49:4},settings:{playoff_week_start:15}},rosters:[{roster_id:4,players:['CLE']}],players:{CLE:{position:'DEF',team:'CLE'}}};
test('research page has personalized plan, future week controls, and all defense placeholders',()=>{
 const html=renderKdstResearch({artifact,data,week:15,currentWeek:15,selected:4,esc:String});
 assert.match(html,/Keep your current roster/);
 assert.match(html,/Cleveland Browns/);
 assert.match(html,/Arizona Cardinals/);
 assert.match(html,/No game forecast/);
 assert.match(html,/kdst-range-start/);
 assert.match(html,/Model performance/);
});
test('unrelated season cannot receive model projections',()=>{
 const html=renderKdstResearch({artifact,data:{...data,league:{...data.league,season:'2025'}},week:15,currentWeek:15,selected:4,esc:String});
 assert.match(html,/No current-season model artifact/);
});
test('current-week Sleeper points stay separate from supported RIVALRY points',()=>{
 const html=renderKdstResearch({artifact,data,week:15,currentWeek:15,selected:4,sleeperPack:{points:{CLE:8.8}},esc:String});
 assert.match(html,/Sleeper 8.8 · standard/);
 const future=renderKdstResearch({artifact,data,week:15,currentWeek:14,selected:4,sleeperPack:{points:{CLE:8.8}},esc:String});
 assert.doesNotMatch(future,/Sleeper 8.8/);
});
test('dated depth-chart kicker identity is labeled separately from team opportunity',()=>{
 const withDepth={...artifact,kickerDepth:{capturedAt:'2026-12-11T17:01:01Z',starters:[{team:'SF',name:'Eddy Pineiro',gsisId:'00-003',espnId:'123'}]}};
 const html=renderKdstResearch({artifact:withDepth,data,week:15,currentWeek:15,selected:4,esc:String});
 assert.match(html,/Depth chart: Eddy Pineiro/);
 assert.match(html,/Team field-goal and extra-point opportunities/);
 assert.match(html,/does not confirm game-day active status/);
});

test('experimental estimates appear only for matching scoring rules and archived week',()=>{
 const withLeague={...data,league:{...data.league,league_id:'league-1'}};
 const settings=withLeague.league.scoring_settings;
 const signature=JSON.stringify(Object.entries(settings).sort(([a],[b])=>a.localeCompare(b)));
 const experimental={season:2026,week:15,capturedAt:'2026-12-19T12:00:00Z',
  scoring:{settings,signature},marketGamesUsed:0,weatherInputsUsed:false,
  historicalValidation:{season:2026,scoringLeague:'Archived Sleeper scoring rules',positions:{DEF:{sampleN:10,
   joint:{n:10,mae:5.2,rmse:7.1,bias:-.3,crps:4.1,intervals:{'80%':{coverage:.73,meanWidth:14.5}}},
   v1:{n:10,mae:5.7,rmse:7.2,bias:.1,crps:4,intervals:{'80%':{coverage:.84,meanWidth:19}}},
   adaptive:{n:10,mae:5.8,rmse:7.2,bias:0,crps:4.1,intervals:{'80%':{coverage:.82,meanWidth:18}}}},
   KTeam:{sampleN:10,joint:{n:10,mae:3.6,rmse:4.5,bias:-.4,crps:2.6,intervals:{'80%':{coverage:.84,meanWidth:12.5}}},
   v1:{n:10,mae:3.5,rmse:4.4,bias:-.3,crps:2.5,intervals:{'80%':{coverage:.85,meanWidth:12.2}}},
   adaptive:{n:10,mae:3.6,rmse:4.5,bias:-.3,crps:2.6,intervals:{'80%':{coverage:.81,meanWidth:12.5}}}}}},
  records:[{season:2026,week:15,gameId:'g1',team:'CLE',opponent:'SF',kickoff:'2026-12-20T18:00:00Z',
   capturedAt:'2026-12-19T12:00:00Z',modelVersion:'joint-v1',marketUsed:false,
   DEF:{points:8.4,p10:2,p90:16},DEFV1:{points:9.2},KTeam:{points:7.1,p10:1,p90:14},
   DEFAdaptive:{points:9.2,model:'V1 fallback'},KTeamV1:{points:7.8},
   KTeamAdaptive:{points:7.8,model:'V1 fallback'},kicker:{player:'Example Kicker',points:6.9,availability:'depth chart only'}}]};
 const html=renderKdstResearch({artifact,data:withLeague,experimental,archiveStatus:{status:'paused',reason:'D1 quota health check pending.'},week:15,currentWeek:15,selected:4,esc:String});
 assert.match(html,/Experimental model comparison/);
 assert.match(html,/Experimental D\/ST/);
 assert.match(html,/8\.4/);
 assert.match(html,/Example Kicker/);
 assert.match(html,/No timestamped sportsbook game markets were available/);
 assert.match(html,/Individual kicker availability was not verified/);
 assert.match(html,/Gated D\/ST/);
 assert.match(html,/V1 fallback/);
 assert.match(html,/Retrospective model validation/);
 assert.match(html,/2026 holdout/);
 assert.match(html,/Pregame model\/input archiving is paused: D1 quota health check pending/);
 const otherLeagueData={...data,league:{...data.league,scoring_settings:{...data.league.scoring_settings,sack:(data.league.scoring_settings.sack||0)+1}}};
 const otherLeague=renderKdstResearch({artifact,data:otherLeagueData,experimental,week:15,currentWeek:15,selected:4,esc:String});
 assert.match(otherLeague,/Archived scoring rules differ/);
 assert.doesNotMatch(otherLeague,/Experimental D\/ST<\/th><td>9\.2/);
 const futureSnapshot={...experimental,week:16,records:experimental.records.map(row=>({...row,week:16}))};
 const otherWeek=renderKdstResearch({artifact,data:withLeague,experimental:futureSnapshot,week:15,currentWeek:15,selected:4,esc:String});
 assert.doesNotMatch(otherWeek,/Experimental model comparison/);
});
