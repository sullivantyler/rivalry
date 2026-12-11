import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {scoreKdst} from '../dist/kdst-scoring.js';

const sameName=(a,b)=>String(a||'').toLowerCase().replace(/[^a-z]/g,'')===String(b||'').toLowerCase().replace(/[^a-z]/g,'');
test('individual kicker attribution distinguishes team PATs by other players',async()=>{
  const league=JSON.parse(await readFile('dist/data/initial.json','utf8'));
  const kicking=JSON.parse(await readFile('data/kdst-player-kicking-2026.json','utf8'));
  const settings=league.league.scoring_settings;
  const player=Object.entries(league.players).find(([,p])=>p.full_name==='Blake Grupe')?.[0];
  const game=kicking.games.find(row=>row.gameId==='2026_06_ARI_LA'&&sameName(row.name,'Blake Grupe'));
  const other=kicking.games.find(row=>row.gameId==='2026_06_ARI_LA'&&row.name==='Ethan Evans');
  assert.ok(player&&game&&other);
  assert.equal(scoreKdst(game.stats,settings,'K').points,4);
  assert.equal(other.stats.pat_made,1);
  const actual=league.weeks[5].flatMap(matchup=>matchup.players_points?.[player]!==undefined?[matchup.players_points[player]]:[]);
  assert.deepEqual(actual,[4]);
});

test('matched individual kicker games reconcile with actual Sleeper starter scores',async()=>{
  const league=JSON.parse(await readFile('dist/data/initial.json','utf8'));
  const kicking=JSON.parse(await readFile('data/kdst-player-kicking-2026.json','utf8'));
  const byWeekTeam=new Map();
  for(const row of kicking.games){const key=`${row.week}:${row.team}`;if(!byWeekTeam.has(key))byWeekTeam.set(key,[]);byWeekTeam.get(key).push(row);}
  let matched=0,errors=[];
  for(let i=0;i<11;i++)for(const matchup of league.weeks[i])for(const id of matchup.starters||[]){
    const player=league.players[id],actual=matchup.players_points?.[id];
    if(player?.position!=='K'||!Number.isFinite(actual))continue;
    const team=({LAR:'LA',JAC:'JAX',WSH:'WAS'})[player.team]||player.team;
    const candidates=(byWeekTeam.get(`${i+1}:${team}`)||[]).filter(row=>sameName(row.name,player.full_name));
    if(candidates.length!==1)continue;
    matched++;
    errors.push(Math.abs(scoreKdst(candidates[0].stats,league.league.scoring_settings,'K').points-actual));
  }
  assert.ok(matched>=100,`Only ${matched} individual kicker games matched`);
  assert.ok(errors.reduce((sum,error)=>sum+error,0)/matched<0.05);
});
