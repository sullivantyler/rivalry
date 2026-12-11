// Compact player id map (Sleeper id -> [espn_id, jersey number]) so the browser need not download Sleeper's full multi-megabyte player list.
export async function playerIdsAPI(request,ctx,fetcher=fetch) {
  const cache=globalThis.caches?.default,key=new Request(new URL(request.url).origin+'/api/player-ids');
  const hit=await cache?.match(key);if(hit)return hit;
  const response=await fetcher('https://api.sleeper.app/v1/players/nfl',{signal:AbortSignal.timeout(25000)});
  if(!response.ok)throw Error('Sleeper returned '+response.status);
  const directory=await response.json(),players={};
  for(const [id,p] of Object.entries(directory)){
    if(!p||(!p.espn_id&&p.number==null))continue;
    players[id]=[p.espn_id??null,p.number??null];
  }
  const result=Response.json({players},{headers:{'Cache-Control':'public, max-age=21600'}});
  if(cache&&ctx?.waitUntil)ctx.waitUntil(cache.put(key,result.clone()));
  return result;
}
