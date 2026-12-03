import test from 'node:test';
import assert from 'node:assert/strict';
import {nflWeek,retainWeekSelections,needsLeagueRefresh} from '../dist/week-refresh.js';

const league={season:'2026',settings:{leg:11,last_scored_leg:10}};
const old={league,state:{season:'2026',week:12},weeks:[]};
const next={league:{...league,settings:{...league.settings,last_scored_leg:11}},state:{season:'2026',week:13},weeks:[]};
test('Sleeper NFL state takes precedence over stale league leg in the active season',()=>{
  assert.equal(nflWeek(old),12);
  assert.equal(nflWeek({league:{...league,season:'2025'},state:old.state}),11);
});
test('week transition advances default views but preserves deliberately selected history',()=>{
  assert.deepEqual(retainWeekSelections({previous:old,next,asOf:10,matchWeek:12,matchPinned:false}),{asOf:11,matchWeek:13});
  assert.deepEqual(retainWeekSelections({previous:old,next,asOf:7,matchWeek:6,matchPinned:true}),{asOf:7,matchWeek:6});
});
test('switching leagues resets week selections and a state transition requires refresh',()=>{
  const other={...next,league:{...next.league,league_id:'other'}};
  assert.deepEqual(retainWeekSelections({previous:{...old,league:{...league,league_id:'first'}},next:other,asOf:7,matchWeek:6,matchPinned:true}),{asOf:11,matchWeek:13});
  assert.equal(needsLeagueRefresh(old,{season:'2026',week:13},0,1000),true);
  assert.equal(needsLeagueRefresh(old,{season:'2026',week:12},1000,1100),false);
});
