import test from 'node:test';
import assert from 'node:assert/strict';
import {renderMarketAccuracy} from '../dist/player-market-ui.js';

test('accuracy summary explains empty archive without invented metrics',()=>{
  const html=renderMarketAccuracy({status:'awaiting-results',predictionSnapshots:4,summary:{overall:{n:0}}},s=>s);
  assert.match(html,/4 pregame snapshots/);
  assert.match(html,/No completed-game fantasy-point grades yet/);
  assert.doesNotMatch(html,/0\.0 MAE/);
});
test('stat-only grades remain visible without a fantasy-point accuracy claim',()=>{
  const html=renderMarketAccuracy({status:'awaiting-results',predictionSnapshots:4,
    summary:{overall:{n:0},categories:{rec:{n:2,mae:1.5,bias:-.5}}}},s=>s);
  assert.match(html,/covered stat/);
  assert.match(html,/Receptions|rec/);
  assert.doesNotMatch(html,/fantasy-point MAE/);
});
test('accuracy summary shows sample sizes, bias, position and baseline comparison',()=>{
  const html=renderMarketAccuracy({status:'available',predictionSnapshots:10,
    summary:{overall:{n:5,mae:3.2,rmse:4.1,bias:-1.2},
      positions:{QB:{n:2,mae:3},RB:{n:3,mae:3.33},WR:{n:0,mae:null},TE:{n:0,mae:null}},
      baselines:{trailing3:{n:4,mae:4.5}},weeks:{'2026-W13':{n:5,mae:3.2}},
      categories:{rec:{n:5,mae:1.1,bias:-.2}}},recent:[{player:'Test Runner',position:'RB',season:2026,week:13,
        projected:20,actual:16,error:4,predictionCreated:'2026-12-06T17:00:00Z'}]},s=>s);
  assert.match(html,/3\.2/);
  assert.match(html,/5 graded players/);
  assert.match(html,/QB/);
  assert.match(html,/4\.5/);
  assert.match(html,/2026-W13/);
  assert.match(html,/Recent graded players/);
  assert.match(html,/Test Runner/);
});
