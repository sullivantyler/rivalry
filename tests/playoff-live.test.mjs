import { test } from "node:test";
import assert from "node:assert/strict";
import { qualification, bracketOdds, renderPlayoffLive } from "../dist/playoff-live.js";

test("record proof agrees with exhaustive win/loss/tie enumeration",()=>{
  const games=[{a:1,b:2},{a:3,b:4},{a:1,b:3},{a:2,b:4}];
  for(let seed=0;seed<50;seed++) {
    const teams=Array.from({length:4},(_,i)=>({id:i+1,wins:(seed>>(i%3))%3,ties:(seed>>i)%2}));
    const points=teams.map(t=>t.wins*2+t.ties);
    let canEnter=false,canMiss=false;
    function enumerate(i) {
      if(i===games.length) {
        canEnter ||= points.slice(1).filter(p=>p>points[0]).length<2;
        canMiss ||= points.slice(1).filter(p=>p>=points[0]).length>=2;
        return;
      }
      const a=games[i].a-1,b=games[i].b-1;
      for(let p=0;p<=2;p++) {
        points[a]+=p; points[b]+=2-p; enumerate(i+1); points[a]-=p; points[b]-=2-p;
      }
    }
    enumerate(0);
    assert.equal(qualification(teams,games,1,2),!canEnter?"Eliminated on record":!canMiss?"Clinched on record":"Open on record");
  }
});

const teams=[1,2,3,4].map(id=>({id,wins:5-id,ties:0,pf:0,pa:0,games:[{points:id*10,against:15}]}));
const bracket=[{r:1,m:1,t1:1,t2:4,w:1},{r:1,m:2,t1:2,t2:3},{r:2,m:3,p:1,t1_from:{w:1},t2_from:{w:2}}];
test("live bracket preserves actual upset and simulates only undecided games",()=>{
  assert.deepEqual([...bracketOdds(bracket,teams,50)],[[3,1]]);
  assert.deepEqual([...bracketOdds([...bracket.slice(0,2),{...bracket[2],w:1}],teams)],[[1,1]]);
});
test("unavailable pairings and irregular schedules do not yield invented odds",()=>{
  assert.equal(bracketOdds([{r:1,m:1,p:1,t1:1}],teams),null);
  const D={league:{settings:{last_scored_leg:1,playoff_week_start:3,playoff_teams:2}},weeks:[[],[]]};
  assert.match(renderPlayoffLive({D,asOf:1,teams,selected:1,esc:String}),/complete remaining/);
});
test("hypothetical pending winner affects title odds while official winners stay fixed",()=>{
  const locks={"bracket:1":4,"bracket:2":2};
  assert.deepEqual([...bracketOdds(bracket,teams,50,{locks})],[[2,1]]);
  const D={league:{settings:{last_scored_leg:15,playoff_week_start:15,playoff_teams:4}},bracket};
  const html=renderPlayoffLive({D,teams,asOf:15,selected:1,esc:String,locks});
  assert.match(html,/data-playoff-match="2"/);
  assert.doesNotMatch(html,/data-playoff-match="1"/);
  assert.match(html,/value="2" selected/);
});
test("exact scores break equal records by points for, then points against",()=>{
  const rosters=[{id:1,wins:0,ties:0,pf:10,pa:10},{id:2,wins:1,ties:0,pf:15,pa:10}];
  const fixture=[{a:1,b:2,scores:[20,10],winner:1}];
  assert.equal(qualification(rosters,fixture,1,1),"Clinched with locked scores");
  rosters[1].pf=20;
  assert.equal(qualification(rosters,fixture,1,1),"Eliminated with locked scores");
  rosters[0].pa=20;
  assert.match(qualification(rosters,fixture,1,1),/Tied at the cutoff/);
});
