import test from 'node:test';
import assert from 'node:assert/strict';
import {parseNflSchedule, weeklyAvailability} from '../dist/availability.js';
import {projectionPlan} from '../dist/projections.js';
import {rosterReport} from '../dist/league-intelligence.js';
import {projectionView} from '../dist/intelligence-ui.js';
import {renderDraftReview} from '../dist/draft-review-ui.js';

const csv='game_id,season,game_type,week,away_team,home_team\n2026_13_BUF_NE,2026,REG,13,BUF,NE\n2026_13_CIN_CLE,2026,REG,13,CIN,CLE';
const schedule=parseNflSchedule(csv,2026);
test('schedule fixture gives Baltimore a Week 13 bye and distinguishes unknown weeks',()=>{
  assert.equal(weeklyAvailability({team:'BAL',status:'Active'},schedule,13),'bye');
  assert.equal(weeklyAvailability({team:'BUF',status:'Active'},schedule,13),'available');
  assert.equal(weeklyAvailability({team:'BAL',status:'Active'},schedule,14),'unknown');
});
test('current out and inactive players are unavailable even when their team plays',()=>{
  assert.equal(weeklyAvailability({team:'BUF',injury_status:'Out'},schedule,13),'out');
  assert.equal(weeklyAvailability({team:'BUF',status:'Inactive'},schedule,13),'out');
});
test('bye and out players cannot start; missing projection is not zero',()=>{
  const data={league:{roster_positions:['RB'],season:'2026'},nflSchedule:schedule,players:{hill:{position:'RB',team:'BAL',status:'Active'},out:{position:'RB',team:'BUF',injury_status:'Out'},healthy:{position:'RB',team:'NE',status:'Active'}},rosters:[{roster_id:1,players:['hill','out','healthy']}]};
  const result=projectionPlan(data,1,{hill:16.1,out:25,healthy:7},13);
  assert.equal(result.lineup.score,7);
  assert.deepEqual(result.lineup.lineup.map(x=>x.id),['healthy']);
  assert.equal(result.availability.hill,'bye');
  assert.equal(result.availability.out,'out');
  assert.equal(result.effectivePoints.hill,0);
  assert.equal(result.effectivePoints.out,0);
  const withoutInactive=projectionPlan(data,1,{healthy:7},13);
  assert.equal(withoutInactive.lineup.score,7);
  assert.equal(withoutInactive.effectivePoints.hill,0);
  assert.equal(withoutInactive.effectivePoints.out,0);
  assert.equal(projectionPlan(data,1,{hill:16.1,out:25},13).lineup,null);
  assert.equal(projectionPlan(data,1,{hill:16.1,out:25},13).missing.includes('healthy'),true);
  assert.equal(new Set(result.lineup.lineup.map(x=>x.id)).size,result.lineup.lineup.length);
});
test('recent-score roster estimate has zero for a confirmed bye and never starts him',()=>{
  const data={league:{roster_positions:['RB'],season:'2026'},nflSchedule:schedule,players:{hill:{position:'RB',team:'BAL',status:'Active'},healthy:{position:'RB',team:'BUF',status:'Active'}},rosters:[{roster_id:1,players:['hill','healthy']}],weeks:Array.from({length:4},()=>[{roster_id:1,players_points:{hill:16.1,healthy:7},starters:['hill'] }])};
  const row=rosterReport(data,4,undefined,true,13)[0];
  assert.equal(row.players.find(x=>x.id==='hill').points,0);
  assert.equal(row.players.find(x=>x.id==='hill').starting,false);
  assert.equal(row.lineup.lineup[0].id,'healthy');
});
test('missing eligible scoring keeps the recent-score lineup unavailable',()=>{
  const data={league:{roster_positions:['RB']},players:{healthy:{position:'RB',team:'BUF'}},rosters:[{roster_id:1,players:['healthy']}],weeks:[]};
  const row=rosterReport(data,0,undefined,false)[0];
  assert.equal(row.lineup,null);
  assert.equal(row.unobserved,1);
});
test('one unusually high score cannot become a confident roster estimate',()=>{
  const data={league:{roster_positions:['RB']},players:{healthy:{position:'RB',team:'BUF'}},rosters:[{roster_id:1,players:['healthy']}],weeks:[[{roster_id:1,players_points:{healthy:45},starters:['healthy']}]]};
  const row=rosterReport(data,1,undefined,false)[0];
  assert.equal(row.lineup,null);
  assert.equal(row.players[0].points,undefined);
});
test('a projection file from another week cannot appear as a current lineup input',()=>{
  const data={league:{league_id:'1',season:'2026',settings:{last_scored_leg:12}},rosters:[]};
  const pack={league:'1',season:'2026',week:12,points:{a:5},source:'test',at:new Date().toISOString()};
  const html=projectionView(data,pack,1,x=>x,x=>x,x=>x);
  assert.doesNotMatch(html,/data-action="projection-run"/);
  assert.match(html,/Import projections/);
});
test('draft honors remain visible while replay and tendencies are hidden',()=>{
  const html=renderDraftReview({rows:[],entry:{},teams:12,seasons:[],replayPick:1,selected:1,asOf:12,
    panel:(title,body)=>`<section><h2>${title}</h2>${body}</section>`,playerLink:x=>x,managerLink:x=>x,player:x=>x,esc:x=>x,f:x=>x,table:()=>'',options:()=>''});
  assert.match(html,/Draft honors/);
  assert.doesNotMatch(html,/Replay a draft turn|Drafting tendencies/);
});
