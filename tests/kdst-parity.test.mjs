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
  if(position==='DEF')assert.equal(result.status,'complete',`${team} Week ${i+1} must cover active league D/ST rules`);
  errors[position].push(Math.abs(result.points-actual));
 }
 assert.ok(errors.K.length>=100);assert.ok(errors.DEF.length>=100);
 const mae=values=>values.reduce((sum,value)=>sum+value,0)/values.length;
 assert.ok(mae(errors.K)<0.1,`Kicker parity MAE ${mae(errors.K)}`);
  assert.equal(mae(errors.DEF),0,`D/ST parity MAE ${mae(errors.DEF)}`);
});

test('four historical league scoring configurations match actual Sleeper D/ST starter points',async()=>{
 const history=JSON.parse(await readFile('data/kdst-games.json','utf8'));
 const files=['936650176406716416','1048236075111559168','1180222623565312000','initial'];
 let total=0;
 for(const file of files){
  const league=JSON.parse(await readFile(`dist/data/${file}.json`,'utf8'));
  const season=Number(league.league.season);
  const games=new Map(history.games.filter(game=>game.season===season).flatMap(game=>[[`${game.week}:${game.away}`,game],[`${game.week}:${game.home}`,game]]));
  let matched=0;
  for(let week=0;week<Math.min(league.weeks.length,season===2026?11:18);week++)for(const matchup of league.weeks[week])for(const id of matchup.starters||[]){
   const player=league.players[id],actual=matchup.players_points?.[id];
   if(player?.position!=='DEF'||!Number.isFinite(actual))continue;
   const team=({LAR:'LA',JAC:'JAX',WSH:'WAS'})[player.team]||player.team;
   const game=games.get(`${week+1}:${team}`);
   if(!game)continue;
   const result=scoreKdst(game.teams[team],league.league.scoring_settings,'DEF');
   assert.equal(result.status,'complete',`${season} W${week+1} ${team}`);
   assert.equal(result.points,actual,`${season} W${week+1} ${team}`);
   matched++;
  }
  assert.ok(matched>=125,`${season}: only ${matched} DEF starters matched`);
  total+=matched;
 }
 assert.ok(total>=600);
});
