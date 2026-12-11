export async function nflGamesAPI(request,ctx,fetcher=fetch){
  const url=new URL(request.url),season=Number(url.searchParams.get('season')),week=Number(url.searchParams.get('week'));
  const year=new Date().getUTCFullYear();
  if(!Number.isInteger(season)||season<2020||season>year+1||!Number.isInteger(week)||week<1||week>18)return Response.json({error:'Invalid NFL week.'},{status:400});
  const cache=globalThis.caches?.default,key=new Request(url.origin+url.pathname+`?season=${season}&week=${week}`);
  const saved=await cache?.match(key);if(saved)return saved;
  const upstream=await fetcher(`https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?dates=${season}&week=${week}&seasontype=2`,{signal:AbortSignal.timeout(10000)});
  if(!upstream.ok)return Response.json({error:'NFL game status unavailable.'},{status:503});
  const payload=await upstream.json();
  const events=(payload.events||[]).map(event=>({id:event.id,date:event.date,status:{type:{state:event.status?.type?.state},period:event.status?.period,clock:event.status?.clock},competitions:[{competitors:(event.competitions?.[0]?.competitors||[]).map(row=>({team:{abbreviation:row.team?.abbreviation}}))}]}));
  const result=Response.json({events},{headers:{'Cache-Control':'public, max-age=60'}});
  if(cache&&ctx?.waitUntil)ctx.waitUntil(cache.put(key,result.clone()));
  return result;
}
