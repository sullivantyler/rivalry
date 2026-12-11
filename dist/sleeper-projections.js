// Sleeper's weekly projections endpoint is public but not part of its documented v1 API.
const fields={0:['pts_std','standard'],0.5:['pts_half_ppr','half-PPR'],1:['pts_ppr','PPR']};
const unavailable=new Set(['Out','IR','PUP','Sus','NA','Inactive']);
export function normalizeSleeperProjections(rows,season,week,scoring={}){
  const choice=fields[Number(scoring.rec)];
  if(!choice)return {season,week,points:{},label:'Sleeper scoring unavailable',reason:'This league uses a nonstandard reception rate.'};
  const [field,label]=choice,points={};let updatedAt=0;
  for(const row of Array.isArray(rows)?rows:[]){
    if(Number(row?.season)!==Number(season)||Number(row?.week)!==Number(week)||!row.player_id||row.category!=='proj')continue;
    if(unavailable.has(row.player?.injury_status)||unavailable.has(row.status)||row.stats?.gp===0)continue;
    const value=row.stats?.[field];
    if(typeof value!=='number'||!Number.isFinite(value)||value<0)continue;
    points[String(row.player_id)]=value;
    updatedAt=Math.max(updatedAt,Number(row.updated_at||row.last_modified)||0);
  }
  return {season:Number(season),week:Number(week),points,label:`Sleeper ${label}`,updatedAt,reason:Object.keys(points).length?'':'Sleeper returned no eligible player projections.'};
}
export async function fetchSleeperProjections(season,week,scoring={},request=fetch){
  if(!/^20\d{2}$/.test(String(season))||!Number.isInteger(Number(week))||week<1||week>18)throw Error('Invalid NFL projection week.');
  const response=await request(`https://api.sleeper.app/projections/nfl/${season}/${week}?season_type=regular`,{signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw Error(`Sleeper projections returned ${response.status}`);
  return normalizeSleeperProjections(await response.json(),season,week,scoring);
}
