import {teamIdentity} from './nfl-teams.js';
import {headshotUrl} from './player-market-projection.js';
import {nflWeek} from './week-refresh.js';
import {rivalryHome} from './rivalry-home.js';
let lastWeekThumb=null;

const icon = (path) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
const icons = {
  home: icon('<path d="m3 10 9-7 9 7v10H15v-6H9v6H3Z"/>'),
  matchups: icon('<path d="M4 6h16M4 18h16M7 3v6m10-6v6M4 10h16v11H4z"/>'),
  league: icon('<path d="m12 2 9 5-9 5-9-5 9-5Zm-9 10 9 5 9-5M3 17l9 5 9-5"/>'),
  playoffs: icon('<path d="M6 3h12v7a6 6 0 0 1-12 0V3ZM6 6H3v3a4 4 0 0 0 4 4m11-7h3v3a4 4 0 0 1-4 4M12 16v5m-5 0h10"/>'),
  players: icon('<circle cx="9" cy="7" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m3-11a3 3 0 0 1 0 6m-1 2a5 5 0 0 1 4 5"/>'),
  market: icon('<path d="M3 19h18M5 15l4-5 4 3 6-8"/>'),
  roster: icon('<path d="M4 21V13h4v8m2 0V8h4v13m2 0V3h4v18"/>'),
  kdst: icon('<path d="M12 2 4 5v6c0 5 3 8 8 11 5-3 8-6 8-11V5l-8-3Zm-4 9 3 3 5-5"/>'),
  trades: icon('<path d="M4 7h16m-4-4 4 4-4 4M20 17H4m4-4-4 4 4 4"/>'),
  history: icon('<path d="M3 12a9 9 0 1 0 3-6M3 3v4h4m5 0v5l4 2"/>'),
  search: icon('<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>'),
  menu: icon('<path d="M4 6h16M4 12h16M4 18h16"/>'),
  bell: icon('<path d="M18 8a6 6 0 0 0-12 0c0 7-3 8-3 9h18c0-1-3-2-3-9m-8 12a2 2 0 0 0 4 0"/>'),
};
const nav = [
  ['MY FANTASY', [['overview','Home','home'],['profile','My team','players'],['matchups','Matchups','matchups'],['lab','Playoffs','playoffs']]],
  ['LEAGUE', [['standings','Standings','league'],['managers','Managers','players'],['rivalries','Rivalries','trades'],['history','League history','history']]],
  ['RESEARCH', [['players','Players','players'],['market','Markets','market'],['roster','Team overview','roster'],['boom','Boom tracker','market'],['trades','Trades','trades']]],
  ['ROSTER INTELLIGENCE', [['kdst','D/ST & Kicker','kdst']]],
];
const related = {};
const teamColors={ARI:'#97233f',ATL:'#a71930',BAL:'#241773',BUF:'#00338d',CAR:'#0085ca',CHI:'#0b162a',CIN:'#fb4f14',CLE:'#4d2b1a',DAL:'#003594',DEN:'#fb4f14',DET:'#0076b6',GB:'#203731',HOU:'#03202f',IND:'#002c5f',JAX:'#006778',KC:'#e31837',LA:'#003594',LAC:'#0080c6',LV:'#8a929b',MIA:'#008e97',MIN:'#4f2683',NE:'#002244',NO:'#b49a61',NYG:'#0b2265',NYJ:'#125740',PHI:'#004c54',PIT:'#c99700',SEA:'#164b69',SF:'#aa0000',TB:'#d50a0a',TEN:'#0c2340',WAS:'#5a1414'};
const sections = {overview:[['overview','Home'],['profile','My team'],['matchups','Matchups']],standings:[['standings','Standings'],['managers','Managers'],['rivalries','Rivalries']],lab:[['lab','Playoff intelligence'],['matchups','Matchup outlook']],roster:[['roster','Team overview'],['players','Players'],['trades','Trades'],['boom','Boom tracker']],market:[['market','NFL Slate & Player Profiles'],['players','Player research']],history:[['history','League history'],['rivalries','Rivalry atlas']],kdst:[['kdst','D/ST & Kicker']]};
function group(page){return ['overview','matchups'].includes(page)?'overview':['standings','managers','profile'].includes(page)?'standings':['roster','players','trades','boom'].includes(page)?'roster':page==='lab'?'lab':page==='market'?'market':page==='kdst'?'kdst':'history';}
export function premiumShell(c,content){
  const {D,T,page,selected,me,asOf,homeWeekPinned,busy}=c.state(), own=T.find(t=>t.id===(me??selected)), current=related[page]||page, section=group(page);
  const navMarkup=nav.map(([label,items])=>`<div class="premium-nav-group"><span>${label}</span>${items.map(([id,name,glyph])=>`<button data-page="${id}" ${current===id?'aria-current="page"':''}>${icons[glyph]}<span>${name}</span></button>`).join('')}</div>`).join('');
  const options=`<option value="current" ${!homeWeekPinned?'selected':''}>Week ${nflWeek(D)}</option>`+Array.from({length:c.completed(D)},(_,i)=>`<option value="${i+1}" ${homeWeekPinned&&asOf===i+1?'selected':''}>Week ${i+1}</option>`).join('');
  const weekKeys=[...Array.from({length:c.completed(D)},(_,i)=>String(i+1)),'current'],selectedKey=homeWeekPinned?String(asOf):'current',selectedIndex=Math.max(0,weekKeys.indexOf(selectedKey));
  const windowStart=Math.max(0,Math.min(selectedIndex-2,weekKeys.length-5)),windowKeys=weekKeys.slice(windowStart,windowStart+5);
  const thumbIndex=windowKeys.indexOf(selectedKey),thumbFrom=lastWeekThumb??thumbIndex;lastWeekThumb=thumbIndex;
  const weekTrack=`<span class="rv-wk" role="group" aria-label="Week"><i class="rv-wk-thumb" aria-hidden="true" style="--from:${thumbFrom};--to:${thumbIndex}" data-from="${thumbFrom}" data-to="${thumbIndex}"></i>${windowKeys.map(key=>`<button type="button" data-week-pick="${key}" aria-pressed="${key===selectedKey}">${key==='current'?nflWeek(D):key}</button>`).join('')}</span>`;
  const routeTabs=sections[section]||[[page,page]];
  return `<div class="premium-app"><aside class="premium-sidebar" aria-label="Main navigation"><button class="premium-logo" data-page="overview"><span class="premium-logo-mark">R</span><span>RIVALRY</span></button><nav>${navMarkup}</nav><button class="premium-sidebar-team" data-action="import" aria-label="Change league">${own?c.avatar(own):''}<span><strong>${c.esc(own?.name||'Choose team')}</strong><small>${c.esc(D.league.name)}</small></span><span aria-hidden="true">⌄</span></button></aside><div class="premium-workspace"><header class="premium-topbar"><button class="premium-menu" data-action="toggle-sidebar" aria-label="Toggle sidebar" aria-expanded="true">${icons.menu}</button><button class="premium-mobile-logo" data-page="overview">RIVALRY</button><button class="premium-search" data-action="global-search" aria-label="Search players or teams…">${icons.search}<span>Search players or teams…</span><kbd>⌘ K</kbd></button><div class="premium-top-actions"><button data-action="feed" aria-label="Open activity feed">${icons.bell}</button><span class="premium-me" aria-hidden="true">${own?c.avatar(own):'TS'}</span></div></header><div class="premium-context"><button data-action="import" class="premium-league-select"><strong>${c.esc(D.league.name)}</strong><span>Change league⌄</span></button><div class="premium-week-group"><span class="premium-season">${c.esc(D.league.season)} season</span><div class="premium-week-glass"><button data-action="week-previous" aria-label="Previous week" ${homeWeekPinned&&asOf<=1||!c.completed(D)?'disabled':''}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="m14.5 5-7 7 7 7" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button><select id="asof" class="rv-wk-select" aria-label="Select week" tabindex="-1">${options}</select>${weekTrack}<button data-action="week-next" aria-label="Next week" ${!homeWeekPinned?'disabled':''}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="m9.5 5 7 7-7 7" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div>${asOf<c.completed(D)?'<button class="premium-current-week" data-action="current-week">Current week</button>':''}<button class="premium-sync" data-action="refresh" ${busy?'disabled':''} aria-label="${busy?'Syncing league':'Sync league'}"><span aria-hidden="true">↻</span> ${busy?'Syncing':'Sync'}</button></div></div><nav class="section-nav premium-section-nav" aria-label="Section navigation">${routeTabs.map(([id,label])=>`<button data-page="${id}" ${page===id?'aria-current="page"':''}>${label}</button>`).join('')}</nav><main id="main" class="screen screen-${page}">${D.league.settings.league_average_match||D.league.settings.divisions?'<div class="notice">This league uses median games or divisions. Official seeding and playoff modeling are unavailable for this format.</div>':''}${content}<footer><span>Sleeper snapshot · ${c.esc(new Date(D.fetchedAt).toLocaleString())}</span><button data-action="quality">Data health</button><button data-action="method">How it works</button></footer></main></div><nav class="mobile-dock" aria-label="Mobile navigation">${[['overview','Home','home'],['matchups','Matchups','matchups'],['standings','League','league'],['players','Players','players'],['market','Markets','market']].map(([id,label,glyph])=>`<button data-page="${id}" ${current===id?'aria-current="page"':''}><span>${icons[glyph]}</span>${label}</button>`).join('')}</nav></div>`;
}
function result(a,b){const ap=Number(a?.points),bp=Number(b?.points);return Number.isFinite(ap)&&Number.isFinite(bp)?`${ap.toFixed(1)} – ${bp.toFixed(1)}`:'Scores pending';}
function scheduleGames(schedule,week){
  const teams=schedule?.weeks?.[week]||[];
  const games=[];
  for(let i=0;i+1<teams.length;i+=2){
    if(typeof teams[i]==='string'&&typeof teams[i+1]==='string')games.push([teams[i],teams[i+1]]);
  }
  return games;
}
export {rivalryHome as premiumHome};
