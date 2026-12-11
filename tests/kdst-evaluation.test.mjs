import test from 'node:test';
import assert from 'node:assert/strict';
import {decisionMetrics} from '../dist/kdst-evaluation.js';

test('weekly decisions and interval coverage use only comparable cases',()=>{
 const rows=[
  {week:1,actual:10,predicted:9,baseline:3,floor:7,ceiling:12},
  {week:1,actual:3,predicted:4,baseline:9,floor:5,ceiling:10},
  {week:2,actual:8,predicted:2,baseline:5,floor:1,ceiling:7}
 ];
 const result=decisionMetrics(rows);
 assert.equal(result.pairs,1);
 assert.equal(result.pairwiseRankingAccuracy,1);
 assert.equal(result.topWeekCount,1);
 assert.equal(result.topPickActualMean,10);
 assert.equal(result.baselineTopPickActualMean,3);
 assert.equal(result.intervalCoverage,1/3);
});
