const statNames = { pass_yd:'Passing yards', rush_yd:'Rushing yards', rec_yd:'Receiving yards' };
const finite = Number.isFinite;
const num = n => finite(n) ? n.toFixed(1) : '—';
const signed = n => finite(n) ? (n > 0 ? '+' : '') + n.toFixed(1) : '—';
const date = s => new Date(s).toISOString().slice(0,16).replace('T',' ') + ' UTC';
const sortTime = (a,b) => Date.parse(a.created)-Date.parse(b.created);
const marketKey = r => JSON.stringify([Number(r.season),r.kickoff,r.home,r.away,String(r.playerId || r.name),r.stat]);
const table = (cols, rows) => '<div class="table-wrap"><table><thead><tr>' + cols.map(c => '<th scope="col">'+c+'</th>').join('') + '</tr></thead><tbody>' + rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('') + '</tbody></table></div>';
function eligible(r, now) {
  const created = Date.parse(r.created), kickoff = Date.parse(r.kickoff);
  return (!r.kind || r.kind === 'exchange') && Object.hasOwn(statNames, r.stat) && finite(r.estimate) &&
    created < kickoff && created <= now && (r.thresholds ?? []).every(q => Date.parse(q.at) <= created);
}
export function exchangeGroups(rows, history, now = Date.now()) {
  const groups = new Map();
  for (const r of [...history,...rows]) {
    if (!eligible(r,now)) continue;
    const key = marketKey(r);
    if (!groups.has(key)) groups.set(key, {samples:new Map(), actual:null});
    const group = groups.get(key);
    group.samples.set(Date.parse(r.created), r);
    if (Date.parse(r.kickoff) < now && finite(r.actual)) {
      group.actual = r.actual;
      if (finite(Date.parse(r.settledAt))) group.settledAt = Date.parse(r.settledAt);
    }
  }
  return [...groups.values()].map(g => ({samples:[...g.samples.values()].sort(sortTime), actual:g.actual, settledAt:g.settledAt}));
}
export function matchedErrors(groups, cutoff = Infinity) {
  const matches = [];
  for (const g of groups) {
    if (!finite(g.actual)) continue;
    const pair = g.samples.find(r => finite(r.baseline));
    if (!pair || Date.parse(pair.kickoff) >= cutoff || (finite(cutoff) && (!finite(g.settledAt) || g.settledAt >= cutoff))) continue;
    matches.push({row:pair,actual:g.actual, market:pair.estimate-g.actual, model:pair.baseline-g.actual});
  }
  return matches.sort((a,b) => Date.parse(a.row.kickoff)-Date.parse(b.row.kickoff));
}
function errorStats(matches, field) {
  const values = matches.map(r=>r[field]);
  return [num(values.reduce((a,b)=>a+Math.abs(b),0)/values.length), signed(values.reduce((a,b)=>a+b,0)/values.length)];
}
function trend(samples) {
  if (samples.length < 2) return '';
  const values=samples.map(r=>r.estimate), min=Math.min(...values), max=Math.max(...values);
  const start=Date.parse(samples[0].created), end=Date.parse(samples.at(-1).created);
  const points=samples.map(r=>[4+192*(Date.parse(r.created)-start)/(end-start),max===min?24:44-40*(r.estimate-min)/(max-min)].join(',')).join(' ');
  return '<figure><figcaption>Observed median · '+num(min)+'–'+num(max)+' yd</figcaption><svg viewBox="0 0 200 48" width="200" height="48" role="img" aria-label="Median yardage across '+samples.length+' captures; values appear in the table below"><polyline points="'+points+'" fill="none" stroke="currentColor" stroke-width="2"></polyline></svg></figure>';
}
if (globalThis.customElements && !customElements.get('market-profile-list')) {
  customElements.define('market-profile-list',class extends HTMLElement {
    connectedCallback() {
      this.oninput=()=>{
        const query=this.querySelector('input').value.trim().toLowerCase().split(/\s+/);
        let count=0;
        this.querySelectorAll('details[data-profile]').forEach(el=>{
          const match=query.every(word=>el.dataset.profile.toLowerCase().includes(word));
          el.hidden=!match;
          if(match) count++;
        });
        this.querySelector('output').textContent=count+' matching '+(count===1?'market':'markets');
      };
    }
  });
}
export function renderMarketProfiles({rows=[],history=[],D,week,esc,playerLink,game=null,mode='players'}) {
  const groups = exchangeGroups(rows,history);
  const season = Number(D.league.season);
  const relevant = mode==='accuracy'?[]:groups.filter(g=>Number(g.samples[0].season)===season && Number(g.samples[0].week)===Number(week) &&
    (!game || (g.samples[0].away===game.away && g.samples[0].home===game.home)));
  const scores = matchedErrors(groups.filter(g=>Number(g.samples[0].season)===season && Number(g.samples[0].week)<=Number(week)));
  const club = r => {
    const team = D.weeks?.[week-1]?.find(t => t.players?.includes(r.playerId));
    const owner = D.rosters?.find(t=>t.roster_id===team?.roster_id)?.owner_id;
    const identity = owner && D.users?.find(u=>u.user_id===owner)?.display_name;
    return team ? esc(identity || 'Roster '+team.roster_id) + (team.starters?.includes(r.playerId) ? ' · starter' : ' · bench') : 'Outside recorded weekly rosters';
  };
  function fantasyProjection(r,rate){
    if(!r.playerId || !finite(rate))return '';
    const evidence=(r.history??[]).flatMap(h=>{
      if(h.week>=week||!finite(h.yards))return [];
      const roster=D.weeks?.[h.week-1]?.find(t=>finite(t.players_points?.[r.playerId]));
      return roster?[{points:roster.players_points[r.playerId],yards:h.yards}]:[];
    });
    if(!evidence.length)return '';
    const baseline=evidence.reduce((sum,h)=>sum+h.points,0)/evidence.length;
    const scenarios=evidence.map(h=>h.points+(r.estimate-h.yards)*rate).sort((a,b)=>a-b);
    const adjusted=scenarios.reduce((a,b)=>a+b,0)/scenarios.length;
    return '<h3>League scoring outlook</h3><p>Recent average <b>'+num(baseline)+' pts</b> · With this yardage estimate <b>'+num(adjusted)+' pts</b>.</p><p>Replaying '+evidence.length+' prior league scores with this one yardage component replaced gives '+num(scenarios[0])+' to '+num(scenarios.at(-1))+' points. Other stats and previously earned bonuses stay fixed. This is a sensitivity range; it has no calibrated probability.</p>';
  }
  const profiles = relevant.sort((a,b)=>String(a.samples[0].name).localeCompare(String(b.samples[0].name))).map(g=>{
    const first=g.samples[0], last=g.samples.at(-1), rate=D.league.scoring_settings?.[last.stat];
    const show = r => r.playerId ? playerLink(r.playerId) : esc(r.name);
    const previous=matchedErrors(groups.filter(p=>p.samples[0].stat===last.stat && p.samples[0].position===last.position),Date.parse(first.created));
    const quotes = last.thresholds ?? [];
    const delta=finite(rate) && finite(last.baseline) ? (last.estimate-last.baseline)*rate : null;
    const movement=g.samples.length>1 ? signed(last.estimate-first.estimate)+' yd from first capture' : 'One capture; movement unavailable';
    const sampleRows=g.samples.map(r=>[date(r.created), num(r.estimate),num(r.baseline),finite(rate)?num(r.estimate*rate):'—']);
    const historyRows=(last.history??[]).filter(r=>Number(r.week)<Number(week)).map(r=>[esc(r.week),num(r.yards),num(r.attempts),num(r.carries),num(r.targets)]);
    const summary=finite(g.actual) ? 'Final '+num(g.actual)+' yd.' : 'Final yardage pending.';
    const search=[last.name,last.position,last.away,last.home,statNames[last.stat]].filter(Boolean).join(' ');
    return '<details class="panel-body" data-profile="'+esc(search)+'"><summary>'+esc(last.name)+' · '+statNames[last.stat]+' · '+num(last.estimate)+' yd</summary><p>'+show(last)+' · '+club(last)+' · '+esc(last.away)+' at '+esc(last.home)+' · '+date(last.kickoff)+'</p><p>'+movement+'. '+summary+
      ' The median threshold contributes '+(finite(rate)?num(rate*last.estimate):'—')+' league points from yardage, '+signed(delta)+' versus the recent mean.</p>'+
      fantasyProjection(last,rate)+trend(g.samples)+table(['Observed at','Median threshold (yd)','Recent mean (yd)','Yardage points'],sampleRows)+
      (quotes.length? '<p>Observed threshold prices from Kalshi</p>'+table(['Yardage threshold','Yes bid','Yes ask','Quote updated'],quotes.map(q=>[num(q.line),num(q.bid*100)+'%',num(q.ask*100)+'%',date(q.at)])):'')+
      (historyRows.length?'<p>Prior active weeks used by the independent estimate</p>'+table(['Week','Yards','Pass attempts','Carries','Targets'],historyRows):'')+
      '<p>Comparable forecasts settled before this first capture ('+esc(last.position??'unknown position')+', '+statNames[last.stat]+'): '+previous.length+
      (previous.length?' · Market MAE '+errorStats(previous,'market')[0]+' yd · Recent mean MAE '+errorStats(previous,'model')[0]+' yd.':'.')+'</p></details>';
  }).join('');
  if(mode!=='accuracy') return '<section class="panel"><h2>Player market profiles · Week '+esc(week)+(game?' · '+esc(game.away)+' at '+esc(game.home):'')+'</h2>'+
    (profiles ? '<market-profile-list><div class="panel-body controls"><label>Find a player, position, team or stat <input type="search" placeholder="Player or team"></label> <output aria-live="polite">'+relevant.length+' markets</output></div>'+profiles+'</market-profile-list>' : '<p class="panel-body">No timestamped player markets are available for this '+(game?'game':'week')+'.</p>')+
    '<p class="panel-body">Two observed bid/ask thresholds bracket the market median. A full outcome distribution requires more thresholds. Yardage points exclude touchdowns, catches, bonuses and other scoring.</p></section>';
  const accuracy = Object.entries(statNames).flatMap(([k,label])=>{
    const selected=scores.filter(s=>s.row.stat===k);
    return selected.length ? [[label,selected.length,...errorStats(selected,'market'),...errorStats(selected,'model')]] : [];
  });
  const byPosition=new Map();
  for(const s of scores) {
    const rate=D.league.scoring_settings?.[s.row.stat];
    if(!finite(rate)) continue;
    const pos=s.row.position || 'Unknown';
    if(!byPosition.has(pos)) byPosition.set(pos,[]);
    byPosition.get(pos).push({market:s.market*rate,model:s.model*rate});
  }
  return '<section class="panel"><h2>Matched pregame accuracy</h2><p class="panel-body">Through Week '+esc(week)+', '+scores.length+' settled player-stat forecasts pair the first recorded market estimate and recent mean from the same capture. MAE is average absolute error. Positive bias indicates overprediction. Stat-level errors are in yards.</p>'+
    (accuracy.length ? table(['Stat','Games × players','Market MAE','Market bias','Recent mean MAE','Recent mean bias'],accuracy)+
    '<h3 class="panel-body">Covered fantasy-point accuracy by position</h3><p class="panel-body">Each settled player-stat error uses this league’s yardage scoring. Multiple stats for one player count separately. This comparison covers yardage contributions only.</p>'+
    table(['Position','Player-stat samples','Market MAE (pts)','Market bias (pts)','Recent mean MAE (pts)','Recent mean bias (pts)'],[...byPosition].sort(([a],[b])=>a.localeCompare(b)).map(([pos,m])=>[esc(pos),m.length,...errorStats(m,'market'),...errorStats(m,'model')]))+
    '<details class="panel-body"><summary>Chronological observations</summary>'+table(['Kickoff','Captured','Player','Stat','Market','Recent mean','Actual'],scores.map(({row:r,actual})=>[date(r.kickoff),date(r.created),esc(r.name),statNames[r.stat],num(r.estimate),num(r.baseline),num(actual)]))+'</details>' :
    '<p class="panel-body">Accuracy becomes available when both pregame forecasts have a matched final result.</p>')+'</section>';
}
