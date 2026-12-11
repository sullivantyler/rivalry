import {kdstRows} from './kdst-ui.js';
import {planningWeeks,personalizedKdstPlan} from './kdst-planner.js';
import {teamIdentity,nflTeamCodes} from './nfl-teams.js';
import {kickoffUtc} from './kdst-data.js';
import {depthKickerForTeam} from './kdst-kickers.js';

const n=value=>Number.isFinite(value)?value.toFixed(1):'—';
const logo=team=>{const src=teamIdentity(team).logo;return src?`<img src="${src}" alt="" loading="lazy">`:'';};
const teamName=team=>teamIdentity(team).name;
const select=(id,label,values,current)=>`<label>${label}<select id="${id}">${values.map(([value,text])=>`<option value="${value}" ${value===current?'selected':''}>${text}</option>`).join('')}</select></label>`;

export function renderKdstResearch({artifact,data,week,currentWeek,mode='mean',range=[],filter='all',selected,sleeperPack,esc}){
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
  const cards=position=>{
    const found=all.filter(row=>row.week===active&&row.position===position);
    const byTeam=new Map(found.map(row=>[row.team,row]));
    const order=position==='DEF'?nflTeamCodes():[...byTeam.keys()];
    const rows=order.map(team=>byTeam.get(team)||{team,position,week:active,unavailable:true,owners:[]}).filter(visible).sort((a,b)=>Number.isFinite(b[mode])-Number.isFinite(a[mode])||((b[mode]??-Infinity)-(a[mode]??-Infinity)));
    return rows.map(row=>{
      const locked=Number.isFinite(kickoffUtc(row))&&kickoffUtc(row)<=Date.now();
      const depthK=row.position==='K'?depthKickerForTeam(artifact.kickerDepth,row.team):null;
      const label=row.unavailable?'Bye or no scheduled forecast':row.status==='unavailable'?row.reason:locked?'Game started · archived forecast':kind(row);
      const value=Number.isFinite(row[mode])?n(row[mode]):'—';
      const sleeper=sleeperValue(row);
      return `<article class="kdst-row"><div class="kdst-team"><span class="kdst-badge">${logo(row.team)}</span><span><strong>${esc(teamName(row.team))}</strong><small>${row.unavailable?'No game forecast':`${esc(row.team)} vs ${esc(row.opponent)} · ${esc(label)}`}</small>${depthK?`<small>Depth chart: ${esc(depthK.name)} · ${depthK.stale?'older snapshot':'rank 1'} · ${esc(depthK.capturedAt.slice(0,10))}</small>`:row.position==='K'?'<small>Starting kicker not verified</small>':''}</span></div><div class="kdst-numbers"><small>${mode==='mean'?'Expected':mode==='floor'?'Conservative':'Upside'} supported pts</small><strong>${value}</strong>${Number.isFinite(row.floor)?`<span>${n(row.floor)}–${n(row.ceiling)} range</span>`:''}${sleeper!==null?`<span>Sleeper ${n(sleeper)} · standard</span>`:''}</div>${row.unavailable?'':`<details><summary>Forecast evidence</summary><p>${row.position==='DEF'?`Sacks ${n(row.stats.def_sacks)} · interceptions ${n(row.stats.def_interceptions)} · opponent points ${n(row.stats.pointsAllowed)}`:'Team field-goal and extra-point opportunities. Depth-chart rank does not confirm game-day active status or individual workload.'}</p><p>${esc(row.caveat)}${row.unsupported.length?' Unsupported scoring: '+esc(row.unsupported.join(', '))+'.':''}</p></details>`}</article>`;
    }).join('');
  };
  const weekly=(position)=>`<section><h3>${position==='DEF'?'All 32 defenses':'Team kicking opportunities'}</h3>${cards(position)||'<p>No teams match this filter.</p>'}</section>`;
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
  return `<div class="kdst-page"><header class="kdst-hero"><span>D/ST & Kicker Intelligence</span><h1>Choose the better path.</h1><p>Independent team forecasts scored under this league’s rules. Ownership and scoring update with the selected league.</p><div class="kdst-controls">${select('kdst-week','Weekly view',weekOptions,active)}${select('kdst-filter','Show',[['all','All'],['mine','My roster'],['available','Unrostered']],filter)}${select('kdst-mode','Strategy',[['mean','Expected'],['floor','Conservative'],['ceiling','Upside']],mode)}</div>${stale?'<p class="kdst-warning">Model artifact is older than seven days. Check schedule and availability before acting.</p>':''}</header><nav class="kdst-tabs" aria-label="D/ST and Kicker views"><a href="#kdst-weekly">Weekly rankings</a><a href="#kdst-playoff">Playoff planner</a><a href="#kdst-performance">Model performance</a></nav><section id="kdst-weekly"><h2>Week ${active}</h2><p class="kdst-disclosure">${active>currentWeek?'Preliminary future-week forecast. ':''}${snapshot?`Forecast generated ${esc(snapshot.toLocaleString())}. `:''}Ranges are empirical 10th–90th percentiles. Kicking values are team opportunities, not verified individual player projections.</p><div class="kdst-rank-grid">${weekly('DEF')}${weekly('K')}</div></section><section id="kdst-playoff"><h2>Your playoff strategy</h2><p>League playoff start: ${planWeeks.playoffStart?`Week ${planWeeks.playoffStart}`:'not supplied'}. Compare only weeks with an available forecast. Customize the planning range below.</p><div class="kdst-controls">${select('kdst-range-start','From',weekOptions,start)}${select('kdst-range-end','Through',weekOptions,end)}</div>${weeks.length?`<div class="kdst-rank-grid">${plan('DEF')}${plan('K')}</div>`:'<p>No upcoming forecast weeks are available.</p>'}</section><section id="kdst-performance"><h2>Model performance</h2><p>Chronological 2026 held-out stat accuracy: ${scoreline('def_sacks','Sacks')}${scoreline('pointsAllowed','Sleeper points allowed')}${scoreline('yardsAllowed','Sleeper yards allowed')}${scoreline('pat_made','Team PAT makes')}</p><p>These are stat errors, not this league’s full fantasy-point accuracy. Pregame forecasts captured in this branch have no finished games to grade yet. The sample league’s retrospective fantasy-point results and scoring parity are documented in the methodology.</p><p>nflverse completed team games and Sleeper defensive stat lines power the model. Team and opponent recent scoring use an earlier-week cutoff. Sleeper supplies this league’s scoring and current ownership. Market lines and injuries are not yet reliable model inputs; dated depth-chart rank does not confirm game-day availability.</p></section></div>`;
}
