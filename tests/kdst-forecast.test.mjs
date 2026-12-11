import test from 'node:test';
import assert from 'node:assert/strict';
import {forecastKdst,playoffStrategies} from '../dist/kdst-forecast.js';

test('forecast uses joint held-out outcomes and preserves incomplete scoring status',()=>{
  const projection={stats:{def_sacks:2,pointsAllowed:15}};
  const residuals=[{def_sacks:-1,pointsAllowed:-5},{def_sacks:1,pointsAllowed:6}];
  const result=forecastKdst(projection,residuals,{sack:2,pts_allow_7_13:3,pts_allow_14_20:1,def_pr_yd:1},'DEF');
  assert.equal(result.status,'partial');assert.deepEqual(result.unsupported,['def_pr_yd']);
  assert.equal(result.floor,5.1);assert.equal(result.ceiling,5.9);assert.equal(result.mean,5.5);
});
test('hold, two-unit rotation, and weekly acquisitions are distinct strategies',()=>{
  const rows=[{week:15,team:'A',mean:10},{week:16,team:'A',mean:2},{week:15,team:'B',mean:3},{week:16,team:'B',mean:12},{week:15,team:'C',mean:8},{week:16,team:'C',mean:8}].map(row=>({...row,position:'DEF'}));
  const result=playoffStrategies(rows,[15,16],'DEF');
  assert.deepEqual(result.hold.teams,['C']);assert.equal(result.hold.total,16);
  assert.deepEqual(result.pair.teams,['A','B']);assert.equal(result.pair.total,22);
  assert.deepEqual(result.weeklyBest.map(row=>row.team),['A','B']);
});
test('missing required scoring stats cannot become a ranked zero',()=>{
 const result=forecastKdst({stats:{def_sacks:null}},[{def_sacks:0}],{sack:2},'DEF');
 assert.equal(result.status,'unavailable');assert.equal(result.mean,null);
 assert.match(result.reason,/Missing required source statistics/);
});
