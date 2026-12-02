import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';

const post=(headers={})=>new Request('https://rivalry.example/api/capture-props',{method:'POST',headers:{'content-type':'application/json',...headers},body:'{}'});
test('independent capture rejects spoofed Sites and Access headers',async()=>{
  const res=await worker.fetch(post({'oai-authenticated-user-id':'forged','cf-access-jwt-assertion':'forged'}),{DB:{},CAPTURE_ACCESS_AUD:'capture-app'},{});
  assert.equal(res.status,403);
});
test('capture accepts only the configured authenticated Access audience',async()=>{
  const env={DB:{},CAPTURE_ACCESS_AUD:'capture-app'};
  assert.equal((await worker.fetch(post(),env,{access:{aud:'wrong-app'}})).status,403);
  const res=await worker.fetch(post(),env,{access:{aud:'capture-app'}});
  assert.equal(res.status,503);
  assert.match((await res.json()).error,/optional bookmaker feed/);
});
test('capture fails closed without a configured audience and rejects foreign origins',async()=>{
  assert.equal((await worker.fetch(post(),{DB:{}},{access:{aud:'capture-app'}})).status,403);
  assert.equal((await worker.fetch(post({origin:'https://foreign.example'}),{DB:{},CAPTURE_ACCESS_AUD:'capture-app'},{access:{aud:'capture-app'}})).status,403);
});
test('public homepage requires neither ChatGPT nor Cloudflare authentication',async()=>{
  const res=await worker.fetch(new Request('https://rivalry.example/'),{},{});
  assert.equal(res.status,200);
  assert.match(await res.text(),/RIVALRY/i);
});
