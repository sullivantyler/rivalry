export async function fetchProjectionArchive(leagueId,season,week,{fetcher=fetch,signal}={}){
  const url='/api/market-projections?leagueId='+encodeURIComponent(leagueId)+
    '&season='+encodeURIComponent(season)+'&week='+encodeURIComponent(week);
  // Use the Worker's short-lived archive cache. A no-store request bypasses
  // successful edge responses and forces another D1 read for every visitor.
  const response=await fetcher(url,{signal});
  if(!response.ok){
    const failure=await response.json().catch(()=>null);
    throw Error(failure?.reason||'Pregame projection archive unavailable (HTTP '+response.status+').');
  }
  const data=await response.json();
  if(data?.status!=='available'||!Array.isArray(data.snapshots))
    throw Error(data?.reason||'Pregame projection archive unavailable.');
  return data;
}
