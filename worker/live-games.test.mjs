import test from 'node:test';
import assert from 'node:assert/strict';
import {nflGamesAPI} from './live-games.js';

test('game status proxy validates week and returns only the fields needed by live projections',async()=>{
 let calls=0;
 const fetcher=async url=>{calls++;assert.match(url,/week=14/);return Response.json({events:[{id:'1',date:'2026-12-10T20:00Z',status:{type:{state:'in'},period:2,clock:600},competitions:[{competitors:[{team:{abbreviation:'NYJ',name:'Jets'}},{team:{abbreviation:'BUF',name:'Bills'}}]}],unused:'omit'}]})};
 const response=await nflGamesAPI(new Request('https://rivalryff.win/api/nfl-games?season=2026&week=14'),null,fetcher);
 assert.equal(response.status,200);assert.equal(calls,1);
 const body=await response.json();assert.equal(body.events[0].status.type.state,'in');assert.equal(body.events[0].competitions[0].competitors[0].team.abbreviation,'NYJ');assert.equal(body.events[0].unused,undefined);
 const invalid=await nflGamesAPI(new Request('https://rivalryff.win/api/nfl-games?season=2026&week=99'),null,fetcher);
 assert.equal(invalid.status,400);assert.equal(calls,1);
});
