import {teamIdentity} from './nfl-teams.js';
import {headshotUrl} from './player-market-projection.js';

const statNames={pass_yd:'Passing yards',pass_td:'Passing touchdowns',pass_int:'Passing interceptions',
  rush_yd:'Rushing yards',rush_td:'Rushing touchdowns',rec_yd:'Receiving yards',
  rec_td:'Receiving touchdowns',rec:'Receptions'};
const n=value=>Number.isFinite(value)?value.toFixed(1):'—';
const when=value=>Number.isFinite(Date.parse(value))?new Date(value).toLocaleString():'Time unavailable';
const safe=(value,esc)=>esc(String(value??''));
const table=(headers,rows)=>'<div class="table-wrap"><table><thead><tr>'+headers.map(h=>'<th scope="col">'+h+'</th>').join('')+
  '</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(cell=>'<td>'+cell+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';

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
    const status=p.projectedPoints!==null?n(p.projectedPoints)+' pts':p.partialPoints!==null?n(p.partialPoints)+' covered pts':'No points estimate';
    const cover=p.sportsbook.length+' sportsbook stat'+(p.sportsbook.length===1?'':'s')+' · '+
      p.exchange.length+' Kalshi stat'+(p.exchange.length===1?'':'s')+(p.touchdowns.length?' · '+p.touchdowns.length+' TD contract'+(p.touchdowns.length===1?'':'s'):'');
    const sportsbook=p.sportsbook.length?'<div class="player-market-detail"><h3>Sportsbook markets</h3><p>A posted line is a betting threshold. Expected output appears only when the 5B distribution fit is supported.</p>'+
      table(['Stat','Market line','Estimated mean','Books','Freshness'],p.sportsbook.map(m=>[
        safe(statNames[m.stat]??m.stat,esc),n(m.consensusLine),Number.isFinite(m.expected)&&m.status==='available'&&m.freshness==='current'?n(m.expected):'Unavailable',
        safe(m.bookmakerCount??0,esc),safe(m.freshness??'unknown',esc)]))+
      '<details><summary>Original sportsbook quotes and timestamps</summary>'+table(['Stat','Bookmaker','Line','Over / Under','Updated'],p.sportsbook.flatMap(m=>(m.quotes??[]).map(q=>[
        safe(statNames[m.stat]??m.stat,esc),safe(q.bookmakerName??q.bookmaker,esc),n(q.line),n(q.over)+' / '+n(q.under),safe(when(q.sourceUpdatedAt),esc)])))+'</details></div>':'';
    const exchange=p.exchange.length?'<div class="player-market-detail"><h3>Kalshi yardage observations</h3><p>These are interpolated median thresholds, not statistical means or fantasy projections.</p>'+
      table(['Stat','Median threshold','Movement','Recent mean','Quote time'],p.exchange.map(r=>[
        safe(statNames[r.stat]??r.stat,esc),n(r.estimate),
        r.observations?.length>1?(r.estimate-r.observations[0].estimate>=0?'+':'')+n(r.estimate-r.observations[0].estimate)+' since first capture':'One capture',
        n(r.baseline),safe(when(r.created),esc)]))+
      '<details><summary>Capture history, contract prices and recent games</summary>'+p.exchange.map(r=>
        '<h4>'+safe(statNames[r.stat]??r.stat,esc)+'</h4>'+
        ((r.observations??[]).length>1?table(['Captured','Median threshold'],r.observations.map(o=>[safe(when(o.created),esc),n(o.estimate)])):'')+
        table(['Threshold','Yes bid','Yes ask','Updated'],(r.thresholds??[]).map(q=>[n(q.line),n(q.bid),n(q.ask),safe(when(q.at),esc)]))+
        ((r.history??[]).length?table(['Prior week','Observed yards'],r.history.map(h=>[safe(h.week,esc),n(h.yards)])):'<p>No comparable prior-game scores available.</p>')).join('')+'</details></div>':'';
    const touchdowns=p.touchdowns.length?'<div class="player-market-detail"><h3>Kalshi anytime touchdown</h3><p>Probability of at least one scoring touchdown; this does not establish an expected touchdown count.</p>'+
      table(['Probability','Yes bid','Yes ask','Updated'],p.touchdowns.map(r=>[n(r.probability*100)+'%',n(r.bid),n(r.ask),safe(when(r.at),esc)]))+'</div>':'';
    const missing=p.missingStats.length?'<p><strong>Missing priced means:</strong> '+p.missingStats.map(s=>safe(statNames[s]??s,esc)).join(', ')+'</p>':'';
    const unsupported=p.unsupportedScoring.length?'<p><strong>League scoring excluded:</strong> '+p.unsupportedScoring.map(s=>safe(s,esc)).join(', ')+'</p>':'';
    const breakdown=p.includedStats.length?'<p><strong>Points include:</strong> '+p.includedStats.map(s=>safe(statNames[s]??s,esc)).join(', ')+
      (p.bonuses.length?', '+p.bonuses.map(b=>safe(b.key,esc)).join(', '):'')+'</p>':'';
    const search=[p.name,p.position,team.name,opponent.name,...p.sportsbook.map(m=>statNames[m.stat]),...p.exchange.map(r=>statNames[r.stat])].filter(Boolean).join(' ').toLowerCase();
    return '<details class="player-market-card" data-player-profile data-position="'+safe(p.position??'',esc)+'" data-team="'+safe(p.team??'',esc)+'" data-search="'+safe(search,esc)+'"><summary>'+
      (rank?'<span class="player-market-rank">#'+rank+'</span>':'')+portrait+'<span class="player-market-name"><strong>'+safe(p.name,esc)+'</strong><small>'+safe(p.position??'Unverified position',esc)+' · '+
      '<span class="player-market-team">'+logo+safe(team.name||'Team unverified',esc)+'</span> · vs '+safe(opponent.name||'opponent unverified',esc)+'</small></span>'+
      '<span class="player-market-score"><strong>'+status+'</strong><small>'+safe(cover,esc)+'</small></span><span class="player-market-arrow" aria-hidden="true">⌄</span></summary>'+
      '<div class="player-market-body"><div class="player-market-coverage"><strong>'+(p.projectedPoints!==null?'Complete market-implied outlook':p.partialPoints!==null?'Partial market-implied points':'No fantasy-point estimate')+'</strong>'+breakdown+missing+unsupported+
      (!p.playerId?'<p>Player identity could not be verified against Sleeper; no fantasy points are assigned.</p>':'')+'</div>'+sportsbook+exchange+touchdowns+'</div></details>';
  };
  const ranked=profiles.filter(p=>p.projectedPoints!==null),partial=profiles.filter(p=>p.projectedPoints===null);
  return '<section class="player-market-page"><div class="player-market-intro"><div><span class="eyebrow">PLAYER MARKET INTELLIGENCE</span><h2>Player outlooks</h2><p>One player, every available market. Complete estimates use your league scoring and supported market distributions.</p></div><span>'+rankedCount+' ranked · '+profiles.length+' covered</span></div><player-market-browser>'+controls+
    (ranked.length?'<div class="player-market-section"><h3>Ranked projections</h3><p>Complete market-implied fantasy points under this league’s scoring.</p>'+ranked.map((p,i)=>card(p,i+1)).join('')+'</div>':
      '<div class="player-market-empty"><h3>No complete fantasy projections yet</h3><p>Current sportsbook coverage does not support a full league-scored player ranking. Browse the available stat markets below; Kalshi thresholds are not fantasy-point means.</p></div>')+
    (partial.length?'<div class="player-market-section"><h3>Market observations</h3><p>Partial points are labeled by included stats and are not ranked against complete projections.</p>'+partial.map(p=>card(p,0)).join('')+'</div>':
      '<p class="player-market-empty">No player markets are available for this week and game selection.</p>')+
    '</player-market-browser></section>';
}
