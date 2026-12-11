import test from 'node:test';
import assert from 'node:assert/strict';
import {playerIdsAPI,espnIdsFromTable} from './player-ids.js';

const request=new Request('https://rivalry.test/api/player-ids');
const table='mfl_id,sleeper_id,espn_id,name\n1,7523,4360310,"Lawrence, Trevor"\n2,8155,NA,Breece Hall\n3,NA,99,No Sleeper\n';
const router=(sleeper,csv)=>async url=>String(url).includes('sleeper.app')?sleeper():csv();

test('id table parser handles quoted names and NA values',()=>{
 assert.deepEqual([...espnIdsFromTable(table)],[['7523',4360310]]);
});
test('player id map keeps Sleeper espn ids and numbers, and fills gaps from the id table',async()=>{
 const fetcher=router(()=>Response.json({'1':{espn_id:3918298,number:17},'2':{espn_id:null,number:5},'3':{full_name:'no ids'},'7523':{espn_id:null,number:16}}),()=>new Response(table));
 const body=await (await playerIdsAPI(request,null,fetcher)).json();
 assert.deepEqual(body.players,{'1':[3918298,17],'2':[null,5],'7523':[4360310,16]});
});
test('Sleeper espn ids win over the table, and either source alone still works',async()=>{
 const sleeper=()=>Response.json({'7523':{espn_id:111,number:16}});
 assert.deepEqual((await (await playerIdsAPI(request,null,router(sleeper,()=>new Response(table)))).json()).players['7523'],[111,16]);
 assert.deepEqual((await (await playerIdsAPI(request,null,router(()=>new Response('x',{status:500}),()=>new Response(table)))).json()).players,{'7523':[4360310,null]});
 assert.deepEqual((await (await playerIdsAPI(request,null,router(sleeper,()=>new Response('x',{status:500})))).json()).players,{'7523':[111,16]});
});
test('player id map reports failure when no source answers',async()=>{
 await assert.rejects(playerIdsAPI(request,null,router(()=>new Response('x',{status:500}),()=>new Response('x',{status:500}))));
});
