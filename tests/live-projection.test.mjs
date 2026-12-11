import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeNflGames,liveTeamEstimate} from '../dist/live-projection.js';

test('normalizes verified game states and clocks by NFL team',()=>{
 const result=normalizeNflGames({events:[{id:'game-1',date:'2026-12-10T01:20Z',status:{type:{state:'in'},period:2,clock:450},competitions:[{competitors:[{team:{abbreviation:'NYJ'}},{team:{abbreviation:'BUF'}}]}]}]},2026,14,1000);
 assert.equal(result.byTeam.NYJ.state,'in');
 assert.equal(result.byTeam.BUF.elapsed,0.375);
 assert.equal(result.fetchedAt,1000);
});

test('live estimate uses actual points, upcoming projections and only remaining active-game time',()=>{
 const row={points:14,players_points:{active:9,done:5,upcoming:0},starters:['active','done','upcoming']};
 const players={active:{team:'NYJ'},done:{team:'BUF'},upcoming:{team:'MIA'}};
 const projections={active:20,done:18,upcoming:12};
 const games={byTeam:{NYJ:{state:'in',elapsed:.5},BUF:{state:'post'},MIA:{state:'pre'}},fetchedAt:1000};
 const result=liveTeamEstimate(row,players,projections,games,1100);
 assert.equal(result.total,14+(.5*(.5*20+9))+12);
 assert.equal(result.remaining,21.5);
});

test('missing, stale, or invalid game evidence never becomes an estimate',()=>{
 const row={points:4,players_points:{p:4},starters:['p']},players={p:{team:'NYJ'}},projections={p:15};
 assert.equal(liveTeamEstimate(row,players,projections,{byTeam:{NYJ:{state:'in',elapsed:.25}},fetchedAt:0},181000),null);
 assert.equal(liveTeamEstimate(row,players,projections,{byTeam:{},fetchedAt:1000},1100),null);
 assert.equal(liveTeamEstimate({...row,players_points:{}},players,projections,{byTeam:{NYJ:{state:'in',elapsed:.25}},fetchedAt:1000},1100),null);
});
