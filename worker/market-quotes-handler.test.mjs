import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';

test('market quote API reports the D1 daily read cap instead of masking it as generic outage',async()=>{
  const env={DB:{prepare(){return {first(){throw Error('Your account has exceeded D1\'s free tier daily row read limit. [code: 7500]');}}}}};
  const original=console.error;console.error=()=>{};
  try {
    const response=await worker.fetch(new Request('https://rivalryff.win/api/market-quotes?offset=0'),env,{});
    assert.equal(response.status,503);
    const body=await response.json();
    assert.equal(body.status,'unavailable');
    assert.match(body.reason,/D1 daily read limit/i);
    assert.deepEqual(body.quotes,[]);
  } finally {console.error=original;}
});
