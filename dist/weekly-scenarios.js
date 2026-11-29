import { simulate } from "./analytics.js";
import { learnScores } from "./adaptive.js";
import { qualification, remainingGames } from "./playoff-live.js";

export function weeklyScenarios({teams,future,spots,locks={},selected,playoff,week=0}, paths=1500) {
  const groups=new Map();
  for(const row of future[week] || []) {
    if(row.matchup_id==null) continue;
    const group=groups.get(row.matchup_id)||[];
    group.push(row.roster_id); groups.set(row.matchup_id,group);
  }
  const pool=teams.flatMap(t=>t.games.map(g=>g.points));
  const samples=new Map(teams.map(t=>[t.id,learnScores(t.games.map(g=>g.points),pool).draws]));
  const schedule=remainingGames(future,teams,locks);
  const objectives=new Map(teams.map(t=>{
    const status=schedule && teams.length<=16 ? qualification(teams,schedule,t.id,spots) : "";
    return [t.id,status?.startsWith("Clinched") ? "title" : status?.startsWith("Eliminated") ? "seed" : "playoffs"];
  }));
  const result=[];
  for(const [mid,pair] of groups) {
    if(pair.length!==2) continue;
    const [a,b]=pair,key=week+":"+mid;
    const runs=pair.map(id=>simulate(teams,future,spots,{...locks,[key]:id},42,paths,playoff));
    let aWins=0,bWins=0;
    for(const x of samples.get(a)) for(const y of samples.get(b)) {
      if(x>y) aWins++; else if(y>x) bWins++;
    }
    const total=samples.get(a).length*samples.get(b).length;
    const rows=teams.map(t=>{
      const metrics=r=>({playoffs:r.odds,title:r.champion/r.n,bye:r.bye/r.n,seed:r.expectedSeed});
      return {id:t.id,goal:objectives.get(t.id),a:metrics(runs[0].find(r=>r.id===t.id)),b:metrics(runs[1].find(r=>r.id===t.id))};
    });
    const focus=rows.find(r=>r.id===selected);
    result.push({a,b,mid,rows,aChance:aWins/total,bChance:bWins/total,locked:!!locks[key],
      aOdds:focus.a.playoffs,bOdds:focus.b.playoffs,aTitle:focus.a.title,bTitle:focus.b.title,aBye:focus.a.bye,bBye:focus.b.bye});
  }
  return result;
}

export function bestWeeklyOutcomes(games) {
  const managers=games[0]?.rows||[];
  return managers.map(({id,goal})=>{
    let best=null;
    for(const game of games.filter(g=>!g.locked)) {
      const r=game.rows.find(row=>row.id===id);
      const swing=(r.a[goal]-r.b[goal])*(goal==="seed"?-1:1);
      const side=swing>=0?"a":"b", chance=game[side+"Chance"];
      if(chance < .20 || Math.abs(swing)<(goal==="seed"?.1:.03)) continue;
      const utility=chance*Math.abs(swing);
      if(!best || utility>best.utility) best={winner:game[side],opponent:game[side==="a"?"b":"a"],chance,swing:Math.abs(swing),utility};
    }
    return {id,goal,best};
  });
}
