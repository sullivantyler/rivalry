import test from 'node:test';
import assert from 'node:assert/strict';
import {linkedSnapshots, historyCoverage, ownerMeetings} from '../dist/history-data.js';

const season = (id, year, a, b, pointsA, pointsB, extra = {}) => ({
  league: {league_id:id, season:year, settings:{last_scored_leg:1,playoff_week_start:15}},
  rosters:[{roster_id:a,owner_id:'owner-a'},{roster_id:b,owner_id:'owner-b'}],
  weeks:[[{roster_id:a,matchup_id:1,points:pointsA,...extra},
    {roster_id:b,matchup_id:1,points:pointsB}]],
});
const current = season('league-a-2026','2026',1,2,100,110);
const prior = season('league-a-2025','2025',8,3,120,90,{custom_points:0});
const unrelated = season('league-b-2025','2025',1,2,400,0);
const chain = [current.league,prior.league];
const cache = new Map([[current.league.league_id,current],[prior.league.league_id,prior],
  [unrelated.league.league_id,unrelated]]);

test('rivalry meetings follow linked seasons and stable owner IDs despite roster changes',()=>{
  const games=ownerMeetings(chain,cache,'owner-a','owner-b');
  assert.equal(games.length,2);
  assert.deepEqual(games.map(g=>[g.season,g.points,g.against,g.result]),
    [['2026',100,110,0],['2025',0,90,0]]);
});
test('unrelated leagues and duplicate chain entries never enter historical metrics',()=>{
  assert.deepEqual(linkedSnapshots([...chain,prior.league],cache).map(s=>s.league.league_id),
    ['league-a-2026','league-a-2025']);
  assert.equal(ownerMeetings([...chain,prior.league],cache,'owner-a','owner-b').length,2);
  assert.equal(ownerMeetings([unrelated.league],cache,'owner-a','owner-b').length,1);
});
test('missing and mismatched snapshots remain visible as missing coverage',()=>{
  const missing=new Map([[current.league.league_id,current],[prior.league.league_id,unrelated]]);
  assert.deepEqual(historyCoverage(chain,missing),{loaded:1,total:2,missing:[prior.league]});
  assert.equal(ownerMeetings(chain,missing,'owner-a','owner-b').length,1);
});
test('only completed regular-season weeks count',()=>{
  const playoff=season('playoff','2024',5,7,80,70);
  playoff.league.settings.last_scored_leg=2;
  playoff.league.settings.playoff_week_start=2;
  playoff.weeks.push([{roster_id:5,matchup_id:2,points:150},{roster_id:7,matchup_id:2,points:90}]);
  assert.equal(ownerMeetings([playoff.league],new Map([['playoff',playoff]]),'owner-a','owner-b').length,1);
});
test('missing scores are omitted rather than treated as zero',()=>{
  const incomplete=season('missing','2023',1,2,null,90);
  assert.deepEqual(ownerMeetings([incomplete.league],new Map([['missing',incomplete]]),'owner-a','owner-b'),[]);
});
