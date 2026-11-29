import {test} from "node:test";
import assert from "node:assert/strict";
import {weeklyScenarios,bestWeeklyOutcomes} from "../dist/weekly-scenarios.js";
import {weeklyBoard,weeklyShare} from "../dist/weekly-board.js";

const teams=Array.from({length:6},(_,i)=>({id:i+1,wins:i===0?12:i===5?0:5,ties:0,pf:480+i,pa:530,games:[85,100,112,120].map(points=>({points:points+i}))}));
const week=groups=>groups.flatMap(([a,b],i)=>[a,b].map(roster_id=>({roster_id,matchup_id:i+1})));
const future=[week([[1,2],[3,4],[5,6]]),week([[1,3],[2,5],[4,6]])];
test("weekly ripple covers each matchup and manager, honors selected week, goals and other locks",()=>{
  const result=weeklyScenarios({teams,future,spots:4,locks:{"1:1":1},selected:3,week:1,playoff:{adaptive:true}},60);
  assert.deepEqual(result.map(g=>[g.a,g.b]),[[1,3],[2,5],[4,6]]);
  assert.equal(result[0].locked,true);
  for(const game of result) {
    assert.equal(game.rows.length,6);
    assert.equal(game.rows[0].goal,"title");
    assert.equal(game.rows[5].goal,"seed");
    assert.equal(game.rows[2].goal,"playoffs");
  }
  assert.equal(bestWeeklyOutcomes(result).length,6);
  assert.match(weeklyBoard(result,11,String,String),/Week 11 matchup stakes/);
  assert.match(weeklyShare(result,11,"League",String),/League · Week 11/);
});
test("unlikely, locked and low-impact results remain outside primary recommendations",()=>{
  const demo=(winner,chance,swing,locked=false)=>({a:winner,b:99,aChance:chance,bChance:1-chance,locked,rows:[{id:1,goal:"playoffs",a:{playoffs:swing},b:{playoffs:0}}]});
  const out=bestWeeklyOutcomes([demo(1,.1,.9),demo(2,.7,.1),demo(3,.6,.5,true),demo(4,.99,.02)]);
  assert.equal(out[0].best.winner,2);
});
