import {teamIdentity} from './nfl-teams.js';
import {headshotUrl} from './player-market-projection.js';
import {nflWeek} from './week-refresh.js';

const colors={ARI:'#97233f',ATL:'#a71930',BAL:'#403271',BUF:'#24539b',CAR:'#0085ca',CHI:'#284368',CIN:'#c75924',CLE:'#765136',DAL:'#365d94',DEN:'#cb592a',DET:'#227c9e',GB:'#2b6447',HOU:'#345b74',IND:'#3b70a0',JAX:'#267c80',KC:'#b83845',LA:'#3359a3',LAC:'#3087b5',LV:'#777f8c',MIA:'#168e96',MIN:'#654398',NE:'#456786',NO:'#9b855d',NYG:'#31518b',NYJ:'#14634b',PHI:'#246d70',PIT:'#a68028',SEA:'#2b6882',SF:'#9a323b',TB:'#a13b40',TEN:'#415b88',WAS:'#833e40'};
export const teamColor=code=>colors[code]||'#3c536a';
const displayName=p=>p.full_name||[p.first_name,p.last_name].filter(Boolean).join(' ');
const initials=name=>name.split(/\s+/).slice(0,2).map(word=>word[0]||'').join('').toUpperCase();
const status=(complete,started)=>complete?'Final':started?'Live Sleeper score':'Scheduled';

export function rivalryHome(c){
  const {D,T,selected,asOf,homeWeekPinned,projectionPack,personalized,sampleMode}=c.state();
  const own=T.find(team=>team.id===selected)||T[0];
  if(!own)return '<section class="rv-empty">No team data is available for this league.</section>';
  const completed=c.completed(D),week=Math.max(1,homeWeekPinned?asOf:nflWeek(D));
  const pairs=c.pairs(D.weeks[week-1]||[]),match=pairs.find(pair=>pair.some(row=>row.roster_id===own.id));
  const ours=match?.find(row=>row.roster_id===own.id),theirs=match?.find(row=>row.roster_id!==own.id),opponent=T.find(team=>team.id===theirs?.roster_id);
  const ranked=[...T].sort((a,b)=>b.wins+.5*b.ties-a.wins-.5*a.ties||b.pf-a.pf),rank=ranked.findIndex(team=>team.id===own.id)+1;
  const complete=week<=completed,started=complete||!!match?.some(row=>Number(row.points)>0||Object.values(row.players_points||{}).some(points=>Number(points)!==0));
  const projections=!complete&&String(projectionPack?.league)===String(D.league.league_id)&&String(projectionPack?.season)===String(D.league.season)&&Number(projectionPack?.week)===week?projectionPack.points:null;
  const projected=id=>{const value=projections?.[id];return value!=null&&Number.isFinite(Number(value))?Number(value):null};
  const lineupProjection=ids=>ids?.length&&ids.every(id=>projected(id)!=null)?ids.reduce((sum,id)=>sum+projected(id),0):null;
  const score=row=>started&&row?.points!=null&&Number.isFinite(Number(row.points))?c.f(Number(row.points)):'—';
  const roster=D.rosters.find(row=>row.roster_id===own.id),starters=ours?.starters?.length?ours.starters:(roster?.starters||[]);
  const rivalRoster=D.rosters.find(row=>row.roster_id===opponent?.id),rivalStarters=theirs?.starters?.length?theirs.starters:(rivalRoster?.starters||[]);
  const ourProjection=lineupProjection(starters),rivalProjection=lineupProjection(rivalStarters);
  const projectionSummary=complete?'':projections?`<div class="rv-matchup-projection"><span>Projected points</span><strong>${ourProjection!=null?c.f(ourProjection):'—'} <i>vs</i> ${rivalProjection!=null?c.f(rivalProjection):'—'}</strong><small>${c.esc(projectionPack.source)} · complete lineups only</small></div>`:'<div class="rv-matchup-projection"><span>Projected points unavailable</span><button data-action="projection-import">Import weekly projections ↗</button></div>';
  const schedule=D.nflSchedule?.weeks?.[week]||[];
  const games=[];for(let i=0;i+1<schedule.length;i+=2)if(typeof schedule[i]==='string'&&typeof schedule[i+1]==='string')games.push([schedule[i],schedule[i+1]]);
  const starterTeams=new Set(starters.map(id=>D.players?.[id]?.team).filter(Boolean));
  const playerCard=(id,index)=>{
    const p=D.players?.[id]||{},name=displayName(p)||id,team=teamIdentity(p.team),logo=team.logo,photo=p.position==='DEF'?logo:headshotUrl(id),actual=ours?.players_points?.[id];
    const game=games.find(pair=>pair.includes(team.abbr)),other=game?.find(code=>code!==team.abbr),op=other?teamIdentity(other):null;
    const actualScore=started&&actual!=null&&Number.isFinite(Number(actual))?Number(actual):null,estimate=!complete?projected(id):null;
    const pointLabel=actualScore!=null?'Points':estimate!=null?'Projected points':started?'No verified score':'Projection unavailable';
    return `<button class="rv-player-card" data-player="${c.esc(id)}" data-nfl-team="${c.esc(team.abbr||'FA')}" style="--team:${colors[team.abbr]||'#3c536a'}" aria-label="Open ${c.esc(name)} profile"><span class="rv-player-art"><span class="rv-player-fallback">${c.esc(initials(name))}</span>${logo?`<img class="rv-team-mark" src="${c.esc(logo)}" alt="" loading="lazy" onerror="this.remove()">`:''}${photo?`<img class="rv-player-cutout" src="${c.esc(photo)}" alt="" loading="lazy" onload="this.parentElement.querySelector('.rv-player-fallback')?.remove()" onerror="this.remove()">`:''}</span><span class="rv-player-info"><strong>${c.esc(name)}</strong><small>${c.esc(D.league.roster_positions?.[index]||p.position||'Player')} · ${c.esc(team.abbr||'FA')}${op?` · vs ${c.esc(op.abbr)}`:''}</small><b>${actualScore!=null?c.f(actualScore):estimate!=null?c.f(estimate):'—'}</b><em>${pointLabel}</em></span>${p.injury_status?`<span class="rv-status">${c.esc(p.injury_status)}</span>`:''}</button>`;
  };
  const lastWeek=Math.min(completed,D.weeks.length),lastRows=D.weeks[lastWeek-1]||[],activity=[];
  if(match&&opponent)activity.push({kind:'mine',title:`${own.name} vs ${opponent.name}`,body:`Week ${week} · ${status(complete,started)}${started?` · ${score(ours)}–${score(theirs)}`:''}`,action:`data-match="${week}:${match[0].matchup_id}"`,team:own,time:`W${week}`});
  for(const pair of c.pairs(lastRows)){
    const [a,b]=pair;if(a.points==null||b.points==null||!Number.isFinite(Number(a.points))||!Number.isFinite(Number(b.points)))continue;
    const winner=Number(a.points)>=Number(b.points)?a:b,loser=winner===a?b:a,team=T.find(t=>t.id===winner.roster_id);if(!team)continue;
    activity.push({kind:pair.some(row=>row.roster_id===own.id)?'mine':'league',title:`${team.name} ${Number(a.points)===Number(b.points)?'tied':'won'}`,body:`${c.f(Number(winner.points))}–${c.f(Number(loser.points))} · Week ${lastWeek} final`,action:`data-match="${lastWeek}:${winner.matchup_id}"`,team,time:`W${lastWeek}`});
  }
  const ownLast=lastRows.find(row=>row.roster_id===own.id);
  for(const [id,points] of Object.entries(ownLast?.players_points||{}).filter(([id,value])=>ownLast.starters?.includes(id)&&value!=null&&Number.isFinite(Number(value))).sort((a,b)=>Number(b[1])-Number(a[1])).slice(0,2))activity.push({kind:'mine',title:`${c.player(id)} led your lineup`,body:`${c.f(Number(points))} actual fantasy points · Week ${lastWeek}`,action:`data-player="${c.esc(id)}"`,photo:headshotUrl(id),time:`W${lastWeek}`});
  for(const txn of (D.transactions||[]).filter(row=>row.status==='complete').slice(-6).reverse()){
    const id=Object.keys(txn.adds||{})[0];if(!id)continue;const team=T.find(t=>txn.roster_ids?.includes(t.id));
    activity.push({kind:txn.roster_ids?.includes(own.id)?'mine':'league',title:`${c.player(id)} added`,body:`${team?.name||'League transaction'} · ${txn.type||'waiver'}`,action:`data-player="${c.esc(id)}"`,photo:headshotUrl(id),time:txn.created?new Date(Number(txn.created)||txn.created).toLocaleDateString():''});
  }
  const feed=activity.slice(0,18).map(item=>`<button class="premium-feed-row" data-feed-kind="${item.kind}" ${item.action}><span class="premium-feed-media">${item.team?c.avatar(item.team):item.photo?`<img src="${c.esc(item.photo)}" alt="" loading="lazy" onerror="this.remove()">`:'•'}</span><span><strong>${c.esc(item.title)}</strong><small>${c.esc(item.body)}</small></span><time>${c.esc(item.time)}</time></button>`).join('');
  const gameCards=games.map((game,index)=>({game,index,relevant:game.some(team=>starterTeams.has(team))})).sort((a,b)=>Number(b.relevant)-Number(a.relevant)||a.index-b.index).slice(0,6).map(({game:[away,home]})=>{const a=teamIdentity(away),h=teamIdentity(home);return `<button class="rv-game-card premium-nfl-game" data-page="market" aria-label="Explore ${c.esc(a.name)} at ${c.esc(h.name)} markets"><span>${a.logo?`<img src="${c.esc(a.logo)}" alt="">`:''}<strong>${c.esc(a.abbr)}</strong></span><i>@</i><span>${h.logo?`<img src="${c.esc(h.logo)}" alt="">`:''}<strong>${c.esc(h.abbr)}</strong></span><small>${c.esc(a.abbr)} @ ${c.esc(h.abbr)} · Markets ↗</small></button>`}).join('');
  const greeting=personalized&&!sampleMode?`Good ${new Date().getHours()<12?'morning':new Date().getHours()<17?'afternoon':'evening'}, ${c.esc(own.manager)}.`:sampleMode?'Explore the sample league.':`Explore ${c.esc(D.league.name)}.`;
  return `<div class="rv-home"><div class="rv-home-head"><div><h1>${greeting}</h1><p>Week ${week} · ${c.esc(D.league.name)}${sampleMode?' · Sample league':''}</p></div><button data-action="myteam">${personalized?'Change manager':'Choose manager'}</button></div>
    <section class="rv-team-overview"><div>${c.avatar(own,true)}<span><strong>${c.esc(own.name)}</strong><small>${c.record(own)} · #${rank} in the standings</small></span></div><div><small>Expected wins</small><strong>${c.f(own.expected)}</strong></div><div><small>All-play rate</small><strong>${c.pct(own.ap)}</strong></div></section>
    <div class="rv-home-grid"><div class="rv-home-main"><section class="rv-matchup"><header><span><i class="rv-live-dot"></i>Your matchup · Week ${week}</span><button data-page="matchups">Matchup center ↗</button></header>${match?`<button class="rv-matchup-body" data-match="${week}:${match[0].matchup_id}"><span>${c.avatar(own)}<strong>${c.esc(own.name)}</strong><small>${c.record(own)}</small></span><b>${score(ours)}</b><i>VS</i><b>${score(theirs)}</b><span>${opponent?c.avatar(opponent):''}<strong>${c.esc(opponent?.name||'Opponent')}</strong><small>${opponent?c.record(opponent):''}</small></span></button><p>${complete?(ours?.points!=null&&theirs?.points!=null?'Final Sleeper scores':'Final · scores unavailable'):started?'Live Sleeper scores':'Scheduled · points appear when Sleeper records them'}</p>${projectionSummary}`:'<p>Matchup pairing unavailable for this week.</p>'}</section>
    <section class="rv-lineup"><header><h2>Starting lineup</h2><button data-page="roster">Team overview ↗</button></header><div class="rv-player-scroller">${starters.length?starters.map(playerCard).join(''):'<p>Starting lineup unavailable for this week.</p>'}</div><small>${complete?'Points are recorded Sleeper results. Missing scores remain unavailable.':projections?`Projections from ${c.esc(projectionPack.source)}; missing players remain unavailable.`:'Weekly projections are unavailable until a source is imported.'}</small></section>
    <div class="rv-bottom-grid"><section class="rv-standings"><header><h2>Standings</h2><button data-page="standings">Full table ↗</button></header>${ranked.slice(0,6).map((team,index)=>`<button class="rv-standing-row ${team.id===own.id?'selected':''}" data-team="${team.id}"><span>${index+1}</span>${c.avatar(team)}<strong>${c.esc(team.name)}</strong><span>${c.record(team)}</span><b>${c.f(team.pf)}</b></button>`).join('')}</section><section class="rv-slate"><header><h2>Week ${week} NFL slate</h2><button data-page="market">Markets ↗</button></header><div class="rv-game-scroller">${gameCards||'<p>NFL schedule unavailable for this week.</p>'}</div><small>Verified totals and implied scores are in Market Intelligence.</small></section></div></div>
    <aside class="premium-feed rv-feed"><header><h2>Feed</h2><button data-page="history">League history ↗</button></header><div class="premium-feed-filter" role="group" aria-label="Feed filter"><button data-feed-filter="mine" aria-pressed="true">My team</button><button data-feed-filter="league" aria-pressed="false">League</button><button data-feed-filter="nfl" aria-pressed="false">NFL</button></div><div class="premium-feed-list">${feed||'<p>No verified activity yet.</p>'}</div><p class="premium-feed-note">From imported Sleeper scores and transactions. NFL news is not connected.</p></aside></div></div>`;
}
