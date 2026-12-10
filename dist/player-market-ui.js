import {teamIdentity} from './nfl-teams.js';
import {headshotUrl} from './player-market-projection.js';

const statNames={pass_yd:'Passing yards',pass_td:'Passing touchdowns',pass_int:'Passing interceptions',
  rush_yd:'Rushing yards',rush_td:'Rushing touchdowns',rec_yd:'Receiving yards',
  rec_td:'Receiving touchdowns',rec:'Receptions',bonus_pass_yd_300:'300 passing-yard bonus',
  bonus_pass_yd_400:'400 passing-yard bonus',bonus_rush_yd_100:'100 rushing-yard bonus',
  bonus_rush_yd_200:'200 rushing-yard bonus',bonus_rec_yd_100:'100 receiving-yard bonus',
  bonus_rec_yd_200:'200 receiving-yard bonus'};
const shortStat={pass_yd:'Pass yds',pass_td:'Pass TDs',pass_int:'INTs',rush_yd:'Rush yds',
  rush_td:'Rush TDs',rec_yd:'Rec yds',rec_td:'Rec TDs',rec:'Receptions'};
const projectedStat={pass_yd:'passing yards',pass_td:'passing TDs',pass_int:'interceptions',
  rush_yd:'rushing yards',rush_td:'rushing TDs',rec_yd:'receiving yards',
  rec_td:'receiving TDs',rec:'receptions'};
const n=value=>Number.isFinite(value)?value.toFixed(1):'—';
const when=value=>Number.isFinite(Date.parse(value))?new Date(value).toLocaleString():'Time unavailable';
const safe=(value,esc)=>esc(String(value??''));
const table=(headers,rows)=>'<div class="table-wrap"><table><thead><tr>'+headers.map(h=>'<th scope="col">'+h+'</th>').join('')+
  '</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(cell=>'<td>'+cell+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';

export function renderMarketAccuracy(data,esc){
  const count=Number(data?.predictionSnapshots??0),overall=data?.summary?.overall;
  const lead='<section class="panel market-accuracy"><div class="panel-body"><h2>Projection accuracy</h2>';
  const shown=value=>Number.isFinite(value)?value.toFixed(1):'—';
  if(!overall?.n){
    const statRows=Object.entries(data?.summary?.categories??{}).map(([stat,m])=>
      '<tr><th scope="row">'+esc(stat)+'</th><td>'+m.n+'</td><td>'+shown(m.mae)+'</td></tr>').join('');
    return lead+'<p>No completed-game fantasy-point grades yet. '+count+' pregame snapshots saved. '+
      'Older games without pregame captures cannot be evaluated.</p>'+
      (statRows?'<details><summary>Available covered stat errors</summary><div class="table-wrap"><table><thead><tr><th>Stat</th><th>Samples</th><th>MAE</th></tr></thead><tbody>'+statRows+'</tbody></table></div></details>':'')+
      '</div></section>';
  }
  const positions=Object.entries(data.summary.positions??{}).filter(([,m])=>m.n).map(([position,m])=>
    '<tr><th scope="row">'+esc(position)+'</th><td>'+m.n+'</td><td>'+shown(m.mae)+'</td><td>'+shown(m.bias)+'</td></tr>').join('');
  const baseline=data.summary.baselines?.trailing3;
  const baselineText=baseline?.n?'<p>Trailing three played games: '+shown(baseline.mae)+' MAE vs '+
    shown(baseline.matchedMarketMae)+' market MAE on the same '+baseline.n+' players.</p>':'';
  const weekly=Object.entries(data.summary.weeks??{}).map(([week,m])=>{
    const best=Object.entries(m.categories??{}).filter(([,v])=>v.n>=10&&Number.isFinite(v.relativeMae))
      .sort((a,b)=>a[1].relativeMae-b[1].relativeMae)[0];
    return '<tr><th scope="row">'+esc(week)+'</th><td>'+m.n+'</td><td>'+shown(m.mae)+'</td><td>'+
      (best?esc(best[0])+' ('+shown(best[1].relativeMae*100)+'% relative error)':'Insufficient category samples')+'</td></tr>';}).join('');
  const categories=Object.entries(data.summary.categories??{}).map(([stat,m])=>
    '<tr><th scope="row">'+esc(stat)+'</th><td>'+m.n+'</td><td>'+shown(m.mae)+'</td><td>'+shown(m.bias)+'</td><td>'+
    (Number.isFinite(m.relativeMae)?shown(m.relativeMae*100)+'%':'—')+'</td></tr>').join('');
  const recent=(data.recent??[]).length?'<details><summary>Recent graded players</summary><div class="table-wrap"><table><thead><tr><th>Player</th><th>Week</th><th>Projected core</th><th>Actual core</th><th>Bias</th></tr></thead><tbody>'+
    data.recent.map(row=>'<tr><th scope="row">'+safe(row.player??row.playerId,esc)+' · '+safe(row.position,esc)+'</th><td>'+safe(row.season+' W'+row.week,esc)+'</td><td>'+shown(row.projected)+'</td><td>'+shown(row.actual)+'</td><td>'+shown(row.error)+'</td></tr>').join('')+
    '</tbody></table></div></details>':'';
  return lead+'<p><strong>'+overall.n+' graded players</strong> · '+shown(overall.mae)+' fantasy-point MAE · '+
    shown(overall.rmse)+' RMSE · '+(overall.bias>=0?'+':'')+shown(overall.bias)+' average projection bias</p>'+
    '<p>Latest pregame capture per player and game. Core points exclude scoring rules outside the model; partial estimates contribute only to covered stat errors. Positive bias means overprediction.</p>'+
    baselineText+'<details><summary>Accuracy by position and week</summary><div class="table-wrap"><table><thead><tr><th>Position</th><th>Players</th><th>MAE</th><th>Bias</th></tr></thead><tbody>'+positions+'</tbody></table></div>'+
    '<div class="table-wrap"><table><thead><tr><th>Week</th><th>Players</th><th>MAE</th><th>Lowest relative stat error</th></tr></thead><tbody>'+weekly+'</tbody></table></div></details>'+
    '<details><summary>Stat category errors</summary><p>Relative error divides category MAE by its average actual value. Passing yards and touchdowns retain their own units.</p><div class="table-wrap"><table><thead><tr><th>Stat</th><th>Samples</th><th>MAE</th><th>Bias</th><th>Relative error</th></tr></thead><tbody>'+categories+'</tbody></table></div></details>'+recent+
    '</div></section>';
}

if(globalThis.customElements&&!customElements.get('player-market-browser')) {
  customElements.define('player-market-browser',class extends HTMLElement {
    connectedCallback(){
      this.position='ALL';
      this.onclick=event=>{
        const button=event.target.closest('[data-position-filter]');
        if(!button)return;
        this.position=button.dataset.positionFilter;
        this.querySelectorAll('[data-position-filter]').forEach(node=>node.setAttribute('aria-pressed',String(node===button)));
        this.apply();
      };
      this.oninput=()=>this.apply();
      this.onchange=()=>this.apply();
      this.apply();
    }
    apply(){
      const search=this.querySelector('[data-player-search]')?.value.trim().toLowerCase()??'';
      const team=this.querySelector('[data-team-filter]')?.value??'ALL';
      let visible=0;
      this.querySelectorAll('[data-player-profile]').forEach(card=>{
        const matches=(this.position==='ALL'||card.dataset.position===this.position)&&
          (team==='ALL'||card.dataset.team===team)&&card.dataset.search.includes(search);
        card.hidden=!matches;
        if(matches)visible++;
      });
      const output=this.querySelector('output');
      if(output)output.textContent=visible+' player'+(visible===1?'':'s')+' shown';
    }
  });
}

export function renderPlayerMarketProfiles({profiles=[],rankedCount=0},esc) {
  const teams=[...new Set(profiles.map(p=>p.team).filter(Boolean))].sort();
  const controls='<div class="player-market-controls"><div class="player-position-filters" role="group" aria-label="Filter player positions">'+
    ['ALL','QB','RB','WR','TE'].map(pos=>'<button type="button" data-position-filter="'+pos+'" aria-pressed="'+(pos==='ALL')+'">'+(pos==='ALL'?'All players':pos)+'</button>').join('')+
    '</div><div class="player-search-row"><label>Find player<input type="search" data-player-search placeholder="Search players or markets"></label><label>NFL team<select data-team-filter><option value="ALL">All teams</option>'+
    teams.map(code=>'<option value="'+safe(code,esc)+'">'+safe(teamIdentity(code).name,esc)+'</option>').join('')+'</select></label><output aria-live="polite">'+profiles.length+' players shown</output></div></div>';
  const card=(p,rank)=>{
    const team=teamIdentity(p.team);
    const home=teamIdentity(p.home),away=teamIdentity(p.away);
    const opponent=team.abbr===home.abbr?away:team.abbr===away.abbr?home:teamIdentity(null);
    const headshot=headshotUrl(p.playerId),initials=p.name.split(/\s+/).slice(0,2).map(s=>s[0]??'').join('').toUpperCase();
    const portrait='<span class="player-market-portrait"><span>'+safe(initials,esc)+'</span>'+(headshot?'<img src="'+safe(headshot,esc)+'" alt="" loading="lazy" onerror="this.remove()">':'')+'</span>';
    const logo=team.logo?'<img src="'+safe(team.logo,esc)+'" alt="" loading="lazy" onerror="this.remove()">':'';
    const current=p.sportsbook.find(m=>Number.isFinite(m.expected)&&m.expected>=0&&m.status==='available'&&m.freshness==='current');
    const archived=Object.entries(p.archived?.expected??{}).find(([stat,value])=>
      Object.hasOwn(projectedStat,stat)&&Number.isFinite(value)&&value>=0);
    const featured=current?{stat:current.stat,value:current.expected,archived:false}:
      archived?{stat:archived[0],value:archived[1],archived:true}:null;
    const projected=featured?n(featured.value)+' projected '+(projectedStat[featured.stat]??featured.stat):null;
    const threshold=p.sportsbook.find(m=>Number.isFinite(m.consensusLine))??p.exchange.find(m=>Number.isFinite(m.estimate));
    const thresholdLabel=threshold?(p.sportsbook.includes(threshold)?'Betting threshold: ':'Kalshi median threshold: ')+
      (shortStat[threshold.stat]??threshold.stat)+' '+n(threshold.consensusLine??threshold.estimate):
      p.touchdowns.length?'Anytime TD probability: '+n(p.touchdowns[0].probability*100)+'%':'';
    const corePoints=p.coreProjectedPoints??p.projectedPoints??null;
    const status=corePoints!==null?n(corePoints)+' core pts':projected??'Unavailable';
    const cover=[p.sportsbook.length&&p.sportsbook.length+' sportsbook stat'+(p.sportsbook.length===1?'':'s'),
      p.exchange.length&&p.exchange.length+' Kalshi stat'+(p.exchange.length===1?'':'s'),
      p.touchdowns.length&&p.touchdowns.length+' TD contract'+(p.touchdowns.length===1?'':'s')].filter(Boolean).join(' · ');
    const state=p.projectedPoints===null&&projected?'Partial projection':corePoints!==null?'Core projection':projected?'Partial projection':
      p.sportsbook.some(m=>m.freshness==='stale')?'Market data stale':'Unavailable';
    const statusCaption=[state,featured?.archived?'Pregame capture '+when(p.archived.expectedCaptures?.[featured.stat]??p.archived.created):
      corePoints!==null&&projected?projected:null,!projected?thresholdLabel:null,cover].filter(Boolean).join(' · ');
    const currentStats=new Set(p.sportsbook.filter(m=>Number.isFinite(m.expected)&&m.expected>=0&&
      m.status==='available'&&m.freshness==='current').map(m=>m.stat));
    const allProps=[...Object.entries(p.archived?.expected??{}).filter(([stat,value])=>
      Object.hasOwn(projectedStat,stat)&&Number.isFinite(value)&&value>=0&&!currentStats.has(stat))
      .map(([stat,value])=>({stat,value,kind:'Pregame projected mean · captured '+when(p.archived.expectedCaptures?.[stat]??p.archived.created)})),
      ...p.sportsbook.flatMap(m=>Number.isFinite(m.expected)&&m.expected>=0&&m.status==='available'&&m.freshness==='current'?
        [{stat:m.stat,value:m.expected,kind:'Projected statistical mean'+(m.estimationBasis?' · '+m.estimationBasis:''),books:m.bookmakerCount}]:
        Number.isFinite(m.consensusLine)?[{stat:m.stat,value:m.consensusLine,
          kind:m.freshness==='stale'?'Stale betting threshold':'Betting threshold',books:m.bookmakerCount}]:[]),
      ...p.exchange.map(r=>({stat:r.stat,value:r.estimate,kind:'Kalshi median threshold'}))];
    const props=['Passing','Rushing','Receiving'].map(group=>{
      const entries=allProps.filter(r=>(r.stat.startsWith('pass_')?'Passing':r.stat.startsWith('rush_')?'Rushing':'Receiving')===group);
      return entries.length?'<div class="player-market-stat-group"><h4>'+group+'</h4><div class="player-market-stat-grid">'+entries.map(r=>
        '<div><small>'+safe(statNames[r.stat]??r.stat,esc)+'</small><strong>'+n(r.value)+'</strong><span>'+r.kind+(r.books?' · '+r.books+' books':'')+'</span></div>').join('')+'</div></div>':'';
    }).join('');
    const touchdownProps=p.touchdowns.length?'<div class="player-market-stat-group"><h4>Anytime touchdown</h4><div class="player-market-stat-grid">'+p.touchdowns.map(r=>
      '<div><small>At least one TD</small><strong>'+n(r.probability*100)+'%</strong><span>Kalshi contract probability</span></div>').join('')+'</div></div>':'';
    const propDetails='<section class="player-market-detail"><h3>Prop details</h3><p>Projected statistical means and betting thresholds are labeled separately. Pregame captures are historical estimates, not live quotes. Kalshi thresholds do not enter fantasy points.</p>'+props+touchdownProps+'</section>';
    const historical=p.exchange.length?'<section class="player-market-detail"><h3>Historical observations</h3><div class="player-market-stat-grid">'+p.exchange.map(r=>
      '<div><small>'+safe(statNames[r.stat]??r.stat,esc)+'</small><strong>'+n(r.baseline)+'</strong><span>Recent-game mean'+
      (r.observations?.length>1?' · market moved '+(r.estimate-r.observations[0].estimate>=0?'+':'')+n(r.estimate-r.observations[0].estimate):'')+'</span></div>').join('')+'</div></section>':'';
    const proplineSources=p.sportsbook.filter(m=>m.source==='PropLine').map(m=>
      '<p>'+safe(statNames[m.stat]??m.stat,esc)+': '+safe((m.bookmakerNames??[]).join(', ')||'Sportsbook names unavailable',esc)+
      ' · Provider observed '+safe(when(m.providerObservedAt),esc)+
      ' · Original bookmaker time '+safe(when(m.bookmakerPublishedAt),esc)+'</p>').join('');
    const technical='<details class="player-market-technical"><summary>Quote and capture details</summary>'+
      proplineSources+
      (p.sportsbook.length?'<h4>Sportsbook quotes</h4>'+table(['Stat','Bookmaker','Line','Over / Under','Updated'],p.sportsbook.flatMap(m=>(m.quotes??[]).map(q=>[
        safe(statNames[m.stat]??m.stat,esc),safe(q.bookmakerName??q.bookmaker,esc),n(q.line),n(q.over)+' / '+n(q.under),safe(when(q.sourceUpdatedAt),esc)]))):'')+
      p.exchange.map(r=>'<h4>'+safe(statNames[r.stat]??r.stat,esc)+'</h4>'+
        ((r.observations??[]).length?table(['Captured','Median threshold'],r.observations.map(o=>[safe(when(o.created),esc),n(o.estimate)])):'')+
        table(['Threshold','Yes bid','Yes ask','Updated'],(r.thresholds??[]).map(q=>[n(q.line),n(q.bid),n(q.ask),safe(when(q.at),esc)]))+
        ((r.history??[]).length?table(['Prior week','Observed yards'],r.history.map(h=>[safe(h.week,esc),n(h.yards)])):'')).join('')+
      (p.touchdowns.length?table(['TD probability','Yes bid','Yes ask','Updated'],p.touchdowns.map(r=>[n(r.probability*100)+'%',n(r.bid),n(r.ask),safe(when(r.at),esc)])):'')+
      '<p>Expected outputs require a supported 5B distribution fit. Unavailable and stale values do not enter points.</p></details>';
    const missing=p.missingStats.length?'<p><strong>Missing priced means:</strong> '+p.missingStats.map(s=>safe(statNames[s]??s,esc)).join(', ')+'</p>':'';
    const unsupported=p.unsupportedScoring.length?'<details><summary>Scoring rules outside the model ('+p.unsupportedScoring.length+')</summary><p>'+p.unsupportedScoring.map(s=>safe(s,esc)).join(', ')+'</p></details>':'';
    const fullNote=corePoints!==null?(p.projectedPoints===null?
      '<p>Full league projection unavailable: unsupported scoring rules are omitted from the core market projection.</p>':
      '<p>Full league projection available under supported scoring rules.</p>'):'';
    const breakdown=p.includedStats.length?'<p><strong>Points include:</strong> '+p.includedStats.map(s=>safe(statNames[s]??s,esc)).join(', ')+
      (p.bonuses.length?', '+p.bonuses.map(b=>safe(b.key,esc)).join(', '):'')+'</p>':'';
    const search=[p.name,p.position,team.name,opponent.name,...p.sportsbook.map(m=>statNames[m.stat]),...p.exchange.map(r=>statNames[r.stat])].filter(Boolean).join(' ').toLowerCase();
    return '<details class="player-market-card" data-player-profile data-position="'+safe(p.position??'',esc)+'" data-team="'+safe(p.team??'',esc)+'" data-search="'+safe(search,esc)+'"><summary>'+
      (rank?'<span class="player-market-rank">#'+rank+'</span>':'')+portrait+'<span class="player-market-name"><strong>'+safe(p.name,esc)+'</strong><small>'+safe(p.position??'Unverified position',esc)+' · '+
      '<span class="player-market-team">'+logo+safe(team.name||'Team unverified',esc)+'</span> · vs '+safe(opponent.name||'opponent unverified',esc)+'</small></span>'+
      '<span class="player-market-score"><strong>'+status+'</strong><small>'+safe(statusCaption,esc)+'</small></span><span class="player-market-arrow" aria-hidden="true">⌄</span></summary>'+
      '<div class="player-market-body">'+(p.playerId?'<button class="player-market-open-profile" data-player="'+safe(p.playerId,esc)+'">Open full player profile →</button>':'')+'<section class="player-market-detail player-market-expectations"><h3>Market expectations</h3>'+breakdown+missing+unsupported+fullNote+
      (!p.playerId?'<p>Player identity could not be verified against Sleeper; no fantasy points are assigned.</p>':'')+
      (!p.includedStats.length?'<p>'+(p.archived?'Archived pregame statistics are shown below. Current fantasy points need fresh sportsbook means.':'Fantasy points need supported sportsbook statistical means.')+'</p>':'')+'</section>'+propDetails+historical+technical+'</div></details>';
  };
  const ranked=profiles.filter(p=>(p.coreProjectedPoints??p.projectedPoints??null)!==null),
    partial=profiles.filter(p=>(p.coreProjectedPoints??p.projectedPoints??null)===null);
  return '<section class="player-market-page"><div class="player-market-intro"><div><span class="eyebrow">PLAYER MARKET INTELLIGENCE</span><h2>Player outlooks</h2><p>One player, every available market. Core projections use supported sportsbook means and your league scoring; omitted rules are labeled separately.</p></div><span>'+rankedCount+' ranked · '+profiles.length+' covered</span></div><player-market-browser>'+controls+
    (ranked.length?'<div class="player-market-section"><h3>Core market projections</h3><p>Ranked only when every required core statistic has a supported mean. Full league points remain separate when scoring rules are omitted.</p>'+ranked.map((p,i)=>card(p,i+1)).join('')+'</div>':
      '<div class="player-market-empty"><h3>No complete core projections yet</h3><p>Current sportsbook coverage does not support a comparable core player ranking. Browse the available stat markets below; Kalshi thresholds are not fantasy-point means.</p></div>')+
    (partial.length?'<div class="player-market-section"><h3>Market observations</h3><p>Partial points are labeled by included stats and are not ranked against complete core projections.</p>'+partial.map(p=>card(p,0)).join('')+'</div>':
      '<p class="player-market-empty">No player markets are available for this week and game selection.</p>')+
    '</player-market-browser></section>';
}
