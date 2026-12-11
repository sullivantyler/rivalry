const aliases={LA:'LAR',JAC:'JAX',WSH:'WAS'};
export const sleeperDefenseCode=team=>aliases[team]||team;
const relevant=/^(?:sack|int|ff|fum_rec|safe|blk_kick|qb_hit|pts_allow|yds_allow|def_|st_)/;

export function officialDefenseStats(row){
  if(!row||Number(row.gp)!==1||!Number.isFinite(Number(row.yds_allow)))return null;
  // Sleeper omits pts_allow for a shutout, but supplies its explicit 0-point tier.
  const points=row.pts_allow!=null&&Number.isFinite(Number(row.pts_allow))?Number(row.pts_allow):Number(row.pts_allow_0)===1?0:null;
  if(points===null)return null;
  return {...Object.fromEntries(Object.entries(row).filter(([key,value])=>relevant.test(key)&&Number.isFinite(Number(value))).map(([key,value])=>[key,Number(value)])),pts_allow:points};
}

export function applySleeperDefenseStats(games,records){
  let matched=0,missing=0;
  const enriched=games.map(game=>{
    const teams={...game.teams};
    for(const team of [game.away,game.home]){
      const official=records[`${game.season}:${game.week}:${team}`]?.stats;
      if(!official||!Number.isFinite(official.pts_allow)||!Number.isFinite(official.yds_allow)){missing++;continue;}
      matched++;
      teams[team]={...teams[team],pointsAllowed:official.pts_allow,yardsAllowed:official.yds_allow,
        def_sacks:official.sack??0,def_interceptions:official.int??0,
        def_fumbles_forced:official.ff??0,fumble_recovery_opp:official.fum_rec??0,
        def_tds:official.def_td??0,special_teams_tds:official.st_td??0,
        def_safeties:official.safe??0,
        ...Object.fromEntries(['def_st_ff','st_ff','def_st_fum_rec','st_fum_rec','def_st_td','fum_rec_td','def_2pt','blk_kick'].map(key=>[key,official[key]??0])),
        officialSleeper:true};
    }
    return {...game,teams};
  });
  return {games:enriched,matched,missing};
}

export function scoreSleeperDefenseActual(stats,settings){
  if(!stats||!Number.isFinite(stats.pts_allow)||!Number.isFinite(stats.yds_allow))return null;
  let points=0;
  for(const [key,weight] of Object.entries(settings||{})){
    if(!Number.isFinite(Number(weight))||!Number(weight))continue;
    if(!relevant.test(key))continue;
    points+=Number(weight)*Number(stats[key]??0);
  }
  return Math.round(points*100)/100;
}
