export function weeklyEnvironments(games, week) {
  const past = games.filter(game => game.week < week);
  const teams = games.filter(game => game.week === week).flatMap(game =>
    ['home','away'].map(side => {
      const team = game[side];
      const scores = past.flatMap(previous => {
        const key = previous.home === team ? 'homeScore' : previous.away === team ? 'awayScore' : null;
        return key && Number.isFinite(previous[key]) ? [previous[key]] : [];
      });
      const average = scores.length ? scores.reduce((a,b) => a+b,0)/scores.length : null;
      const implied = game[side+'Total'];
      return {team, implied, average, sample:scores.length, delta:implied != null && average != null ? implied-average : null};
    }));
  return teams.sort((a,b)=>(b.implied??-1)-(a.implied??-1));
}
export function environmentSummary(teams,games,esc) {
  const priced = teams.filter(t=>t.implied != null);
  if (!priced.length) return '<p class="panel-body">Team scoring expectations are unavailable for this slate.</p>';
  const ranked=games.filter(g=>Number.isFinite(g.spread)).sort((a,b)=>Math.abs(b.spread)-Math.abs(a.spread));
  const lead=ranked[0];
  const items=[['Highest implied score',priced[0].team,priced[0].implied.toFixed(1)+' pts'],['Lowest implied score',priced.at(-1).team,priced.at(-1).implied.toFixed(1)+' pts']];
  if(lead && lead.spread) items.push(['Largest favorite',lead.spread>0?lead.home:lead.away,Math.abs(lead.spread).toFixed(1)+' pts']);
  return '<div class="environment-leads">'+items.map(([label,team,value])=>'<div><small>'+label+'</small><b>'+esc(team)+'</b><strong>'+value+'</strong></div>').join('')+'</div>';
}
