import {headshotUrl} from './player-market-projection.js';
import {teamIdentity} from './nfl-teams.js';

export function renderLeagueStarters(starters,players,playerName,esc) {
  if (!starters.length) return '<p>No linked starters in this week’s lineups.</p>';
  return '<div class="slate-starter-grid">'+starters.map(({id,manager})=>{
    const info=players?.[id]??{};
    const name=String(playerName(id));
    const defense=info.position==='DEF'||info.position==='DST';
    const team=teamIdentity(info.team??id);
    const image=defense?team.logo:headshotUrl(id);
    const fallback=defense?team.abbr:name.split(/\s+/).slice(0,2).map(part=>part[0]??'').join('').toUpperCase();
    return '<button type="button" class="slate-starter-card" data-player="'+esc(id)+'">'+
      '<span class="slate-starter-portrait'+(defense?' is-defense':'')+'"><span>'+esc(fallback||'—')+'</span>'+
      (image?'<img src="'+esc(image)+'" alt="" loading="lazy" onerror="this.remove()">':'')+'</span>'+
      '<strong>'+esc(name)+'</strong><small>Owned by</small><span class="slate-starter-owner">'+esc(manager??'Manager unavailable')+'</span></button>';
  }).join('')+'</div>';
}
