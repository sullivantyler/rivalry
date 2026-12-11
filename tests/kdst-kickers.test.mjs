import test from 'node:test';
import assert from 'node:assert/strict';
import {latestKickerDepth,depthKickerForTeam} from '../dist/kdst-kickers.js';

test('newest complete depth snapshot identifies one rank-one kicker per team',()=>{
  const teams=['ARI','ATL','BAL','BUF','CAR','CHI','CIN','CLE','DAL','DEN','DET','GB','HOU','IND','JAC','KC','LAC','LAR','LV','MIA','MIN','NE','NO','NYG','NYJ','PHI','PIT','SEA','SF','TB','TEN','WSH'];
  const csv=['dt,team,player_name,espn_id,gsis_id,pos_abb,pos_rank',...teams.map((team,i)=>`2026-12-11T17:00:00Z,${team},Kicker ${i},${i+100},00-000${i},PK,1`),'2026-12-11T17:00:00Z,ARI,Backup,999,00-999,PK,2','2026-12-11T07:00:00Z,ARI,Old,100,00-100,PK,1'].join('\n');
  const depth=latestKickerDepth(csv);
  assert.equal(depth.starters.length,32);
  assert.equal(depthKickerForTeam(depth,'LAR',Date.parse('2026-12-11T18:00:00Z')).team,'LA');
  assert.equal(depthKickerForTeam(depth,'WAS',Date.parse('2026-12-14T18:00:00Z')).stale,true);
});

test('truncated and duplicate starter snapshots fail closed',()=>{
  assert.throws(()=>latestKickerDepth('dt,team,player_name,espn_id,gsis_id,pos_abb,pos_rank\n2026-12-11T17:00:00Z,ARI,A,1,00-1,PK,1'),/complete snapshot/);
  assert.throws(()=>latestKickerDepth('dt,team,player_name,espn_id,gsis_id,pos_abb,pos_rank\n2026-12-11T17:00:00Z,ARI,A,1,00-1,PK,1\n2026-12-11T07:00:00Z,ARI,B,1,00-1,PK,1'),/32 teams/);
});
