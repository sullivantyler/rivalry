import test from 'node:test';
import assert from 'node:assert/strict';
import {playerIdsAPI} from './player-ids.js';

test('player id map keeps only espn ids and jersey numbers from the Sleeper directory',async()=>{
 const fetcher=async()=>Response.json({'1':{espn_id:3918298,number:17,full_name:'x'},'2':{espn_id:null,number:5},'3':{full_name:'no ids'}});
 const body=await (await playerIdsAPI(new Request('https://rivalry.test/api/player-ids'),null,fetcher)).json();
 assert.deepEqual(body.players,{'1':[3918298,17],'2':[null,5]});
});
test('player id map reports a Sleeper failure instead of caching it',async()=>{
 await assert.rejects(playerIdsAPI(new Request('https://rivalry.test/api/player-ids'),null,async()=>new Response('no',{status:500})));
});
