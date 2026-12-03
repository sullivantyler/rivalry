const alias = {LAR:'LA',WSH:'WAS'};
const team = value => alias[value] ?? value;
export function parseNflSchedule(csv,season) {
  const [header,...lines]=csv.trim().split(/\r?\n/);
  const keys=header.split(',');
  const ix=Object.fromEntries(['season','game_type','week','away_team','home_team'].map(k=>[k,keys.indexOf(k)]));
  if(Object.values(ix).some(i=>i<0))throw Error('Incomplete NFL schedule.');
  const weeks={};
  for(const line of lines){
    const row=line.split(',');
    if(row[ix.season]!==String(season)||row[ix.game_type]!=='REG')continue;
    const week=Number(row[ix.week]);
    if(!Number.isInteger(week)||week<1||week>18)continue;
    const games=weeks[week]??(weeks[week]=[]);
    games.push(team(row[ix.away_team]),team(row[ix.home_team]));
  }
  return {season:String(season),weeks};
}
export function weeklyAvailability(player,schedule,week) {
  if(!player)return 'unknown';
  const status=String(player.status??'').toLowerCase();
  const injury=String(player.injury_status??'').toLowerCase();
  if(['out','ir','pup','suspended','inactive','nfi'].includes(injury)||['inactive','injured reserve','ir','pup','nfi','suspended'].includes(status))return 'out';
  if(!player.team||!schedule?.weeks?.[week]?.length)return 'unknown';
  return schedule.weeks[week].includes(team(player.team))?'available':'bye';
}
