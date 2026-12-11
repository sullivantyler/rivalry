import test from 'node:test';
import assert from 'node:assert/strict';
import {renderKdstResearch} from '../dist/kdst-research-ui.js';
const stats={def_sacks:2,def_interceptions:1,pointsAllowed:20,fg_made_40_49:1};
const artifact={generatedAt:'2026-12-11T00:00:00Z',projections:[
 {gameId:'g1',team:'CLE',opponent:'SF',season:2026,week:15,date:'2026-12-20',time:'13:00',stats},
 {gameId:'g1',team:'SF',opponent:'CLE',season:2026,week:15,date:'2026-12-20',time:'13:00',stats}
],residuals:[{def_sacks:0,def_interceptions:0,pointsAllowed:0,fg_made_40_49:0}]};
const data={league:{season:'2026',scoring_settings:{sack:2,int:2,pts_allow_14_20:1,fgm_40_49:4},settings:{playoff_week_start:15}},rosters:[{roster_id:4,players:['CLE']}],players:{CLE:{position:'DEF',team:'CLE'},K1:{position:'K',team:'SF',full_name:'Eddy Pineiro'}}};
const actualStats={
  CLE:{gp:1,sack:5,int:2,pts_allow:10,yds_allow:250},
  SF:{gp:1,sack:1,int:0,pts_allow:24,yds_allow:380},
  K1:{gp:1,fgm_40_49:2,xpm:3}
};
test('finished games show actual points, the final score and the pregame projection',()=>{
  const html=renderKdstResearch({artifact,data,week:15,currentWeek:15,selected:4,actualStats,esc:String});
  assert.match(html,/Actual points/);
  assert.match(html,/Projected \d/);
  assert.match(html,/W 24–10/); // CLE scored what SF allowed (24) vs CLE allowed 10
  assert.match(html,/Final/);
});
test('defense actual points use the league scoring rules',()=>{
  const html=renderKdstResearch({artifact,data,week:15,currentWeek:15,selected:4,actualStats,esc:String});
  // 5 sacks*2 + 2 int*2 = 14; pts_allow 10 tier is not in this league's settings
  assert.match(html,/<b[^>]*>14\.0<\/b>/);
});
test('kicker actual points come from the team kicker stat line',()=>{
  const html=renderKdstResearch({artifact,data,week:15,currentWeek:15,selected:4,actualStats,esc:String});
  assert.match(html,/<b[^>]*>8\.0<\/b>/); // 2 FGs of 40-49 at 4 points
});
test('without actual stats the page still shows the projection',()=>{
  const html=renderKdstResearch({artifact,data,week:15,currentWeek:15,selected:4,actualStats:null,esc:String});
  assert.doesNotMatch(html,/Actual points/);
  assert.match(html,/Expected points/);
});
