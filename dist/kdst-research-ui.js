import {kdstRows} from './kdst-ui.js';
import {planningWeeks,personalizedKdstPlan} from './kdst-planner.js';
import {teamIdentity,nflTeamCodes} from './nfl-teams.js';
import {kickoffUtc} from './kdst-data.js';
import {depthKickerForTeam} from './kdst-kickers.js';
import {officialDefenseStats,scoreSleeperDefenseActual,sleeperDefenseCode} from './kdst-sleeper.js';
import {leaguePoints} from './actual-ppg.js';
/* Finished games: Sleeper's bulk weekly stat lines, fetched once per season-week and scored with the league's own rules. */
const actualCache=new Map();
function loadActual(season,week){
  const key=season+':'+week,hit=actualCache.get(key);
  if(hit)return hit.data||null;
  if(typeof document==='undefined'||typeof fetch!=='function')return null;
  actualCache.set(key,{data:null,at:Date.now()});
  fetch(`https://api.sleeper.app/v1/stats/nfl/regular/${season}/${week}`,{signal:AbortSignal.timeout(15000)})
    .then(r=>{if(!r.ok)throw Error(r.status);return r.json()})
    .then(data=>{actualCache.set(key,{data:data&&typeof data==='object'?data:null,at:Date.now()});document.querySelector('#kdst-week')?.dispatchEvent(new Event('change',{bubbles:true}));})
    .catch(()=>{setTimeout(()=>actualCache.delete(key),120000);});
  return null;
}
const TEAM_COLOR={ARI:'#97233f',ATL:'#a71930',BAL:'#403271',BUF:'#24539b',CAR:'#0085ca',CHI:'#284368',CIN:'#c75924',CLE:'#765136',DAL:'#365d94',DEN:'#cb592a',DET:'#227c9e',GB:'#2b6447',HOU:'#345b74',IND:'#3b70a0',JAX:'#267c80',KC:'#b83845',LA:'#3359a3',LAC:'#3087b5',LV:'#777f8c',MIA:'#168e96',MIN:'#654398',NE:'#456786',NO:'#9b855d',NYG:'#31518b',NYJ:'#14634b',PHI:'#246d70',PIT:'#a68028',SEA:'#2b6882',SF:'#9a323b',TB:'#a13b40',TEN:'#415b88',WAS:'#833e40'};
let kdstPos='DEF';
if(typeof document!=='undefined')document.addEventListener('change',e=>{if(e.target?.name==='kdst-pos')kdstPos=e.target.value;});
if(typeof document!=='undefined'){
  const open=card=>{const t=card.closest('.kdst-cell')?.querySelector('template.kdst-popup'),d=document.querySelector('#dialog');if(!t||!d)return;
    d.className='rv-player-dialog kdst-dialog';d.dataset.pid='';
    d.innerHTML='<button class="close" data-action="close" aria-label="Close dialog">✕</button><h2>'+(card.getAttribute('aria-label')||'Forecast')+'</h2>';
    d.append(t.content.cloneNode(true));if(!d.open)d.showModal();d.scrollTop=0;};
  document.addEventListener('click',e=>{const c=e.target.closest?.('[data-kdst-open]');if(c)open(c);});
  document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches?.('[data-kdst-open]')){e.preventDefault();open(e.target);}});
}
const cityNick=name=>{const parts=String(name).split(' ');return parts.length>1?[parts.slice(0,-1).join(' '),parts.at(-1)]:['',String(name)];};
const espnHead=id=>id?`https://a.espncdn.com/i/headshots/nfl/players/full/${id}.png`:'';

const n=value=>Number.isFinite(value)?value.toFixed(1):'—';
const logo=team=>{const src=teamIdentity(team).logo;return src?`<img src="${src}" alt="" loading="lazy">`:'';};
const teamName=team=>teamIdentity(team).name;
const select=(id,label,values,current)=>`<label>${label}<select id="${id}">${values.map(([value,text])=>`<option value="${value}" ${value===current?'selected':''}>${text}</option>`).join('')}</select></label>`;
const scoringSignature=settings=>JSON.stringify(Object.entries(settings||{}).sort(([a],[b])=>a.localeCompare(b)));

export function renderKdstResearch({artifact,experimental,archiveStatus,data,week,currentWeek,mode='mean',range=[],filter='all',selected,sleeperPack,actualStats,esc}){
  if(!artifact?.projections?.length||String(data.league.season)!==String(artifact.projections[0].season))return '<section class="kdst-empty"><h2>D/ST & Kicker Intelligence</h2><p>No current-season model artifact is available. Historical results are not substituted for a forecast.</p></section>';
  const all=kdstRows(artifact,data),available=[...new Set(all.map(row=>row.week))].sort((a,b)=>a-b);
  const active=available.includes(week)?week:available[0];
  const planWeeks=planningWeeks(data.league,all,currentWeek,range,data.bracket||[]);
  const weeks=planWeeks.selected;
  const own=row=>row.owners?.some(owner=>Number(owner.rosterId)===Number(selected));
  const kind=row=>own(row)?'On your roster':row.owners?.length?'Rostered':'Unrostered now';
  const visible=row=>filter==='all'||filter==='mine'&&own(row)||filter==='available'&&!row.owners?.length;
  const sleeperValue=row=>{
    if(active!==currentWeek||!sleeperPack?.points)return null;
    const id=row.position==='DEF'?Object.entries(data.players||{}).find(([id,player])=>player.position==='DEF'&&player.team===row.team)?.[0]:row.owners?.length===1?row.owners[0].id:null;
    const value=id==null?null:sleeperPack.points[id];return Number.isFinite(value)?value:null;
  };
  const scoring=data.league.scoring_settings;
  const anyStarted=all.some(row=>row.week===active&&Number.isFinite(kickoffUtc(row))&&kickoffUtc(row)<=Date.now());
  const stats=actualStats??(anyStarted?loadActual(data.league.season,active):null);
  const actualOf=row=>{
    if(!stats||row.unavailable||row.week!==active)return null;
    if(row.position==='DEF'){
      const st=officialDefenseStats(stats[sleeperDefenseCode(row.team)]);if(!st)return null;
      const pts=scoreSleeperDefenseActual(st,scoring);if(pts==null)return null;
      const opp=officialDefenseStats(stats[sleeperDefenseCode(row.opponent)]);
      return {points:pts,stats:st,scored:opp?opp.pts_allow:null,allowed:st.pts_allow};
    }
    const code=sleeperDefenseCode(row.team);let best=null;
    for(const [id,player] of Object.entries(data.players||{})){
      if(player?.position!=='K'||sleeperDefenseCode(player.team)!==code)continue;
      const st=stats[id];if(!st||!(Number(st.gp)>0))continue;
      const k=Object.fromEntries(Object.entries(st).filter(([key,value])=>/^(fgm|fgmiss|xpm|xpmiss)/.test(key)&&Number.isFinite(Number(value))).map(([key,value])=>[key,Number(value)]));
      const attempts=Object.values(k).reduce((a,b)=>a+b,0),pts=leaguePoints(k,scoring)??0;
      if(!best||attempts>best.attempts)best={points:Math.round(pts*100)/100,stats:k,attempts,name:player.full_name||[player.first_name,player.last_name].filter(Boolean).join(' ')};
    }
    return best;
  };
  const shown=row=>{const a=actualOf(row);return a?a.points:row[mode];};
  const cards=position=>{
    const found=all.filter(row=>row.week===active&&row.position===position);
    const byTeam=new Map(found.map(row=>[row.team,row]));
    const order=position==='DEF'?nflTeamCodes():[...byTeam.keys()];
    const rows=order.map(team=>byTeam.get(team)||{team,position,week:active,unavailable:true,owners:[]}).filter(visible).sort((a,b)=>Number.isFinite(shown(b))-Number.isFinite(shown(a))||((shown(b)??-Infinity)-(shown(a)??-Infinity)));
    return rows.map(row=>{
      const locked=Number.isFinite(kickoffUtc(row))&&kickoffUtc(row)<=Date.now();
      const depthK=row.position==='K'?depthKickerForTeam(artifact.kickerDepth,row.team):null;
      const label=row.unavailable?'Bye or no scheduled forecast':row.status==='unavailable'?row.reason:locked?'Game started · archived forecast':kind(row);
      const act=actualOf(row);
      const value=act?n(act.points):Number.isFinite(row[mode])?n(row[mode]):'—';
      const sleeper=sleeperValue(row);
      const [city,nick]=cityNick(teamName(row.team));
      const kName=depthK?cityNick(depthK.name):null;
      const head=depthK?.espnId?espnHead(depthK.espnId):'';
      const mine=own(row),owned=row.owners?.length>0;
      const tag=row.unavailable?'':mine?['Yours','mine']:owned?['Rostered','taken']:['Free','free'];
      const lockTag=!row.unavailable&&locked?`<span class="kdst-final">${act?'Final':'Archived'}</span>`:'';
      const art=`<img class="rv-team-mark" src="${teamIdentity(row.team).logo||''}" alt="" loading="lazy" onerror="this.remove()">${head?`<img class="rv-player-cutout rv-pc-photo" src="${head}" alt="" loading="lazy" onerror="this.remove()">`:`<img class="rv-player-cutout rv-pc-logo" src="${teamIdentity(row.team).logo||''}" alt="" loading="lazy" onerror="this.remove()">`}`;
      const modeLabel=act?'Actual points':mode==='mean'?'Expected points':mode==='floor'?'Conservative points':'Upside points';
      const meta=row.unavailable?`${row.position==='DEF'?'D/ST':'K'} · ${esc(row.team)} · bye`:`${row.position==='DEF'?'D/ST':'K'} · ${esc(row.team)} · vs ${esc(row.opponent)}${act&&act.scored!=null&&act.allowed!=null?` · ${act.scored>act.allowed?'W':act.scored<act.allowed?'L':'T'} ${act.scored}–${act.allowed}`:''}`;
      const kick=Number.isFinite(kickoffUtc(row))?new Date(kickoffUtc(row)).toLocaleString('en-US',{weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'Kickoff time unavailable';
      const stat=(k,v)=>`<div><small>${k}</small><strong>${v}</strong></div>`;
      const span=Number.isFinite(row.floor)&&Number.isFinite(row.ceiling)&&row.ceiling>row.floor?`<div class="kdst-range" aria-hidden="true"><i style="left:${Math.max(0,Math.min(100,(((act?act.points:row.mean)-row.floor)/(row.ceiling-row.floor))*100)).toFixed(1)}%"></i></div><div class="kdst-range-l"><span>${n(row.floor)} low</span><span>${n(row.ceiling)} high</span></div>`:'';
      const breakdown=row.unavailable?'':`<template class="kdst-popup"><div class="premium-player-head rv-ph kdst-ph" data-team="${esc(teamIdentity(row.team).abbr)}" style="--player-team:${TEAM_COLOR[teamIdentity(row.team).abbr]||'#3c536a'}"><span class="rv-ph-art" aria-hidden="true"><img class="rv-ph-logo" src="${teamIdentity(row.team).logo||''}" alt="" onerror="this.remove()">${head?`<img class="rv-ph-cutout" src="${head}" alt="" onerror="this.remove()">`:`<img class="rv-ph-cutout rv-ph-cutout-logo" src="${teamIdentity(row.team).logo||''}" alt="" onerror="this.remove()">`}</span><span class="rv-ph-tags"><span class="rv-ph-slot">${row.position==='DEF'?'D/ST':'K'}</span>${tag?`<span class="rv-ph-slot">${tag[0]}</span>`:''}</span><span class="rv-ph-info"><strong aria-label="${esc(teamName(row.team))}">${(kName?kName[0]:city)?`<span class="rv-pf-first">${esc(kName?kName[0]:city)}</span>`:''}${esc(kName?kName[1]:nick)}</strong><span class="rv-ph-meta">${esc(teamName(row.team))}<i></i>vs ${esc(teamName(row.opponent))}<i></i>${esc(kick)}</span></span></div><div class="premium-profile-tabs" role="tablist" aria-label="Forecast details"><button role="tab" data-profile-tab="overview" aria-selected="true">Overview</button><button role="tab" data-profile-tab="matchup" aria-selected="false">Matchup breakdown</button></div><section data-profile-panel="overview"><div class="premium-player-summary">${act?stat('Actual points',value)+stat('Projected',n(row.mean))+stat('Difference',(act.points-row.mean>=0?'+':'−')+n(Math.abs(act.points-row.mean)))+stat('Roster status',esc(tag?tag[0]:'—')):stat(modeLabel,value)+stat('Low end',n(row.floor))+stat('High end',n(row.ceiling))+stat(sleeper!==null?'Sleeper · standard':'Roster status',sleeper!==null?n(sleeper):esc(tag?tag[0]:'—'))}</div>${span}<p>${act?`Final. Scored from the game’s actual stats under this league’s ${row.position==='DEF'?'defense':'kicking'} rules. The projection was made before kickoff.${act.scored!=null&&act.allowed!=null?` ${esc(teamName(row.team))} ${act.scored>act.allowed?'won':act.scored<act.allowed?'lost':'tied'} ${act.scored}–${act.allowed}.`:''}`:`${esc(label)}. ${row.position==='DEF'?'Scored under this league’s defense rules.':'Scored under this league’s kicking rules.'} The low and high end are the 10th and 90th percentile outcomes.`}</p>${sleeper!==null?`<p>Sleeper ${n(sleeper)} · standard</p>`:''}${depthK?`<p>Depth chart: ${esc(depthK.name)} · ${depthK.stale?'older snapshot':'rank 1'} · ${esc(depthK.capturedAt.slice(0,10))}</p>`:row.position==='K'?'<p>Starting kicker not verified</p>':''}</section><section data-profile-panel="matchup" hidden><div class="premium-player-summary kdst-evidence">${act&&row.position==='DEF'?stat('Sacks',`${act.stats.sack??0} <em>vs ${n(row.stats.def_sacks)}</em>`)+stat('Interceptions',`${act.stats.int??0} <em>vs ${n(row.stats.def_interceptions)}</em>`)+stat('Points allowed',`${act.allowed} <em>vs ${n(row.stats.pointsAllowed)}</em>`)+stat('Yards allowed',`${act.stats.yds_allow??'—'}`)+stat('Fumbles recovered',`${act.stats.fum_rec??0}`)+stat('Defensive TDs',`${act.stats.def_td??0}`)+stat('Safeties',`${act.stats.safe??0}`)+stat('Blocked kicks',`${act.stats.blk_kick??0}`):act&&row.position==='K'?(Object.entries(act.stats).filter(([,v])=>v).map(([k,v])=>stat(esc(k.replace(/^fgm_/,'FG made ').replace(/^fgmiss_/,'FG missed ').replace(/^xpm$/,'Extra points made').replace(/^xpmiss$/,'Extra points missed').replace(/_/g,'–')),v)).join('')||stat('Kicks','None recorded'))+(act.name?stat('Kicker',esc(act.name)):''):row.position==='DEF'?stat('Sacks',n(row.stats.def_sacks))+stat('Interceptions',n(row.stats.def_interceptions))+stat('Opponent points',n(row.stats.pointsAllowed))+stat('Opponent',esc(row.opponent)):stat('Opponent',esc(row.opponent))+stat('Week',row.week)}</div><p>${act?'Actual box-score stats from Sleeper, with the pregame projection shown for comparison.':row.position==='DEF'?'Expected team stats for this game, used to score the defense.':'Team field-goal and extra-point opportunities. Depth-chart rank does not confirm game-day active status or individual workload.'}</p><p>${esc(row.caveat)}${row.unsupported.length?' Unsupported scoring: '+esc(row.unsupported.join(', '))+'.':''}</p></section></template>`;
      const placeholder=row.unavailable?`<p class="kdst-note">${esc(teamName(row.team))} · No game forecast</p>`:'';
      return `<div class="kdst-cell${row.unavailable?' kdst-off':''}"><article class="rv-player-card rv-pc kdst-pc${mine?' kdst-mine':''}"${row.unavailable?'':' role="button" tabindex="0" data-kdst-open'} data-nfl-team="${esc(row.team)}" style="--team:${TEAM_COLOR[teamIdentity(row.team).abbr]||'#3c536a'}" aria-label="${esc(teamName(row.team))} ${row.position==='DEF'?'defense':'kicking unit'}, ${value} ${modeLabel.toLowerCase()}"><span class="rv-player-art">${art}</span><span class="rv-pc-slot">${row.position==='DEF'?'D/ST':'K'}</span>${tag?`<span class="rv-status kdst-tag-${tag[1]}">${tag[0]}</span>`:''}<span class="rv-player-info"><span class="rv-pc-name${(kName?kName[1]:nick).length>7?' long':''}"><small>${esc(kName?kName[0]:city)}</small><strong>${esc(kName?kName[1]:nick)}</strong></span><small>${meta}</small><b>${value}</b><em>${row.unavailable?'No forecast':modeLabel}</em>${act&&Number.isFinite(row[mode])?`<time>Projected ${n(row[mode])}</time>`:Number.isFinite(row.floor)?`<time>${n(row.floor)}–${n(row.ceiling)} range</time>`:''}</span>${lockTag}</article>${placeholder}${breakdown}</div>`;
    }).join('');
  };
  const experimentRows=(experimental?.season===Number(data.league.season)&&experimental?.week===active)
    ?(experimental.records||[]).filter(row=>row.week===active&&row.season===Number(data.league.season)):[];
  const experimentCompatible=Boolean(experimental?.scoring?.signature)&&scoringSignature(data.league.scoring_settings)===experimental.scoring.signature;
  const gated=(row)=>row?`${n(row.points)} pts · ${esc(row.model||row.status)}`:'—';
  const experimentSection=experimentRows.length?`<section id="kdst-experimental"><h2>Experimental model comparison</h2><p class="kdst-disclosure">Pregame joint-model snapshot captured ${esc(new Date(experimental.capturedAt).toLocaleString())}. Experimental means are not the champion forecast. ${experimentCompatible?'Scoring context: matching archived Sleeper rules.':'Archived scoring rules differ, so fantasy-point estimates are hidden for this league.'} ${experimental.marketGamesUsed?'Timestamped game markets were used.':'No timestamped sportsbook game markets were available.'} ${experimental.weatherInputsUsed?'Archived weather inputs were used.':'Weather was not used.'} Individual kicker availability was not verified.</p>${experimentCompatible?`<div class="kdst-exp-scroll" role="region" aria-label="Experimental prediction comparison" tabindex="0"><table class="kdst-exp-table"><thead><tr><th>Team</th><th>V1 D/ST</th><th>Experimental D/ST</th><th>Gated D/ST</th><th>V1 kicking unit</th><th>Experimental kicking unit</th><th>Gated kicking unit</th><th>Experimental kicker</th></tr></thead><tbody>${experimentRows.map(row=>`<tr><th>${esc(teamName(row.team))}<small>vs ${esc(teamName(row.opponent))}</small></th><td>${n(row.DEFV1?.points)}</td><td>${n(row.DEF?.points)}<small>${n(row.DEF?.p10)}–${n(row.DEF?.p90)}</small></td><td>${gated(row.DEFAdaptive)}</td><td>${n(row.KTeamV1?.points)}</td><td>${n(row.KTeam?.points)}<small>${n(row.KTeam?.p10)}–${n(row.KTeam?.p90)}</small></td><td>${gated(row.KTeamAdaptive)}</td><td>${row.kicker?.player?`${esc(row.kicker.player)} · ${n(row.kicker.points)} pts<small>${esc(row.kicker.availability)}</small>`:'Unavailable'}</td></tr>`).join('')}</tbody></table></div>`:'<p class="kdst-exp-blocked">Experimental fantasy-point comparisons are hidden because the archived scoring settings do not match this league.</p>'}</section>`:'';
  const historical=experimental?.historicalValidation;
  const historicalHtml=historical?`<div class="kdst-exp-scroll" role="region" aria-label="Retrospective model validation" tabindex="0"><table class="kdst-exp-table"><thead><tr><th>2026 holdout · ${esc(historical.scoringLeague)} rules</th><th>Sample</th><th>MAE</th><th>RMSE</th><th>Bias</th><th>CRPS</th><th>80% cover</th><th>80% width</th></tr></thead><tbody>${[['D/ST','DEF'],['Kicking unit','KTeam']].map(([label,key])=>{const row=historical.positions[key],joint=row?.joint,v1=row?.v1,adaptive=row?.adaptive;return [joint&&`<tr><th>${label} · joint experimental</th><td>${joint.n}</td><td>${n(joint.mae)}</td><td>${n(joint.rmse)}</td><td>${n(joint.bias)}</td><td>${n(joint.crps)}</td><td>${n(joint.intervals?.['80%']?.coverage*100)}%</td><td>${n(joint.intervals?.['80%']?.meanWidth)}</td></tr>`,v1&&`<tr><th>${label} · V1 champion</th><td>${v1.n}</td><td>${n(v1.mae)}</td><td>${n(v1.rmse)}</td><td>${n(v1.bias)}</td><td>${n(v1.crps)}</td><td>${n(v1.intervals?.['80%']?.coverage*100)}%</td><td>${n(v1.intervals?.['80%']?.meanWidth)}</td></tr>`,adaptive&&`<tr><th>${label} · adaptive candidate</th><td>${adaptive.n}</td><td>${n(adaptive.mae)}</td><td>${n(adaptive.rmse)}</td><td>${n(adaptive.bias)}</td><td>${n(adaptive.crps)}</td><td>${n(adaptive.intervals?.['80%']?.coverage*100)}%</td><td>${n(adaptive.intervals?.['80%']?.meanWidth)}</td></tr>`].filter(Boolean).join('')}).join('')}</tbody></table></div><p>Same-case retrospective 2026 comparison; lower error is better. Candidate models remain experimental and are not promoted unless chronological validation demonstrates a gain.</p>`:'';
  const archiveNotice=archiveStatus?.status==='paused'?`<p class="kdst-warning" role="status">Pregame model/input archiving is paused: ${esc(archiveStatus.reason||'D1 quota health has not been verified.')}</p>`:archiveStatus?.status==='scheduled'?'<p class="kdst-disclosure" role="status">Pregame input archive is scheduled. Prediction generation and D1 persistence still require verification.</p>':'<p class="kdst-warning" role="status">Pregame archive status is unavailable; experimental snapshots are not live forecasts.</p>';
  const weekly=(position)=>`<section class="kdst-pos kdst-pos-${position}"><div class="kdst-grid">${cards(position)||'<p class="kdst-note">No teams match this filter.</p>'}</div></section>`;
  const plan=(position)=>{
    const result=personalizedKdstPlan(all,weeks,position,selected,{mode});
    const line=item=>item?.weekly?.map(row=>row?`<span>W${row.week} ${esc(teamName(row.team))} · ${n(row.value)}</span>`:`<span>No eligible forecast</span>`).join('')||'';
    const block=(title,item,detail)=>`<div class="kdst-plan"><span>${title}</span><strong>${item?.total===null||!item?'Unavailable':n(item.total)+' supported pts'}</strong><small>${detail}</small><div>${line(item)}</div></div>`;
    const current=result.currentStart,free=result.availableStart;
    return `<section class="kdst-plan-group"><h3>${position==='DEF'?'Defense':'Kicking unit'}</h3><p>${current?`Start from roster: <strong>${esc(teamName(current.team))}</strong> · ${n(current[mode])} supported pts`:'No verified eligible roster option in the selected week.'}${free?` Best unrostered option now: ${esc(teamName(free.team))} · ${n(free[mode])} supported pts; acquisition is uncertain.`:''}</p>${block('Keep your current roster',result.current,`Current roster: ${result.owned.length?result.owned.map(team=>esc(teamName(team))).join(' + '):'none identified'}`)}${block('Add one unrostered option',result.addOne,result.addOne?`Potential pickup: ${esc(teamName(result.addOne.acquire))}. ${result.marginalBenchGain===null?'No comparable roster baseline.':`Estimated gain ${n(result.marginalBenchGain)} points before bench-spot cost.`}`:'No eligible unrostered option spans this range.')}${block('Hold one unrostered option',result.bestSingle,'Requires acquisition; roster availability may change.')}${result.nextCandidate?`<p>Next-week watch: ${esc(teamName(result.nextCandidate.team))} · W${result.nextCandidate.week} ${n(result.nextCandidate[mode])} supported pts. Check waivers before stashing.</p>`:''}<p class="kdst-disclosure">${esc(result.caveat)} A second unit costs a bench spot; its opportunity cost is not estimated. Already-started units are excluded from pickup comparisons.</p></section>`;
  };
  const weekOptions=available.map(w=>[w,`Week ${w}`]);
  const start=range.length?Math.min(...range):weeks[0],end=range.length?Math.max(...range):weeks.at(-1);
  const snapshot=artifact.generatedAt?new Date(artifact.generatedAt):null;
  const stale=snapshot&&Date.now()-snapshot.getTime()>7*864e5;
  const test=artifact.finalTest?.byStat||{},scoreline=(field,label)=>{const row=test[field];return row?.model?.n?`${label} MAE ${n(row.model.mae)} vs ${n(row.baseline.mae)} baseline (${row.model.n} team-games). `:'';};
  const pick=(position,pred)=>all.filter(row=>row.week===active&&row.position===position&&Number.isFinite(shown(row))&&pred(row)).sort((x,y)=>shown(y)-shown(x))[0];
  const tile=(label,row,fallback)=>row?`<div><small>${label}</small><strong>${n(shown(row))} <em>pts</em></strong><span>${esc(teamName(row.team))}</span></div>`:`<div><small>${label}</small><strong>—</strong><span>${fallback}</span></div>`;
  const tiles=tile('Your defense',pick('DEF',own),'None on your roster')+tile('Best free defense',pick('DEF',row=>!row.owners?.length),'None available')+tile('Your kicking unit',pick('K',own),'None on your roster')+tile('Best free kicking unit',pick('K',row=>!row.owners?.length),'None available');
  return `<div class="kdst-page"><header class="rv-lh rv-mh"><div class="rv-lh-top"><div><p class="rv-lh-k">D/ST &amp; KICKER · WEEK ${active}</p><h1>Choose the better path.</h1><p class="rv-lh-sub">Independent team forecasts scored under this league’s rules. Ownership and scoring update with the selected league.</p></div></div><div class="rv-lh-tiles">${tiles}</div></header><div class="controls market-controls kd-controls"><div class="rv-seg" role="radiogroup" aria-label="Position"><label><input type="radio" name="kdst-pos" value="DEF"${kdstPos==="DEF"?" checked":""}><span>Defenses</span></label><label><input type="radio" name="kdst-pos" value="K"${kdstPos==="K"?" checked":""}><span>Kickers</span></label></div>${select('kdst-week','Week',weekOptions,active)}${select('kdst-filter','Show',[['all','All'],['mine','My roster'],['available','Unrostered']],filter)}${select('kdst-mode','Strategy',[['mean','Expected'],['floor','Conservative'],['ceiling','Upside']],mode)}</div>${stale?'<p class="kdst-warning">Model artifact is older than seven days. Check schedule and availability before acting.</p>':''}${archiveNotice}<nav class="kdst-tabs" aria-label="D/ST and Kicker views"><a href="#kdst-weekly">Weekly rankings</a><a href="#kdst-playoff">Playoff planner</a>${experimentRows.length?'<a href="#kdst-experimental">Experimental comparison</a>':''}<a href="#kdst-performance">Model performance</a></nav><section id="kdst-weekly" class="kdst-weekly"><p class="kdst-disclosure">${active>currentWeek?'Preliminary future-week forecast. ':''}${snapshot?`Forecast generated ${esc(snapshot.toLocaleString())}. `:''}Tap a card for the full forecast. Ranges are empirical 10th–90th percentiles. Kicking values are team opportunities, not verified individual player projections.</p>${weekly('DEF')}${weekly('K')}</section>${experimentSection}<section id="kdst-playoff"><h2>Your playoff strategy</h2><p>League playoff start: ${planWeeks.playoffStart?`Week ${planWeeks.playoffStart}`:'not supplied'}. Compare only weeks with an available forecast. Customize the planning range below.</p><div class="kdst-controls">${select('kdst-range-start','From',weekOptions,start)}${select('kdst-range-end','Through',weekOptions,end)}</div>${weeks.length?`<div class="kdst-rank-grid">${plan('DEF')}${plan('K')}</div>`:'<p>No upcoming forecast weeks are available.</p>'}</section><section id="kdst-performance"><h2>Model performance</h2><p>Chronological 2026 held-out stat accuracy: ${scoreline('def_sacks','Sacks')}${scoreline('pointsAllowed','Sleeper points allowed')}${scoreline('yardsAllowed','Sleeper yards allowed')}${scoreline('pat_made','Team PAT makes')}</p>${historicalHtml}<p>These production metrics are component errors, not the selected league’s fantasy-point accuracy. Retrospective model scoring uses ${esc(historical?.scoringLeague||'the research league')} rules, and no prospective production D/ST/kicker forecasts have been graded yet. nflverse and Sleeper history support the candidate; live markets, game-day actives, and archived weather remain unavailable inputs unless the separate status or snapshot identifies them.</p></section></div>`;
}
