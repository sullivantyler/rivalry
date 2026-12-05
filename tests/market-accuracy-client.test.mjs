import test from 'node:test';
import assert from 'node:assert/strict';
import {registerMarketAccuracyLeague} from '../dist/market-accuracy-client.js';

test('league registration is deduplicated and sends only its Sleeper ID',async()=>{
  const original=globalThis.fetch,calls=[];
  globalThis.fetch=async (url,options)=>{calls.push({url,options});return Response.json({status:'registered'});};
  try{
    await Promise.all([registerMarketAccuracyLeague('123456789012345678'),
      registerMarketAccuracyLeague('123456789012345678')]);
    assert.equal(calls.length,1);
    assert.equal(calls[0].url,'/api/market-accuracy/register');
    assert.deepEqual(JSON.parse(calls[0].options.body),{leagueId:'123456789012345678'});
    assert.deepEqual(await registerMarketAccuracyLeague('bad'),{ok:false,reason:'Invalid Sleeper league ID.'});
  }finally{globalThis.fetch=original;}
});
test('registration capacity error is returned for a clear UI message',async()=>{
  const original=globalThis.fetch;
  globalThis.fetch=async()=>Response.json({error:'Projection tracking capacity is full.'},{status:503});
  try{
    assert.deepEqual(await registerMarketAccuracyLeague('223456789012345678'),
      {ok:false,reason:'Projection tracking capacity is full.'});
  }finally{globalThis.fetch=original;}
});
