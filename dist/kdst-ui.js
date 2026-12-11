import {forecastKdst,playoffStrategies} from './kdst-forecast.js';
import {teamIdentity} from './nfl-teams.js';
import {kickoffUtc} from './kdst-data.js';
import {headshotUrl} from './player-market-projection.js';

const aliases={LAR:'LA',JAC:'JAX',WSH:'WAS'};
const normalize=team=>aliases[team]||team;
const rounded=value=>Number.isFinite(value)?value.toFixed(1):'—';
const forecastCache=new WeakMap();
const ownership=(data)=>{
  const byTeam=new Map();
  for(const roster of data.rosters||[])for(const id of roster.players||[]){
    const player=data.players?.[id],position=player?.position;
    if(position!=='K'&&position!=='DEF')continue;
    const team=normalize(position==='DEF'?id:player?.team);
    if(!team)continue;
    if(!byTeam.has(`${position}:${team}`))byTeam.set(`${position}:${team}`,[]);
    byTeam.get(`${position}:${team}`).push({id,rosterId:roster.roster_id,name:player?.full_name||team,status:player?.injury_status||player?.status||null});
  }
  return byTeam;
};
export function kdstRows(artifact,data){
  const scoring=data.league.scoring_settings,owners=ownership(data),key=JSON.stringify(scoring);
  let byScoring=forecastCache.get(artifact);
  if(!byScoring){byScoring=new Map();forecastCache.set(artifact,byScoring);}
  let forecasts=byScoring.get(key);
  if(!forecasts){forecasts=(artifact.projections||[]).flatMap(projection=>['DEF','K'].map(position=>({...projection,...forecastKdst(projection,artifact.residuals,scoring,position),position})));
    byScoring.set(key,forecasts);
  }
  return forecasts.map(row=>{
    const {position}=row;
    const records=owners.get(`${position}:${row.team}`)||[];
    return {...row,owners:records};
  });
}
const logo=(team)=>{const info=teamIdentity(team);return info.logo?`<img src="${info.logo}" alt="" loading="lazy">`:'';};
export function renderKdst({artifact,data,week,selected,esc}){
  if(!artifact||String(data.league.season)!==String(artifact.projections?.[0]?.season))return '<section class="kdst-empty"><h2>D/ST & Kicker Intelligence</h2><p>No validated projections are available for this league season. Historical scores have not been substituted for current forecasts.</p></section>';
  const all=kdstRows(artifact,data),weeks=[...new Set(all.map(row=>row.week))].sort((a,b)=>a-b),active=weeks.includes(week)?week:weeks[0];
  const archived=all.filter(row=>row.week===active).every(row=>Number.isFinite(kickoffUtc(row))&&kickoffUtc(row)<=Date.now());
  const weekly=all.filter(row=>row.week===active),planned=weeks.filter(w=>w>=active),isPlayoffs=planned.length>1;
  const ownLabel=row=>{
    const mine=row.owners.filter(owner=>Number(owner.rosterId)===Number(selected));
    if(mine.length)return `On your roster${row.position==='K'?` · ${esc(mine.map(o=>o.name).join(', '))}`:''}`;
    if(row.owners.length)return `Rostered by ${row.owners.length} league team${row.owners.length===1?'':'s'}`;
    return row.position==='K'?'Team has no rostered kicker in this league':'Available in this league';
  };
  const card=row=>`<article class="kdst-row"><div class="kdst-team"><span class="kdst-badge">${logo(row.team)}${row.position==='K'&&row.owners.length===1&&headshotUrl(row.owners[0].id)?`<img class="kdst-portrait" src="${headshotUrl(row.owners[0].id)}" alt="" loading="lazy" onerror="this.remove()">`:''}</span><span><strong>${esc(teamIdentity(row.team).name)}</strong><small>${esc(row.team)} vs ${esc(row.opponent)} · ${esc(ownLabel(row))}</small></span></div><div class="kdst-numbers"><small>Supported pts</small><strong>${rounded(row.mean)}</strong><span>${rounded(row.floor)}–${rounded(row.ceiling)} 10th–90th</span></div><details><summary>Why this estimate</summary><p>${row.position==='DEF'?'Projected sacks '+rounded(row.stats.def_sacks)+' · interceptions '+rounded(row.stats.def_interceptions)+' · opponent points '+rounded(row.stats.pointsAllowed):'Team field goals by distance and PAT opportunities; kicker identity and usage are not verified.'}</p><p>${esc(row.caveat)}${row.unsupported.length?' Unsupported league rules: '+esc(row.unsupported.join(', '))+'.':''}</p></details></article>`;
  const rankings=position=>weekly.filter(row=>row.position===position&&Number.isFinite(row.mean)).sort((a,b)=>b.mean-a.mean);
  const strategy=(position)=>{
    const result=playoffStrategies(all,planned,position),option=(entry,label)=>entry?`<div class="kdst-plan"><span>${label}</span><strong>${entry.teams.map(team=>esc(teamIdentity(team).name)).join(' + ')}</strong><small>${rounded(entry.total)} supported points across ${planned.length} weeks</small><div>${entry.weekly.map((row,index)=>`<span>W${planned[index]} ${esc(row.team)} · ${rounded(row.mean)}</span>`).join('')}</div></div>`:'';
    return `<section class="kdst-plan-group"><h3>${position==='DEF'?'D/ST':'Kicking units'}</h3>${option(result.hold,'Hold one')}${option(result.pair,'Two-unit rotation')}<div class="kdst-plan"><span>Weekly waiver ceiling</span><div>${result.weeklyBest.map((row,index)=>row?`<span>W${planned[index]} ${esc(teamIdentity(row.team).name)} · ${rounded(row.mean)}</span>`:'').join('')}</div><small>Future availability and acquisition costs are unknown.</small></div></section>`;
  };
  return `<div class="kdst-page"><header class="kdst-hero"><span>D/ST & Kicker Intelligence</span><h1>${archived?'Explore the snapshot.':'Plan the edge.'}</h1><p>${archived?'Archived pregame forecasts. These are no longer current advice.':'Historically trained team forecasts. Scored under this league’s rules with the gaps left visible.'}</p><label>Week <select id="kdst-week">${weeks.map(w=>`<option value="${w}" ${w===active?'selected':''}>Week ${w}</option>`).join('')}</select></label></header><nav class="kdst-tabs" aria-label="D/ST and Kicker views"><a href="#kdst-weekly">Weekly rankings</a>${isPlayoffs&&!archived?'<a href="#kdst-playoff">Playoff planner</a>':''}<a href="#kdst-method">Method</a></nav><section id="kdst-weekly"><h2>Week ${active} rankings</h2><p class="kdst-disclosure">Pregame model captured ${esc(artifact.generatedAt.slice(0,10))} · 10th–90th percentile range · ${artifact.residuals.length} held-out team games. D/ST scores are partial where league rules exceed the source; kicking forecasts are team opportunity, not a verified individual kicker projection.</p><div class="kdst-rank-grid"><section><h3>Defenses</h3>${rankings('DEF').map(card).join('')}</section><section><h3>Kicking units</h3>${rankings('K').map(card).join('')}</section></div></section>${isPlayoffs&&!archived?`<section id="kdst-playoff"><h2>Playoff planner · Weeks ${planned.join(', ')}</h2><p>Strategies optimize the sum of supported expected points. A two-unit rotation uses a bench spot; the value of that spot is not included. Confirm player availability and injury status before any claim.</p><div class="kdst-rank-grid">${strategy('DEF')}${strategy('K')}</div></section>`:''}<section id="kdst-method"><h2>What the model knows</h2><p>nflverse completed regular-season team games from 2022–2026. Components were fitted on 2022–2024, selected against a league-average baseline in 2025, and tested on completed 2026 games. Pregame rolling team and opponent evidence is used; future results are never available to earlier predictions. The forecast range resamples joint 2025 residuals.</p><p>D/ST points allowed use the final score and gross opponent passing plus rushing yards; those can differ from Sleeper’s defensive scoring. Special-teams fumble and other unsupported league rules remain outside the total. Kicking statistics are for an NFL team, so no individual kicker is asserted as the starter. This research view does not predict waiver availability or game-day actives.</p></section></div>`;
}
