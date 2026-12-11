import {kickoffUtc} from './kdst-data.js';

const score=(row,mode)=>Number.isFinite(row?.[mode])?row[mode]:null;
const sum=rows=>rows.every(Boolean)?rows.reduce((value,row)=>value+row.value,0):null;

export function planningWeeks(league,rows,nowWeek,range,bracket=[]){
  const playoffStart=Number(league?.settings?.playoff_week_start);
  const available=[...new Set(rows.map(row=>row.week))].filter(week=>Number.isInteger(week)&&week>=nowWeek).sort((a,b)=>a-b);
  const rounds=Math.max(0,...bracket.map(game=>Number(game.r)||0))||([4,6,8].includes(Number(league?.settings?.playoff_teams))?Math.ceil(Math.log2(Number(league.settings.playoff_teams))):0);
  const playoffEnd=Number(league?.settings?.playoff_round_type||0)===0&&Number.isInteger(playoffStart)&&rounds?Math.min(18,playoffStart+rounds-1):null;
  const defaultWeeks=available.filter(week=>(!Number.isInteger(playoffStart)||week>=playoffStart)&&(playoffEnd===null||week<=playoffEnd));
  const selected=range?.length?available.filter(week=>range.includes(week)):defaultWeeks;
  return {available,selected:selected.length?selected:available,playoffStart:Number.isInteger(playoffStart)?playoffStart:null,playoffEnd};
}

// Ownership is a current Sleeper snapshot, not a promise about a future waiver.
// The caller must supply only rows with actual scheduled games in selected weeks.
export function personalizedKdstPlan(rows,weeks,position,myRosterId,{mode='mean',now=Date.now()}={}){
  const candidates=rows.filter(row=>row.position===position&&weeks.includes(row.week)&&Number.isFinite(score(row,mode))&&
    (row.week!==weeks[0]||!Number.isFinite(kickoffUtc(row))||kickoffUtc(row)>now));
  const byTeamWeek=new Map(candidates.map(row=>[`${row.team}:${row.week}`,row]));
  const teams=[...new Set(candidates.map(row=>row.team))];
  const owned=teams.filter(team=>candidates.some(row=>row.team===team&&row.owners?.some(owner=>Number(owner.rosterId)===Number(myRosterId))));
  const free=teams.filter(team=>candidates.some(row=>row.team===team)&&candidates.every(row=>row.team!==team||!row.owners?.length));
  const locked=team=>rows.some(row=>row.team===team&&row.position===position&&row.week===weeks[0]&&Number.isFinite(kickoffUtc(row))&&kickoffUtc(row)<=now);
  const choose=(pool,week)=>pool.map(team=>byTeamWeek.get(`${team}:${week}`)).filter(Boolean).sort((a,b)=>score(b,mode)-score(a,mode))[0]||null;
  const strategy=pool=>{
    const weekly=weeks.map(week=>{const row=choose(pool,week);return row?{week,team:row.team,value:score(row,mode),row}:null;});
    return {teams:pool,weekly,total:sum(weekly)};
  };
  const current=strategy(owned);
  const addOne=free.filter(team=>!locked(team)).map(team=>({...strategy([...owned,team]),acquire:team})).filter(item=>item.total!==null).sort((a,b)=>b.total-a.total)[0]||null;
  const bestSingle=free.filter(team=>!locked(team)).map(team=>({...strategy([team]),acquire:team})).filter(item=>item.total!==null).sort((a,b)=>b.total-a.total)[0]||null;
  const weeklyCeiling=weeks.map(week=>{const row=choose([...owned,...free.filter(team=>!locked(team))],week);return row?{week,team:row.team,value:score(row,mode),row}:null;});
  const nextWeek=weeks.find(week=>week>weeks[0])??null;
  const nextCandidate=nextWeek?free.filter(team=>!locked(team)).map(team=>byTeamWeek.get(`${team}:${nextWeek}`)).filter(Boolean).sort((a,b)=>score(b,mode)-score(a,mode))[0]||null:null;
  return {position,weeks,mode,owned,free,current,addOne,bestSingle,weeklyCeiling,weeklyCeilingTotal:sum(weeklyCeiling),nextCandidate,
    marginalBenchGain:current.total!==null&&addOne?.total!==null?addOne.total-current.total:null,
    currentStart:choose(owned,weeks[0]),availableStart:choose(free.filter(team=>!locked(team)),weeks[0]),
    caveat:'Availability is from the latest league roster snapshot. Waiver priority, FAAB, claims and future transactions are not known.'};
}
