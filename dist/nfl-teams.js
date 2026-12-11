const teams={
  ARI:['Arizona Cardinals','ari'],ATL:['Atlanta Falcons','atl'],BAL:['Baltimore Ravens','bal'],
  BUF:['Buffalo Bills','buf'],CAR:['Carolina Panthers','car'],CHI:['Chicago Bears','chi'],
  CIN:['Cincinnati Bengals','cin'],CLE:['Cleveland Browns','cle'],DAL:['Dallas Cowboys','dal'],
  DEN:['Denver Broncos','den'],DET:['Detroit Lions','det'],GB:['Green Bay Packers','gb'],
  HOU:['Houston Texans','hou'],IND:['Indianapolis Colts','ind'],JAX:['Jacksonville Jaguars','jax'],
  KC:['Kansas City Chiefs','kc'],LA:['Los Angeles Rams','lar'],LAC:['Los Angeles Chargers','lac'],
  LV:['Las Vegas Raiders','lv'],MIA:['Miami Dolphins','mia'],MIN:['Minnesota Vikings','min'],
  NE:['New England Patriots','ne'],NO:['New Orleans Saints','no'],NYG:['New York Giants','nyg'],
  NYJ:['New York Jets','nyj'],PHI:['Philadelphia Eagles','phi'],PIT:['Pittsburgh Steelers','pit'],
  SEA:['Seattle Seahawks','sea'],SF:['San Francisco 49ers','sf'],TB:['Tampa Bay Buccaneers','tb'],
  TEN:['Tennessee Titans','ten'],WAS:['Washington Commanders','wsh']
};
const aliases={LAR:'LA',JAC:'JAX',WSH:'WAS',OAK:'LV',SD:'LAC',STL:'LA'};
export const nflTeamCodes=()=>Object.keys(teams);
export function teamIdentity(code) {
  const abbr=aliases[String(code??'').toUpperCase()]??String(code??'').toUpperCase();
  const entry=teams[abbr];
  return {abbr,name:entry?.[0]??abbr,logo:entry?`https://a.espncdn.com/i/teamlogos/nfl/500/${entry[1]}.png`:null};
}
