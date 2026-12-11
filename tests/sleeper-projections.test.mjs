import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeSleeperProjections} from '../dist/sleeper-projections.js';

const row=(id,points,extra={})=>({season:'2026',week:14,player_id:id,category:'proj',stats:{pts_ppr:points,pts_half_ppr:points-1,pts_std:points-2,gp:1},player:{injury_status:null},updated_at:123,...extra});
test('Sleeper projections retain zero and exclude wrong weeks, missing values, and confirmed out players',()=>{
 const result=normalizeSleeperProjections([row('1',17),row('2',0),row('3',20,{week:13}),row('4',22,{player:{injury_status:'Out'}}),row('5',null)],2026,14,{rec:1});
 assert.deepEqual(result.points,{'1':17,'2':0});
 assert.equal(result.label,'Sleeper PPR');
});
test('nonstandard reception scoring stays unavailable rather than masquerading as league scoring',()=>{
 const result=normalizeSleeperProjections([row('1',17)],2026,14,{rec:1.25});
 assert.deepEqual(result.points,{});
 assert.match(result.reason,/nonstandard/);
});
