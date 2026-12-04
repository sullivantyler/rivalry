import test from 'node:test';
import assert from 'node:assert/strict';
import {renderPlayerMarketProfiles} from '../dist/player-market-ui.js';

const base={playerId:'421',name:'Matthew Stafford',position:'QB',team:'LA',home:'LA',away:'SF',
  kickoff:'2026-12-06T18:00:00Z',sportsbook:[],exchange:[],touchdowns:[],marketCount:2,
  projectedPoints:null,partialPoints:null,projectionStatus:'unavailable',includedStats:[],missingStats:[],unsupportedScoring:[],bonuses:[]};
const esc=s=>String(s);
test('player card shows verified headshot, fallback, opponent, and one grouped profile',()=>{
  const p={...base,sportsbook:[{stat:'pass_yd',status:'partial',consensusLine:249.5,expected:null,bookmakerCount:1,quotes:[],thresholds:[],freshness:'current'},
    {stat:'pass_td',status:'partial',consensusLine:1.5,expected:null,bookmakerCount:1,quotes:[],thresholds:[],freshness:'current'}]};
  const html=renderPlayerMarketProfiles({profiles:[p],rankedCount:0},esc);
  assert.equal((html.match(/data-player-profile/g)??[]).length,1);
  assert.match(html,/sleepercdn\.com\/content\/nfl\/players\/thumb\/421\.jpg/);
  assert.match(html,/San Francisco 49ers/);
  assert.match(html,/249\.5/);
  assert.match(html,/1\.5/);
  assert.match(html,/No complete core projections/);
  assert.doesNotMatch(html,/249\.5 fantasy points/);
});
test('complete rankings precede separate partial market browsing',()=>{
  const complete={...base,playerId:'1',name:'Projected QB',projectedPoints:25,partialPoints:25,
    projectionStatus:'complete',includedStats:['pass_yd'],marketCount:1};
  const partial={...base,playerId:'2',name:'Observed QB',partialPoints:8,projectionStatus:'partial',marketCount:1};
  const html=renderPlayerMarketProfiles({profiles:[complete,partial],rankedCount:1},esc);
  assert.ok(html.indexOf('Projected QB')<html.indexOf('Observed QB'));
  assert.match(html,/Core market projections/);
  assert.match(html,/Market observations/);
  assert.match(html,/25\.0 core pts/);
  assert.match(html,/8\.0 covered pts/);
});
test('core ranking labels omitted league rules and keeps full projection unavailable',()=>{
  const p={...base,coreProjectedPoints:15.4,coreProjectionStatus:'complete',
    projectedPoints:null,partialPoints:15.4,projectionStatus:'partial',
    includedStats:['rec_yd','rec','rec_td'],missingStats:[],
    unsupportedScoring:['fum_lost'],coreOmittedScoring:['fum_lost']};
  const html=renderPlayerMarketProfiles({profiles:[p],rankedCount:1},esc);
  assert.match(html,/15\.4 core pts/);
  assert.match(html,/Core market projections/);
  assert.match(html,/Full league projection unavailable/);
  assert.match(html,/fum_lost/);
});
test('Sleeper Rams alias resolves the actual opponent instead of the Rams',()=>{
  const html=renderPlayerMarketProfiles({profiles:[{...base,team:'LAR',home:'KC',away:'LA'}]},esc);
  assert.match(html,/Los Angeles Rams<\/span> · vs Kansas City Chiefs/);
  assert.doesNotMatch(html,/vs Los Angeles Rams/);
});
test('profile keeps evidence in three clear sections with optional technical details',()=>{
  const row={stat:'pass_yd',estimate:225,baseline:210,created:'2026-12-03T12:00:00Z',observations:[],thresholds:[],history:[]};
  const html=renderPlayerMarketProfiles({profiles:[{...base,exchange:[row],missingStats:['pass_td']}]},esc);
  assert.match(html,/Market expectations/);
  assert.match(html,/Prop details/);
  assert.match(html,/Historical observations/);
  assert.match(html,/<details[^>]*><summary>Quote and capture details/);
  assert.equal((html.match(/No points estimate/g)??[]).length,0);
  assert.match(html,/Passing yards/);
});
