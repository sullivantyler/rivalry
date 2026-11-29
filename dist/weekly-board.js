import {bestWeeklyOutcomes} from "./weekly-scenarios.js";
const objectives={playoffs:"Playoff berth",title:"Championship",seed:"Final standing",bye:"First-round bye"};
const pct=p=>(100*p).toFixed(1)+"%";
const pp=p=>(100*p).toFixed(1)+" pp";
const diff=(n)=> (n>0?"+":"")+(100*n).toFixed(1)+" pp";

export function weeklyBoard(games,week,name,esc) {
  if(!games.length) return "";
  const best=bestWeeklyOutcomes(games);
  const cards=games.map(game=>{
    const rows=[...game.rows].sort((x,y)=>Math.abs(y.a.playoffs-y.b.playoffs)-Math.abs(x.a.playoffs-x.b.playoffs));
    const sideSummary=side=>{
      const other=side==="a"?"b":"a";
      const sorted=[...rows].sort((x,y)=>(y[side].playoffs-y[other].playoffs)-(x[side].playoffs-x[other].playoffs));
      const describe=(r,label)=>'<span>'+label+' '+esc(name(r.id))+' '+diff(r[side].playoffs-r[other].playoffs)+'</span>';
      const first=sorted[0],last=sorted.at(-1);
      return '<p><strong>'+esc(name(game[side]))+' wins</strong><br>'+
        (first[side].playoffs-first[other].playoffs>=.03?describe(first,"Helps"):"No clear playoff gain")+' · '+
        (last[other].playoffs-last[side].playoffs>=.03?describe(last,"Hurts"):"No clear playoff loss")+'</p>';
    };
    return '<article class="scenario-game"><h4>'+esc(name(game.a))+' vs '+esc(name(game.b))+'</h4>'+sideSummary("a")+sideSummary("b")+
      '<details><summary>All managers · playoff odds</summary><div class="table-wrap"><table><thead><tr><th>Manager</th><th>'+esc(name(game.a))+' wins</th><th>'+esc(name(game.b))+' wins</th></tr></thead><tbody>'+
      rows.map(r=>'<tr><td>'+esc(name(r.id))+'</td><td>'+pct(r.a.playoffs)+'</td><td>'+pct(r.b.playoffs)+'</td></tr>').join("")+'</tbody></table></div></details></article>';
  }).join("");
  return '<section class="panel"><div class="panel-body"><h2>Week '+week+' matchup stakes</h2><p>Each swing compares the two winners while keeping your other picks fixed.</p><div class="scenario-grid">'+cards+'</div>'+
    '<h3>Best realistic result for every manager</h3><p>One remaining result per manager, ranked by the size of its effect times its modeled chance. Outcomes below 20% remain available in the matchup comparisons. A swing under 3 pp or 0.1 standings places is too small to recommend.</p>'+
    '<div class="table-wrap"><table><thead><tr><th>Manager</th><th>Objective</th><th>Root for</th><th>Win chance</th><th>Swing</th></tr></thead><tbody>'+
    best.map(({id,goal,best:b})=>'<tr><td>'+esc(name(id))+'</td><td>'+objectives[goal]+'</td><td>'+(b?esc(name(b.winner))+' over '+esc(name(b.opponent)):'No clear remaining edge')+'</td><td>'+(b?pct(b.chance):'—')+'</td><td>'+(b?(goal==="seed"?b.swing.toFixed(1)+' places':pp(b.swing)):'—')+'</td></tr>').join("")+
    '</tbody></table></div><button type="button" data-action="share-weekly">Copy group-chat summary</button></div></section>';
}

export function weeklyShare(games,week,league,name) {
  return [league+" · Week "+week+" rooting guide",...bestWeeklyOutcomes(games).map(({id,goal,best:b})=>
    name(id)+" · "+objectives[goal]+": "+(b?name(b.winner)+" over "+name(b.opponent)+" ("+pct(b.chance)+" win chance, "+(goal==="seed"?b.swing.toFixed(1)+" places":pp(b.swing))+" swing)":"No clear remaining edge")),
    "RIVALRY · Modeled swings compare opposite outcomes with other picks fixed."].join("\n");
}
