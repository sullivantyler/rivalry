// Team-level pregame features only. Every observation is added after its game.
export const targets=['def_sacks','def_interceptions','def_fumbles_forced','fumble_recovery_opp','def_tds','special_teams_tds','def_safeties','def_punt_blocks','def_pat_blocks','def_fg_blocks','def_st_ff','st_ff','def_st_fum_rec','st_fum_rec','def_st_td','fum_rec_td','def_2pt','blk_kick','pointsAllowed','yardsAllowed','fg_made_0_19','fg_made_20_29','fg_made_30_39','fg_made_40_49','fg_made_50_59','fg_made_60_','fg_missed_0_19','fg_missed_20_29','fg_missed_30_39','fg_missed_40_49','fg_missed_50_59','fg_missed_60_','pat_made','pat_missed'];
const average=(values)=>values.length?values.reduce((a,b)=>a+b,0)/values.length:null;
const clamp=(value)=>Math.max(0,value);
function teamHistory(history,team,field,side){
  return history.filter(game=>game.away===team||game.home===team).map(game=>{
    const own=game.teams[team],opponent=game.teams[game.away===team?game.home:game.away];
    return side==='opponent'?opponent?.[field]:own?.[field];
  }).filter(Number.isFinite);
}
export function pregameFeatures(game,team,field,history){
  // Weekly forecasts are frozen before the slate. File order must not make
  // another game in the same week look like pregame evidence.
  history=history.filter(prior=>prior.season<game.season||prior.season===game.season&&prior.week<game.week);
  const opponent=game.away===team?game.home:game.away;
  const own=teamHistory(history,team,field,'own');
  const against=teamHistory(history,opponent,field,'opponent');
  const all=history.flatMap(g=>[g.teams[g.away]?.[field],g.teams[g.home]?.[field]]).filter(Number.isFinite);
  const base=average(all);
  if(base===null)return null;
  const ownRecent=average(own.slice(-4)),oppRecent=average(against.slice(-4));
  const ownSeason=average(own.slice(-16)),oppSeason=average(against.slice(-16));
  const isAway=game.away===team;
  // Pregame schedule lines are used only when present. Future schedules must
  // never inherit closing lines from a historical game.
  const teamImplied=Number.isFinite(game.totalLine)&&Number.isFinite(game.spreadLine)
    ?(game.totalLine+(isAway?-game.spreadLine:game.spreadLine))/2:null;
  const opponentImplied=Number.isFinite(game.totalLine)&&Number.isFinite(game.spreadLine)
    ?(game.totalLine+(isAway?game.spreadLine:-game.spreadLine))/2:null;
  return {base,ownRecent:ownRecent??base,oppRecent:oppRecent??base,ownSeason:ownSeason??base,oppSeason:oppSeason??base,
    ownGames:own.length,oppGames:against.length,teamImplied,opponentImplied,home:!isAway};
}
function prediction(f,weights){
  // Nonnegative simplex fit; shrink sparse histories toward league average.
  const own=f.ownGames?f.ownRecent:f.base,opp=f.oppGames?f.oppRecent:f.base;
  return clamp(weights[0]*f.base+weights[1]*own+weights[2]*opp);
}
export function fitKdst(history,trainEnd=2024){
  const samples=Object.fromEntries(targets.map(field=>[field,[]]));
  const prior=[];
  for(const game of history){
    for(const team of [game.away,game.home])for(const field of targets){
      const actual=game.teams[team]?.[field],features=pregameFeatures(game,team,field,prior);
      if(game.season<=trainEnd&&Number.isFinite(actual)&&features&&features.ownGames>=2)samples[field].push({actual,features});
    }
    prior.push(game);
  }
  const models={};
  for(const field of targets){
    const rows=samples[field];let best={weights:[1,0,0],mse:Infinity};
    for(let own=0;own<=10;own++)for(let opp=0;opp<=10-own;opp++){
      const weights=[(10-own-opp)/10,own/10,opp/10];
      const mse=average(rows.map(r=>(prediction(r.features,weights)-r.actual)**2));
      if(mse!=null&&mse<best.mse)best={weights,mse};
    }
    models[field]={weights:best.weights,trainGames:rows.length,trainingRmse:Number.isFinite(best.mse)?Math.sqrt(best.mse):null};
  }
  return {version:`kdst-sleeper-defense-expanding-through-${trainEnd}`,trainThrough:trainEnd,models};
}
export function projectKdst(game,team,history,model){
  const stats={},coverage={};
  for(const field of targets){
    const f=pregameFeatures(game,team,field,history);
    if(!f){stats[field]=null;continue;}
    stats[field]=prediction(f,model.models[field].weights);
    coverage[field]={teamGames:f.ownGames,opponentGames:f.oppGames,baseline:f.base};
  }
  return {gameId:game.id,team,opponent:game.away===team?game.home:game.away,season:game.season,week:game.week,stats,coverage,modelVersion:model.version};
}
export function backtestKdst(history,model,testStart=2025,testEnd=2025){
  const prior=[],errors=Object.fromEntries(targets.map(field=>[field,[]])),baseline=Object.fromEntries(targets.map(field=>[field,[]]));
  for(const game of history){
    if(game.season>=testStart&&game.season<=testEnd){
      for(const team of [game.away,game.home])for(const field of targets){
        const actual=game.teams[team]?.[field],f=pregameFeatures(game,team,field,prior);
        if(!Number.isFinite(actual)||!f||f.ownGames<2)continue;
        errors[field].push(prediction(f,model.models[field].weights)-actual);
        baseline[field].push(f.base-actual);
      }
    }
    prior.push(game);
  }
  const metric=arr=>({n:arr.length,mae:average(arr.map(Math.abs)),rmse:Math.sqrt(average(arr.map(x=>x*x))??0),bias:average(arr)});
  return Object.fromEntries(targets.map(field=>[field,{model:metric(errors[field]),baseline:metric(baseline[field])}]));
}
export function residualKdst(history,model,season=2025){
  const prior=[],residuals=[];
  for(const game of history){
    if(game.season===season)for(const team of [game.away,game.home]){
      const estimate=projectKdst(game,team,prior,model).stats;
      const residual={};
      for(const field of targets){const actual=game.teams[team]?.[field];if(Number.isFinite(actual)&&Number.isFinite(estimate[field]))residual[field]=actual-estimate[field];}
      if(Object.keys(residual).length===targets.length)residuals.push(residual);
    }
    prior.push(game);
  }
  return residuals;
}
