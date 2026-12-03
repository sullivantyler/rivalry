export function nflWeek(data) {
  const state=data?.state,league=data?.league;
  const active=Number(state?.week),leg=Number(league?.settings?.leg);
  if(String(state?.season)===String(league?.season)&&Number.isInteger(active)&&active>=1&&active<=18)return active;
  return Number.isInteger(leg)&&leg>=1&&leg<=18?leg:1;
}
export function retainWeekSelections({previous,next,asOf,matchWeek,matchPinned}) {
  const changedLeague=String(previous?.league?.league_id)!==String(next?.league?.league_id);
  const completedNext=Math.max(0,Math.min(18,Number(next?.league?.settings?.last_scored_leg)||0));
  const completedPrevious=Math.max(0,Math.min(18,Number(previous?.league?.settings?.last_scored_leg)||0));
  return {asOf:changedLeague||asOf===completedPrevious?completedNext:Math.min(asOf,completedNext),
    matchWeek:changedLeague||!matchPinned?nflWeek(next):Math.min(matchWeek,18)};
}
export function needsLeagueRefresh(data,state,lastSyncAt,now=Date.now(),currentView=true) {
  if(String(state?.season)===String(data?.league?.season)&&Number(state?.week)!==Number(data?.state?.week))return true;
  return currentView&&now-lastSyncAt>=300000;
}
