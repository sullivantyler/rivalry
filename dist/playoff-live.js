import { completed } from "./api.js";

export function remainingGames(weeks, teams, locks) {
  const games = [];
  for (const [wi, rows] of weeks.entries()) {
    const groups = new Map(), seen = new Set();
    for (const row of rows || []) {
      if (row.matchup_id == null || seen.has(row.roster_id) || !teams.some(t => t.id === row.roster_id)) return null;
      seen.add(row.roster_id);
      const pair = groups.get(row.matchup_id) || [];
      pair.push(row.roster_id);
      groups.set(row.matchup_id, pair);
    }
    if (seen.size !== teams.length) return null;
    for (const [mid, pair] of groups) {
      if (pair.length !== 2) return null;
      const lock = locks[wi + ":" + mid];
      games.push({ a: pair[0], b: pair[1], winner: lock?.winner ?? lock, scores: lock?.scores });
    }
  }
  return games;
}

// Each game distributes two half-wins. Integral flow covers wins, losses and ties.
function withinCaps(games, caps) {
  const source = 0, sink = 1 + games.length + caps.length;
  const edges = Array.from({length: sink + 1}, () => []);
  function edge(a, b, capacity) {
    const left = {to:b, capacity}, right = {to:a, capacity:0};
    left.back = right; right.back = left;
    edges[a].push(left); edges[b].push(right);
  }
  games.forEach(([a,b], i) => {
    edge(source, i+1, 2);
    edge(i+1, games.length+1+a, 2);
    edge(i+1, games.length+1+b, 2);
  });
  caps.forEach((cap,i) => edge(games.length+1+i,sink,cap));
  let assigned = 0;
  while (assigned < 2 * games.length) {
    const queue = [source], parent = new Map([[source,null]]);
    for (let i=0; i<queue.length && !parent.has(sink); i++) {
      for (const e of edges[queue[i]]) if(e.capacity > 0 && !parent.has(e.to)) {
        parent.set(e.to,e); queue.push(e.to);
      }
    }
    if (!parent.has(sink)) return false;
    let amount = 2;
    for (let n=sink; n!==source; n=parent.get(n).back.to) amount=Math.min(amount,parent.get(n).capacity);
    for (let n=sink; n!==source;) {
      const e = parent.get(n); e.capacity-=amount; e.back.capacity+=amount; n=e.back.to;
    }
    assigned+=amount;
  }
  return true;
}

function feasible(teams, games, selected, spots, best) {
  const base = teams.map(t => 2*t.wins+t.ties), free = [], degree = teams.map(() => 0);
  const idx = new Map(teams.map((t,i)=>[t.id,i]));
  for(const {a,b,winner} of games) {
    if(winner === 0) {base[idx.get(a)]++; base[idx.get(b)]++; continue;}
    const forced = winner ?? (a === selected || b === selected ? (best ? selected : a === selected ? b : a) : null);
    if(forced != null) base[idx.get(forced)] += 2;
    else {const x=idx.get(a), y=idx.get(b); free.push([x,y]); degree[x]+=2; degree[y]+=2;}
  }
  const target=base[idx.get(selected)], candidates=[], caps=degree.slice();
  let needed=best ? teams.length-spots : spots;
  for(let i=0;i<teams.length;i++) {
    if(teams[i].id===selected) continue;
    // In the adverse case allocate half-losses, the complement of half-wins.
    const limit=best ? target-base[i] : base[i]+degree[i]-target;
    if(limit>=degree[i]) needed--;
    else if(limit>=0) candidates.push([i,limit]);
  }
  function choose(start,n) {
    if(n<=0) return withinCaps(free,caps);
    for(let j=start;j<=candidates.length-n;j++) {
      const [i,limit]=candidates[j]; caps[i]=limit;
      if(choose(j+1,n-1)) return true;
      caps[i]=degree[i];
    }
    return false;
  }
  return choose(0,needed);
}

export function qualification(teams,games,selected,spots) {
  if (games.length && games.every(g => g.scores?.length === 2 && g.scores.every(Number.isFinite))) {
    const rows = new Map(teams.map(t => [t.id, {
      record:2*t.wins+t.ties, pf:Math.round(100*t.pf), pa:Math.round(100*t.pa)
    }]));
    for (const {a,b,scores} of games) {
      const [x,y]=scores.map(score => Math.round(100*score));
      const left=rows.get(a), right=rows.get(b);
      left.pf+=x; left.pa+=y; right.pf+=y; right.pa+=x;
      left.record+=x>y?2:x===y?1:0;
      right.record+=y>x?2:x===y?1:0;
    }
    const target=rows.get(selected);
    const differences=[...rows.values()].map(t=>t.record-target.record || t.pf-target.pf || t.pa-target.pa);
    if(differences.filter(d=>d>0).length>=spots) return "Eliminated with locked scores";
    if(differences.filter(d=>d>=0).length<=spots) return "Clinched with locked scores";
    return "Tied at the cutoff after points for and against";
  }
  if(!feasible(teams,games,selected,spots,true)) return "Eliminated on record";
  if(!feasible(teams,games,selected,spots,false)) return "Clinched on record";
  return "Open on record";
}

export function bracketOdds(bracket,teams,runs=2000,{reseed=false,locks={}}={}) {
  const final=bracket.find(g=>g.p===1);
  if(!final) return null;
  if(final.w) return new Map([[final.w,1]]);
  const games=bracket.filter(g=>!g.p || g.p===1).sort((a,b)=>a.r-b.r || a.m-b.m);
  const order=[...teams].sort((a,b)=>(2*b.wins+b.ties)-(2*a.wins+a.ties)||b.pf-a.pf||b.pa-a.pa||a.id-b.id);
  const rank=id=>order.findIndex(t=>t.id===id);
  const samples=new Map(teams.map(t=>[t.id,t.games.filter(g=>g.against!=null).map(g=>g.points).filter(Number.isFinite)]));
  const pool=Array.from(samples.values()).flat();
  const counts=new Map();
  const activeRound=Math.min(...games.filter(g=>!g.w).map(g=>g.r));
  let seed=42;
  function draw(id) {
    const values=samples.get(id)?.length ? samples.get(id) : pool;
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    return values[Math.floor(seed/4294967296*values.length)];
  }
  if(!pool.length) return null;
  for(let i=0;i<runs;i++) {
    const winners=new Map();
    for(let r=1;r<=final.r;r++) {
      const round=games.filter(g=>g.r===r);
      if(reseed) round.sort((a,b)=>rank(a.t1 ?? a.t2)-rank(b.t1 ?? b.t2));
      const assigned=new Set(round.flatMap(g=>[g.t1,g.t2]).filter(Boolean));
      const waiting=games.filter(g=>g.r===r-1).map(g=>winners.get(g.m)).filter(id=>!assigned.has(id)).sort((a,b)=>rank(a)-rank(b));
      for(const g of round) {
        if(g.w) {winners.set(g.m,g.w); continue;}
        const resolve=(id,from,first)=>{
          if(id) return id;
          if(from?.w && !reseed) {const winner=winners.get(from.w); const k=waiting.indexOf(winner); if(k>=0) waiting.splice(k,1); return winner;}
          // For a bye seed with an unpublished opponent, pair the strongest bye with the weakest survivor.
          if(reseed) return first && !g.t2 ? waiting.shift() : waiting.pop();
          return null;
        };
        const a=resolve(g.t1,g.t1_from,true), b=resolve(g.t2,g.t2_from,false);
        if(!samples.has(a)||!samples.has(b)||a===b) return null;
        const locked=locks["bracket:"+g.m];
        if(g.r===activeRound && g.t1 && g.t2 && (locked===a || locked===b)) {
          winners.set(g.m,locked);
          continue;
        }
        const x=draw(a), y=draw(b);
        winners.set(g.m,x===y ? (rank(a)<rank(b)?a:b) : x>y?a:b);
      }
    }
    const winner=winners.get(final.m); counts.set(winner,(counts.get(winner)||0)+1);
  }
  return new Map([...counts].map(([id,count])=>[id,count/runs]));
}

export function renderPlayoffLive({D,teams,selected,asOf,locks={},esc}) {
  const s=D.league.settings, end=(s.playoff_week_start||19)-1;
  const wrap=(title,body)=>'<section class="panel"><div class="panel-body"><h3>'+title+'</h3>'+body+'</div></section>';
  if(asOf!==completed(D)) return "";
  if(asOf>=end) {
    if(!D.bracket?.length) return wrap("Live playoff simulation","<p>Waiting for the official winners bracket.</p>");
    const final=D.bracket.find(g=>g.p===1);
    if(!final?.w && (Number(s.playoff_round_type||0)!==0 || ![4,6,8].includes(s.playoff_teams))) return wrap("Live playoff simulation","<p>Title odds support one-week rounds in a four-, six- or eight-team bracket.</p>");
    const odds=bracketOdds(D.bracket,teams,2000,{reseed:Number(s.playoff_seed_type)===1,locks});
    if(!odds) return wrap("Live playoff simulation","<p>Waiting for confirmed bracket pairings or completed scoring history.</p>");
    const entrants=new Set(D.bracket.filter(g=>!g.p || g.p===1).flatMap(g=>[g.t1,g.t2]).filter(Boolean));
    const currentRound=Math.min(...D.bracket.filter(g=>(!g.p || g.p===1) && !g.w).map(g=>g.r));
    const controls=D.bracket.filter(g=>(!g.p || g.p===1) && !g.w && g.r===currentRound && g.t1 && g.t2).map(g=>{
      const name=id=>esc(teams.find(t=>t.id===id)?.name||String(id));
      const options=[g.t1,g.t2].map(id=>'<option value="'+id+'" '+(locks["bracket:"+g.m]===id?'selected':'')+'>'+name(id)+' wins</option>').join("");
      return '<label>'+name(g.t1)+' vs '+name(g.t2)+'<select data-playoff-match="'+Number(g.m)+'"><option value="0">Simulate winner</option>'+options+'</select></label>';
    }).join("");
    return wrap(final?.w ? "Championship result" : "Live playoff simulation",
      (final?.w ? "<p>Official bracket winner</p>" : "<p>Title odds across 2,000 paths from the published bracket. Posted winners advance automatically. Pending games draw full-week historical scores, with higher regular-season rank breaking ties. Partial-week scores are excluded.</p>")+
      (!final?.w && controls ? '<h4>Round '+currentRound+' winner scenarios</h4><div class="controls">'+controls+'</div>' : '')+
      [...(final?.w ? [final.w] : entrants)].sort((a,b)=>(odds.get(b)||0)-(odds.get(a)||0)).map(id=>'<div class="match-line"><strong>'+esc(teams.find(t=>t.id===id)?.name||String(id))+'</strong><span>'+((odds.get(id)||0)*100).toFixed(1)+'%</span></div>').join(""));
  }
  if(s.divisions || s.league_average_match || teams.length>16 || !s.playoff_teams) return wrap("Exact clinching scenarios","<p>Record proofs support standard head-to-head leagues with up to 16 teams.</p>");
  const weeks=D.weeks.slice(asOf,end);
  const games=weeks.length===end-asOf && remainingGames(weeks,teams,locks);
  if(!games) return wrap("Exact clinching scenarios","<p>A complete remaining head-to-head schedule is required.</p>");
  const next=games.find(g=>g.winner==null && (g.a===selected || g.b===selected));
  const status=qualification(teams,games,selected,s.playoff_teams);
  let body='<p><strong>'+esc(teams.find(t=>t.id===selected)?.name||String(selected))+' · '+status+'</strong></p><p>All remaining wins, losses and ties are considered with your result locks. Clinched and eliminated hold under every points tiebreak. Open includes outcomes decided by points. With every remaining score locked, points for and then points against resolve tied records.</p>';
  if(next) {
    const opp=next.a===selected?next.b:next.a;
    body+='<p>Next unlocked matchup against '+esc(teams.find(t=>t.id===opp)?.name||String(opp))+'</p>';
    for(const [label,winner] of [["Win",selected],["Tie",0],["Loss",opp]]) {
      const path=games.map(g=>g===next ? {...g,winner} : g);
      body+='<div class="match-line"><strong>'+label+'</strong><span>'+qualification(teams,path,selected,s.playoff_teams)+'</span></div>';
    }
  }
  return wrap("Exact clinching scenarios",body);
}

