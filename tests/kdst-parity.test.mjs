import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {scoreKdst} from '../dist/kdst-scoring.js';

test('known completed Sleeper starter scores expose scoring coverage',async()=>{
 const league=JSON.parse(await readFile('dist/data/initial.json','utf8'));
 const history=JSON.parse(await readFile('data/kdst-games.json','utf8'));
 const games=new Map(history.games.filter(g=>g.season===Number(league.league.season)).map(g=>[`${g.week}:${g.away}`,g]).concat(history.games.filter(g=>g.season===Number(league.league.season)).map(g=>[`${g.week}:${g.home}`,g])));
 const errors={K:[],DEF:[]};
 for(let i=0;i<Math.min(11,league.weeks.length);i++)for(const matchup of league.weeks[i])for(const id of matchup.starters||[]){
  const player=league.players[id],position=player?.position;
  if(!['K','DEF'].includes(position))continue;
  const team=({LAR:'LA',JAC:'JAX',WSH:'WAS'})[player.team]||player.team;
  const actual=matchup.players_points?.[id],game=games.get(`${i+1}:${team}`);
  if(!Number.isFinite(actual)||!game)continue;
  const result=scoreKdst(game.teams[team],league.league.scoring_settings,position);
  errors[position].push(Math.abs(result.points-actual));
 }
 assert.ok(errors.K.length>=100);assert.ok(errors.DEF.length>=100);
 const mae=values=>values.reduce((sum,value)=>sum+value,0)/values.length;
 assert.ok(mae(errors.K)<0.1,`Kicker parity MAE ${mae(errors.K)}`);
 assert.ok(mae(errors.DEF)<1,`D/ST subtotal parity MAE ${mae(errors.DEF)}`);
});
