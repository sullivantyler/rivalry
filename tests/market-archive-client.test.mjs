import test from 'node:test';
import assert from 'node:assert/strict';
import {fetchProjectionArchive} from '../dist/market-archive-client.js';

test('normal player-page load requests the selected archive through the shared cache',async()=>{
  const calls=[];
  const archive={status:'available',season:2026,week:13,snapshots:[{playerId:'9509',
    expected:{rec:4.202},expectedCaptures:{rec:'2026-12-05T03:13:26.851Z'}}]};
  const result=await fetchProjectionArchive('1388739529300529152',2026,13,{fetcher:async(url,options)=>{
    calls.push({url,options});return Response.json(archive);}});
  assert.equal(calls[0].url,'/api/market-projections?leagueId=1388739529300529152&season=2026&week=13');
  assert.equal(calls[0].options.cache,undefined);
  assert.equal(result.snapshots[0].expected.rec,4.202);
  assert.equal(result.snapshots[0].expectedCaptures.rec,'2026-12-05T03:13:26.851Z');
});

test('archive failure exposes a bounded server reason instead of silently dropping estimates',async()=>{
  await assert.rejects(fetchProjectionArchive('1388739529300529152',2026,13,{fetcher:async()=>
    Response.json({status:'unavailable',reason:'Projection archive temporarily unavailable.'},{status:503})}),
  /Projection archive temporarily unavailable/);
});
