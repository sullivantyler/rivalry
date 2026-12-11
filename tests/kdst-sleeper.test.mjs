import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {officialDefenseStats,applySleeperDefenseStats,scoreSleeperDefenseActual} from '../dist/kdst-sleeper.js';

test('official defensive points and yards override final-score approximations only for matching teams',()=>{
  const games=[{season:2026,week:1,away:'LA',home:'ARI',teams:{LA:{pointsAllowed:27,yardsAllowed:400},ARI:{pointsAllowed:20,yardsAllowed:300}}}];
  const stats=officialDefenseStats({gp:1,pts_allow:20,yds_allow:318,sack:3,int:1,def_td:0});
  const result=applySleeperDefenseStats(games,{'2026:1:LA':{stats}});
  assert.equal(result.matched,1);assert.equal(result.missing,1);
  assert.equal(result.games[0].teams.LA.pointsAllowed,20);
  assert.equal(result.games[0].teams.LA.yardsAllowed,318);
  assert.equal(result.games[0].teams.LA.def_sacks,3);
  assert.equal(result.games[0].teams.ARI.pointsAllowed,20);
  assert.equal(result.games[0].teams.ARI.officialSleeper,undefined);
});
test('Sleeper shutout tier is a verified zero, while absent points remain unavailable',()=>{
  assert.equal(officialDefenseStats({gp:1,pts_allow_0:1,yds_allow:224})?.pts_allow,0);
  assert.equal(officialDefenseStats({gp:1,yds_allow:224}),null);
});

test('official Sleeper defensive scoring matches imported starter results where source rows exist',async()=>{
  const league=JSON.parse(await readFile('dist/data/initial.json','utf8'));
  const source=JSON.parse(await readFile('data/kdst-sleeper-defense.json','utf8'));
  let matched=0,missing=0;
  for(let i=0;i<11;i++)for(const matchup of league.weeks[i])for(const id of matchup.starters||[]){
    const player=league.players[id],actual=matchup.players_points?.[id];
    if(player?.position!=='DEF'||!Number.isFinite(actual))continue;
    const team=({LAR:'LA',JAC:'JAX',WSH:'WAS'})[player.team]||player.team;
    const stats=source.records[`2026:${i+1}:${team}`]?.stats;
    if(!stats){missing++;continue;}
    assert.equal(scoreSleeperDefenseActual(stats,league.league.scoring_settings),actual,`${team} Week ${i+1}`);
    matched++;
  }
  assert.ok(matched>=125,`Only ${matched} DEF scores matched, ${missing} missing`);
});
