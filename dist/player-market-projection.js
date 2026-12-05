import {teamIdentity} from './nfl-teams.js';

const stats=['pass_yd','pass_td','pass_int','rush_yd','rush_td','rec_yd','rec_td','rec'];
const yardBonuses=['bonus_pass_yd_300','bonus_pass_yd_400','bonus_rush_yd_100',
  'bonus_rush_yd_200','bonus_rec_yd_100','bonus_rec_yd_200'];
const numeric=value=>typeof value==='number'&&Number.isFinite(value);
const norm=name=>String(name??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  .replace(/\b(jr|sr|ii|iii|iv)\.?\b/g,'').replace(/[^a-z]/g,'');
const cdf=z=>{
  const t=1/(1+.2316419*Math.abs(z));
  const tail=.3989422804014327*Math.exp(-z*z/2)*t*(.319381530+t*(-.356563782+t*(1.781477937+t*(-1.821255978+1.330274429*t))));
  return z>=0?1-tail:tail;
};
const offenseKey=key=>/^(pass_|rush_|rec|bonus_(pass|rush|rec|fd)|fum|st_)/.test(key);
const family=stat=>String(stat??'').startsWith('pass_')?'pass':String(stat??'').startsWith('rush_')?'rush':
  ['rec','rec_yd','rec_td'].includes(stat)?'rec':null;
const relevantFamilies=(markets,position)=>{
  const primary={QB:['pass','rush'],RB:['rush','rec'],WR:['rec'],TE:['rec']}[position]??[];
  return new Set([...primary,...markets.map(m=>family(m.stat)).filter(x=>['pass','rush','rec'].includes(x))]);
};
const scoringFamily=key=>key.startsWith('bonus_pass')||key.startsWith('pass_')?'pass':
  key.startsWith('bonus_rush')||key.startsWith('rush_')?'rush':
  key.startsWith('bonus_rec')||key.startsWith('rec')?'rec':null;
const unsupportedRelevant=(key,families,position)=>key.startsWith('fum')||
  key===`bonus_fd_${String(position).toLowerCase()}`||
  (key.startsWith('bonus_rush_rec_')&&(families.has('rush')||families.has('rec')))||
  families.has(scoringFamily(key));
export function headshotUrl(id) {
  return /^\d+$/.test(String(id??''))?`https://sleepercdn.com/content/nfl/players/thumb/${id}.jpg`:null;
}
export function scoreMarketStats(markets,scoring={},position='') {
  const families=relevantFamilies(markets,position);
  const applicable=stats.filter(stat=>families.has(family(stat)));
  const usable=new Map(markets.filter(m=>m.status==='available'&&m.freshness==='current'&&
    numeric(m.expected)&&m.expected>=0&&['normal','poisson','negative-binomial'].includes(m.distribution)).map(m=>[m.stat,m]));
  const included=applicable.filter(stat=>numeric(scoring[stat])&&scoring[stat]!==0&&usable.has(stat));
  const missingStats=applicable.filter(stat=>numeric(scoring[stat])&&scoring[stat]!==0&&!usable.has(stat));
  const supported=new Set([...stats,...yardBonuses,'bonus_rec_rb','bonus_rec_wr','bonus_rec_te']);
  const unsupportedScoring=Object.entries(scoring).filter(([key,rate])=>
    offenseKey(key)&&numeric(rate)&&rate!==0&&!supported.has(key)&&
    unsupportedRelevant(key,families,position)).map(([key])=>key).sort();
  let points=included.reduce((sum,stat)=>sum+usable.get(stat).expected*scoring[stat],0);
  const bonuses=[];
  for(const key of yardBonuses) {
    const rate=scoring[key];
    if(!numeric(rate)||rate===0)continue;
    const [,stat,threshold]=key.match(/^bonus_(pass_yd|rush_yd|rec_yd)_(\d+)$/)??[];
    if(!families.has(family(stat)))continue;
    const market=usable.get(stat);
    if(!market||market.distribution!=='normal'||!(market.estimatedUncertainty>0)){
      if(!missingStats.includes(key))missingStats.push(key);
      continue;
    }
    const probability=1-cdf((Number(threshold)-market.expected)/market.estimatedUncertainty);
    const contribution=rate*probability;
    points+=contribution;
    bonuses.push({key,probability,points:contribution,model:'normal-tail'});
  }
  const positionalKey='bonus_rec_'+String(position).toLowerCase();
  if(numeric(scoring[positionalKey])&&scoring[positionalKey]!==0) {
    if(usable.has('rec')){const contribution=usable.get('rec').expected*scoring[positionalKey];points+=contribution;bonuses.push({key:positionalKey,points:contribution,model:'per-reception'});}
    else if(!missingStats.includes(positionalKey))missingStats.push(positionalKey);
  }
  const coreProjectionStatus=!included.length?'unavailable':!missingStats.length?'complete':'partial';
  const coreProjectedPoints=coreProjectionStatus==='complete'?points:null;
  const projectionStatus=coreProjectionStatus==='complete'&&unsupportedScoring.length?'partial':
    coreProjectionStatus;
  return {projectionStatus,projectedPoints:projectionStatus==='complete'?points:null,
    coreProjectionStatus,coreProjectedPoints,coreOmittedScoring:unsupportedScoring,
    partialPoints:included.length?points:null,includedStats:included,missingStats,unsupportedScoring,bonuses};
}
const sameFixture=(a,game)=>{
  const home=teamIdentity(game.home).name,away=teamIdentity(game.away).name;
  return a.home===home&&a.away===away&&Math.abs(Date.parse(a.kickoff)-Date.parse(game.date+'T18:00:00Z'))<36*3600000;
};
export function buildPlayerProfiles({markets=[],exchangeRows=[],touchdowns=[],snapshots=[],players={},scoring={},games=[],season,week,now=Date.now()}) {
  const weekGames=games.filter(g=>Number(g.week)===Number(week));
  const byName=new Map();
  for(const [id,p] of Object.entries(players)) {
    if(!p?.full_name||!p.team||!['QB','RB','WR','TE'].includes(p.position))continue;
    const key=norm(p.full_name);
    if(!byName.has(key))byName.set(key,[]);
    byName.get(key).push({id,...p});
  }
  const profiles=new Map();
  const identify=(name,home,away)=>{
    const teams=[home,away].map(code=>teamIdentity(code).abbr);
    const matches=(byName.get(norm(name))??[]).filter(p=>teams.includes(teamIdentity(p.team).abbr));
    return matches.length===1?matches[0]:null;
  };
  const ensure=(id,name,home,away,kickoff,eventId)=>{
    const p=id?players[id]:null;
    const key=id?`id:${id}`:`unresolved:${eventId}:${norm(name)}:${home}:${away}`;
    if(!profiles.has(key))profiles.set(key,{playerId:p?id:null,name:p?.full_name??name,position:p?.position??null,
      team:p?.team??null,home,away,kickoff,sportsbook:[],exchange:[],touchdowns:[],archived:null});
    return profiles.get(key);
  };
  for(const m of markets) {
    const game=weekGames.find(g=>sameFixture(m,g));
    if(!game||Date.parse(m.kickoff)<=now)continue;
    const assigned=m.playerId!=null?players[m.playerId]:null;
    const verified=assigned&&norm(assigned.full_name)===norm(m.player)&&
      [game.home,game.away].map(t=>teamIdentity(t).abbr).includes(teamIdentity(assigned.team).abbr);
    const p=m.playerId!=null?(verified?{id:m.playerId,...assigned}:null):
      identify(m.player,game.home,game.away);
    ensure(p?.id,m.player,game.home,game.away,m.kickoff,m.eventId).sportsbook.push(m);
  }
  for(const r of exchangeRows) {
    if(Number(r.season)!==Number(season)||Number(r.week)!==Number(week)||Date.parse(r.kickoff)<=now||
      !weekGames.some(g=>g.home===r.home&&g.away===r.away))continue;
    const p=players[r.playerId];
    const verified=p&&norm(p.full_name)===norm(r.name)&&[r.home,r.away].map(t=>teamIdentity(t).abbr).includes(teamIdentity(p.team).abbr);
    ensure(verified?r.playerId:null,r.name,r.home,r.away,r.kickoff,r.id??r.name).exchange.push(r);
  }
  for(const r of touchdowns) {
    if(/\bD\/ST\b/i.test(r.name??''))continue;
    if(Number(r.season)!==Number(season)||Number(r.week)!==Number(week)||Date.parse(r.kickoff)<=now||
      !weekGames.some(g=>g.home===r.home&&g.away===r.away))continue;
    const p=identify(r.name,r.home,r.away);
    ensure(p?.id,r.name,r.home,r.away,r.kickoff,r.ticker??r.name).touchdowns.push(r);
  }
  for(const row of snapshots){
    const game=weekGames.find(g=>g.id===row.gameId);
    const player=players[row.playerId];
    if(!game||!player||norm(player.full_name)!==norm(row.player)||
      ![game.home,game.away].map(t=>teamIdentity(t).abbr).includes(teamIdentity(player.team).abbr)||
      teamIdentity(row.playerTeam).abbr!==teamIdentity(player.team).abbr||
      Date.parse(row.kickoff)<=now||Date.parse(row.created)>=Date.parse(row.kickoff)||
      Date.parse(row.created)>now||!Number.isFinite(Date.parse(row.sourceCapturedAt))||
      Date.parse(row.sourceCapturedAt)>Date.parse(row.created))continue;
    const profile=ensure(String(row.playerId),row.player,game.home,game.away,row.kickoff,row.gameId);
    if(!profile.archived||Date.parse(row.created)>Date.parse(profile.archived.created))profile.archived=row;
  }
  const result=[...profiles.values()].map(profile=>{
    const byStat=new Map();
    for(const row of profile.exchange){
      if(!byStat.has(row.stat))byStat.set(row.stat,new Map());
      byStat.get(row.stat).set(row.created,row);
    }
    profile.exchange=[...byStat.values()].map(observed=>{
      const observations=[...observed.values()].sort((a,b)=>Date.parse(a.created)-Date.parse(b.created));
      return {...observations.at(-1),observations};
    });
    const scored=profile.playerId?scoreMarketStats(profile.sportsbook,scoring,profile.position):
      {projectionStatus:'unavailable',projectedPoints:null,coreProjectionStatus:'unavailable',
        coreProjectedPoints:null,coreOmittedScoring:[],partialPoints:null,includedStats:[],
        missingStats:[],unsupportedScoring:[],bonuses:[]};
    return {...profile,...scored,marketCount:profile.sportsbook.length+profile.exchange.length+profile.touchdowns.length};
  }).sort((a,b)=>{
    if(a.coreProjectedPoints!==null&&b.coreProjectedPoints!==null)
      return b.coreProjectedPoints-a.coreProjectedPoints||a.name.localeCompare(b.name);
    if(a.coreProjectedPoints!==null)return -1;
    if(b.coreProjectedPoints!==null)return 1;
    return b.marketCount-a.marketCount||a.name.localeCompare(b.name);
  });
  return {profiles:result,rankedCount:result.filter(p=>p.coreProjectedPoints!==null).length};
}
