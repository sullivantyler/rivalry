import test from 'node:test';
import assert from 'node:assert/strict';
import {pregameFeatures,fitKdst,projectKdst,backtestKdst} from '../dist/kdst-model.js';

const game=(week,a,b)=>({id:`g${week}`,season:2024,week,away:'A',home:'B',totalLine:null,spreadLine:null,teams:{A:{def_sacks:a},B:{def_sacks:b}}});
test('pregame features exclude the game being predicted and later results',()=>{
  const prior=[game(1,2,4),game(2,3,5)],future=game(3,100,100);
  const before=pregameFeatures(future,'A','def_sacks',prior);
  assert.equal(before.ownRecent,2.5);
  assert.equal(before.oppRecent,2.5);
  assert.deepEqual(before,pregameFeatures(future,'A','def_sacks',prior));
  assert.deepEqual(before,pregameFeatures(future,'A','def_sacks',[...prior,future]));
});
test('model is deterministic and leaves absent observations unavailable',()=>{
  const history=[game(1,2,4),game(2,3,5),game(3,4,6)];
  const model=fitKdst(history);
  assert.deepEqual(model,fitKdst(history));
  const result=projectKdst(game(4,0,0),'A',history,model);
  assert.ok(Number.isFinite(result.stats.def_sacks));
  assert.equal(result.stats.pat_made,null);
  assert.equal(backtestKdst(history,model).def_sacks.model.n,0);
});
test('future-season outcomes cannot change fitted training weights',()=>{
 const past=[game(1,2,4),game(2,3,5),game(3,4,6)];
 const future={...game(4,100,100),season:2025};
 assert.deepEqual(fitKdst(past,2024),fitKdst([...past,future],2024));
});
test('same-week and future games cannot enter pregame features regardless of file order',()=>{
 const prior=[game(1,2,4),game(2,3,5)];
 const target=game(3,0,0);
 const earlySameWeek={...game(3,100,100),id:'early-same-week'};
 const later=game(4,200,200);
 assert.deepEqual(pregameFeatures(target,'A','def_sacks',prior),pregameFeatures(target,'A','def_sacks',[earlySameWeek,later,...prior]));
});
