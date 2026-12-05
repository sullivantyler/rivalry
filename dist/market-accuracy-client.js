const registrations=new Map();
export function registerMarketAccuracyLeague(id){
  const leagueId=String(id??'');
  if(!/^\d{10,25}$/.test(leagueId))return Promise.resolve({ok:false,reason:'Invalid Sleeper league ID.'});
  if(registrations.has(leagueId))return registrations.get(leagueId);
  const pending=fetch('/api/market-accuracy/register',{method:'POST',
    headers:{'content-type':'application/json'},body:JSON.stringify({leagueId}),
    signal:AbortSignal.timeout(12000)}).then(async response=>{
      if(!response.ok){const data=await response.json().catch(()=>({}));
        throw Error(data.error??'Accuracy registration unavailable.');}
      return {ok:true};
    }).catch(error=>{registrations.delete(leagueId);
      return {ok:false,reason:error.message??'Accuracy registration unavailable.'};});
  registrations.set(leagueId,pending);
  return pending;
}
