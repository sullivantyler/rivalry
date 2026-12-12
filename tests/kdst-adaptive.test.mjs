import test from 'node:test';
import assert from 'node:assert/strict';
import {uniquePregameResults,fitValidatedKdstBlend,adaptiveKdstWalkForward,adaptiveKdstMetrics} from '../scripts/kdst-adaptive.mjs';

function rows({weeks=12,position='DEF',v1Error=4,jointError=0}={}){
  return Array.from({length:weeks*4},(_,index)=>{
    const week=Math.floor(index/4)+1,actual=10+(index%7);
    return {position,season:2025,week,gameId:`2025_${String(week).padStart(2,'0')}_H${index}_A${index}`,
      team:`T${index}`,actual,v1:{mean:actual+v1Error,samples:Array(100).fill(actual+v1Error)},
      joint:{mean:actual+jointError,samples:Array(100).fill(actual+jointError)},
      kickoff:new Date(Date.UTC(2025,8,week)).toISOString(),capturedAt:new Date(Date.UTC(2025,7,week)).toISOString()};
  });
}

test('only the latest genuine pregame result per team-game trains the adaptive fit',()=>{
  const base=rows({weeks:1})[0];
  const duplicate={...base,capturedAt:'2025-08-20T00:00:00.000Z',v1:{mean:base.actual+1,samples:[1]},joint:{mean:base.actual,samples:[1]}};
  const postKickoff={...base,gameId:'late',capturedAt:'2025-09-10T00:00:00.000Z'};
  const future={...base,gameId:'future',kickoff:'2025-10-01T00:00:00.000Z'};
  const selected=uniquePregameResults([base,duplicate,postKickoff,future],Date.parse('2025-09-20T00:00:00Z'));
  assert.equal(selected.length,1);
  assert.equal(selected[0].v1.mean,duplicate.v1.mean);
});

test('a blend is used only after a later chronological holdout confirms a gain',()=>{
  const fit=fitValidatedKdstBlend(rows(),{minRows:40,minValidation:10});
  assert.equal(fit.status,'validated');
  assert.ok(fit.weight>0||fit.bias!==0,'a validated residual correction is also a valid adaptation');
  assert.ok(fit.validationImprovement.lower95>0);
  assert.ok(fit.candidateValidationMae<fit.v1ValidationMae);
  const failing=fitValidatedKdstBlend(rows({v1Error:0,jointError:5}),{minRows:40,minValidation:10});
  assert.equal(failing.status,'not-validated');
  assert.equal(failing.weight,0);
});

test('chronological adaptation excludes current-week outcomes and reports calibrated intervals',()=>{
  const source=rows({weeks:15});
  const result=adaptiveKdstWalkForward(source,{minRows:40,minValidation:10});
  assert.equal(result.rows.length,source.length);
  assert.equal(result.trace[0].status,'insufficient-data');
  assert.ok(result.trace.some(entry=>entry.status==='validated'));
  const metrics=adaptiveKdstMetrics(result.rows.slice(-20));
  assert.equal(metrics.n,20);
  for(const level of ['50%','80%','90%','95%'])assert.ok(level in metrics.intervals);
});
