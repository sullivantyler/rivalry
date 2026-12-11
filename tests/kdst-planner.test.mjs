import test from 'node:test';
import assert from 'node:assert/strict';
import {planningWeeks,personalizedKdstPlan} from '../dist/kdst-planner.js';

const row=(team,week,mean,owners=[],position='DEF',date='2026-12-20')=>({team,week,mean,floor:mean-2,ceiling:mean+3,owners:owners.map(rosterId=>({rosterId})),position,date,time:'13:00'});
const now=Date.parse('2026-12-11T15:00:00Z');
test('league playoff configuration and custom planning range use available forecast weeks',()=>{
 const rows=[row('CLE',14,7),row('CLE',15,9),row('CLE',16,10),row('CLE',17,8)];
 assert.deepEqual(planningWeeks({settings:{playoff_week_start:16}},rows,14).selected,[16,17]);
 assert.deepEqual(planningWeeks({settings:{playoff_week_start:16}},rows,14,[15,16]).selected,[15,16]);
});
test('standard bracket end excludes a later regular NFL week by default',()=>{
 const rows=[15,16,17,18].map(week=>row('CLE',week,8));
 const league={settings:{playoff_week_start:15,playoff_teams:6,playoff_round_type:0}};
 assert.deepEqual(planningWeeks(league,rows,14).selected,[15,16,17]);
 assert.deepEqual(planningWeeks(league,rows,14,[16,17,18]).selected,[16,17,18]);
});
test('personalized planner compares owned roster with only unrostered acquisitions',()=>{
 const rows=[row('CLE',15,7,[1]),row('CLE',16,12,[1]),row('SF',15,9,[1]),row('SF',16,5,[1]),row('BAL',15,11),row('BAL',16,11),row('DAL',15,20,[2]),row('DAL',16,20,[2])];
 const plan=personalizedKdstPlan(rows,[15,16],'DEF',1,{now});
 assert.deepEqual(plan.owned,['CLE','SF']);
 assert.deepEqual(plan.free,['BAL']);
 assert.equal(plan.current.total,21);
 assert.equal(plan.addOne.acquire,'BAL');
 assert.equal(plan.addOne.total,23);
 assert.equal(plan.marginalBenchGain,2);
 assert.equal(plan.availableStart.team,'BAL');
});
test('bye gaps and already-started games cannot be treated as usable starts',()=>{
 const rows=[row('CLE',15,8,[1],'DEF','2026-12-10'),row('CLE',16,9,[1]),row('BAL',15,12,[],'DEF','2026-12-10'),row('BAL',16,12)];
 const plan=personalizedKdstPlan(rows,[15,16],'DEF',1,{now});
 assert.equal(plan.currentStart,null);
 assert.equal(plan.availableStart,null);
 assert.equal(plan.current.total,null);
 assert.equal(plan.addOne,null);
 const bye=personalizedKdstPlan([row('CLE',15,8,[1]),row('BAL',16,12)], [15,16],'DEF',1,{now});
 assert.equal(bye.current.total,null);
});
test('kicking and conservative modes stay separate from defense mean',()=>{
 const rows=[row('CLE',15,8,[1]),row('CLE',15,7,[1],'K'),row('BAL',15,9,[],'K')];
 const plan=personalizedKdstPlan(rows,[15],'K',1,{now,mode:'floor'});
 assert.equal(plan.current.total,5);
 assert.equal(plan.addOne.total,7);
});
