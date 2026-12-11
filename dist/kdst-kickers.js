import {csvRows} from './kdst-data.js';

const aliases={LAR:'LA',JAC:'JAX',WSH:'WAS'};
export const kdstTeamCode=team=>aliases[team]||team;

// The release is ordered newest-first. Require a complete timestamp boundary so a
// bounded HTTP range can never silently omit teams from the current snapshot.
export function latestKickerDepth(csv){
  const rows=csvRows(csv);
  const capturedAt=rows[0]?.dt;
  if(!capturedAt||!Number.isFinite(Date.parse(capturedAt)))throw Error('Depth chart has no valid capture time');
  const boundary=rows.findIndex(row=>row.dt!==capturedAt);
  if(boundary<0)throw Error('Depth chart range did not contain a complete snapshot');
  const starters=rows.slice(0,boundary).filter(row=>row.pos_abb==='PK'&&Number(row.pos_rank)===1).map(row=>({
    team:kdstTeamCode(row.team),name:row.player_name,gsisId:row.gsis_id||null,espnId:/^\d+$/.test(row.espn_id||'')?row.espn_id:null
  }));
  const teams=new Set(starters.map(row=>row.team));
  if(starters.length!==32||teams.size!==32||starters.some(row=>!row.name||!row.gsisId))throw Error('Depth chart does not identify one starter for all 32 teams');
  return {capturedAt,source:'nflverse depth_charts release',starters};
}

export function depthKickerForTeam(depth,team,now=Date.now()){
  if(!depth||!Number.isFinite(Date.parse(depth.capturedAt)))return null;
  const row=depth.starters?.find(item=>item.team===kdstTeamCode(team));
  if(!row)return null;
  return {...row,capturedAt:depth.capturedAt,stale:now-Date.parse(depth.capturedAt)>48*3600000};
}
