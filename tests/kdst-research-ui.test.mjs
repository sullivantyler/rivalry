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
