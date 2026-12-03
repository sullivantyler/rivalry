import test from "node:test";
import assert from "node:assert/strict";
import { powerEvidence } from "../dist/power.js";
import { analyze } from '../dist/analytics.js';
const teams = [
  {
    id: 1,
    games: [
      { week: 1, expected: 1, points: 150, result: 1 },
      { week: 2, expected: 1, points: 140, result: 1 },
    ],
  },
  {
    id: 2,
    games: [
      { week: 1, expected: 0, points: 100, result: 0 },
      { week: 2, expected: 0, points: 90, result: 0 },
    ],
  },
];
test("consistently dominant team retains rank one in every bootstrap", () => {
  const r = powerEvidence(teams, 200);
  assert.equal(r[0].rank, 1);
  assert.equal(r[0].rankLow, 1);
  assert.equal(r[0].rankHigh, 1);
  assert.equal(r[0].top, 1);
});
test("power evidence is seeded and independent of wins as input", () => {
  const a = powerEvidence(teams, 200);
  assert.deepEqual(
    a,
    powerEvidence(
      teams.map((t) => ({ ...t, wins: 999 })),
      200,
    ),
  );
});
test("zero completed weeks never creates evidence", () =>
  assert.deepEqual(powerEvidence([{ id: 1, games: [] }]), []));
test('unchanged tied teams cannot gain rank from ID-based ordering',()=>{const tied=[1,2].map(id=>({id,games:[{week:1,expected:.5,points:100,result:.5},{week:2,expected:.5,points:100,result:.5}]}));for(const r of powerEvidence(tied,100)){assert.equal(r.rank,1);assert.equal(r.previous,1);assert.equal(r.movement,0)}});
test('identical tied evidence keeps the rank band at the displayed tied rank',()=>{
  const tied=[1,2].map(id=>({id,games:[{week:1,expected:.5,points:100,result:.5},{week:2,expected:.5,points:100,result:.5}]}));
  for(const row of powerEvidence(tied,100)){
    assert.equal(row.rankLow,1);
    assert.equal(row.rankHigh,1);
    assert.equal(row.top,0);
  }
});
test('recent form compares last three scores to earlier scores without changing season rank',()=>{
  const rows=powerEvidence([
    {id:1,games:[90,90,90,130,140,150].map((points,i)=>({week:i+1,points,expected:.5,result:0}))},
    {id:2,games:[110,110,110,80,80,80].map((points,i)=>({week:i+1,points,expected:.5,result:1}))},
  ],100);
  assert.equal(rows[0].rank,1);
  assert.equal(rows[0].recent,140);
  assert.equal(rows[0].earlier,90);
  assert.equal(rows[0].recentDelta,50);
});
test('missing, unequal, or misaligned completed games produce no ranking',()=>{
  const base=structuredClone(teams);
  base[0].games[1].points=null;
  assert.deepEqual(powerEvidence(base),[]);
  const short=structuredClone(teams);
  short[0].games.pop();
  assert.deepEqual(powerEvidence(short),[]);
  const shifted=structuredClone(teams);
  shifted[0].games[1].week=3;
  assert.deepEqual(powerEvidence(shifted),[]);
});
test('completed-week all-play outranks a misleading win-loss record',()=>{
  const rosters=[1,2,3,4].map(roster_id=>({roster_id,owner_id:String(roster_id)}));
  const users=rosters.map(r=>({user_id:r.owner_id,display_name:r.owner_id}));
  const week=[
    {roster_id:1,matchup_id:1,points:140},
    {roster_id:2,matchup_id:1,points:150},
    {roster_id:3,matchup_id:2,points:80},
    {roster_id:4,matchup_id:2,points:70},
  ];
  const analyzed=analyze(rosters,users,[week]);
  const evidence=powerEvidence(analyzed,100);
  assert.ok(analyzed.find(t=>t.id===3).wins>analyzed.find(t=>t.id===1).wins);
  assert.ok(evidence.find(r=>r.id===1).rank<evidence.find(r=>r.id===3).rank);
  assert.equal(evidence.find(r=>r.id===1).rating,analyzed.find(t=>t.id===1).ap*100);
});
test('adding a completed week updates rankings; league-specific scores remain independent',()=>{
  const first=[
    {id:1,games:[{week:1,points:150,expected:1,result:0}]},
    {id:2,games:[{week:1,points:90,expected:0,result:1}]},
  ];
  const later=structuredClone(first);
  later[0].games.push({week:2,points:70,expected:0,result:0});
  later[1].games.push({week:2,points:160,expected:1,result:1});
  assert.equal(powerEvidence(first,100)[0].id,1);
  assert.equal(powerEvidence(later,100)[0].rank,1);
  assert.equal(powerEvidence(later,100)[1].rank,1);
  assert.equal(powerEvidence(first,100)[0].rating,100);
  assert.equal(powerEvidence(later,100)[0].rating,50);
  const otherLeague=first.map((t,i)=>({...t,games:[{week:1,points:i?200:50,expected:i?1:0,result:i?0:1}]}));
  assert.equal(powerEvidence(otherLeague,100)[0].id,2);
  assert.equal(powerEvidence(first,100)[0].id,1);
});
test('power uses the selected league’s official overridden scores',()=>{
  const rosters=[1,2].map(roster_id=>({roster_id,owner_id:String(roster_id)}));
  const users=rosters.map(r=>({user_id:r.owner_id}));
  const standard=analyze(rosters,users,[[
    {roster_id:1,matchup_id:1,points:110},
    {roster_id:2,matchup_id:1,points:100},
  ]]);
  const overridden=analyze(rosters,users,[[
    {roster_id:1,matchup_id:1,points:110,custom_points:0},
    {roster_id:2,matchup_id:1,points:100},
  ]]);
  assert.equal(powerEvidence(standard,100)[0].id,1);
  assert.equal(powerEvidence(overridden,100)[0].id,2);
});
