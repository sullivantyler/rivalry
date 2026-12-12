import {teamIdentity} from '../dist/nfl-teams.js';
import {projectKdst} from '../dist/kdst-model.js';

const categories=['touchdown','fieldGoal','turnover','punt','other'];
const avg=xs=>xs.length?xs.reduce((s,x)=>s+x,0)/xs.length:null;
const finite=x=>Number.isFinite(x);
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const priorTo=(row,game)=>row.season<game.season||row.season===game.season&&row.week<game.week;
const normalized=x=>String(x??'').trim().toLowerCase().replace(/[^a-z0-9]/g,'');
const teamAliases={LAR:'LA',JAC:'JAX',WSH:'WAS'};
const codeForName=name=>{
  const n=normalized(name);
  for(const code of Object.keys(teamAliases).concat(['ARI','ATL','BAL','BUF','CAR','CHI','CIN','CLE','DAL','DEN','DET','GB','HOU','IND','KC','LAC','LV','MIA','MIN','NE','NO','NYG','NYJ','PHI','PIT','SEA','SF','TB','TEN','WAS'])){
    const id=teamIdentity(code),alt=teamAliases[code]??code;
    if(n===normalized(id.name)||n===normalized(alt)||n===normalized(code))return alt;
  }
  return null;
};

export function marketGameEnvironment(quotes,game,{asOf=Date.now(),maxAgeMs=15*60_000}={}){
  const kickoff=Date.parse(game.kickoff??'');
  if(!finite(kickoff)||!finite(asOf)||asOf>=kickoff)return null;
  const rows=(quotes??[]).filter(q=>{
    const captured=Date.parse(q.capturedAt??''),updated=Date.parse(q.sourceUpdatedAt??'');
    return q.sourceType==='bookmaker'&&q.marketType&&q.provider&&q.bookmaker&&
      q.eventId&&Date.parse(q.kickoff??'')===kickoff&&q.home&&q.away&&
      codeForName(q.home)===game.home&&codeForName(q.away)===game.away&&
      finite(captured)&&finite(updated)&&updated<=captured&&captured<kickoff&&captured<=asOf&&updated<=asOf&&asOf-updated<=maxAgeMs;
  });
  const books=new Map();
  for(const q of rows){const key=`${q.provider}|${q.bookmaker}|${q.eventId}`;const book=books.get(key)||{};
    (book[q.marketType]??=[]).push(q);books.set(key,book);}
  const pointRows=[];
  for(const [key,book] of books){
    const totals=book.totals??[],spreads=book.spreads??[];
    const totalGroups=new Map();
    for(const q of totals){if(!['Over','Under'].includes(q.selection)||!finite(q.line)||!(q.priceDecimal>1))continue;
      const k=`${q.line}|${q.sourceUpdatedAt}|${q.capturedAt}`,sides=totalGroups.get(k)||{};sides[q.selection]=q;totalGroups.set(k,sides);}
    const pairedTotals=[...totalGroups.values()].filter(s=>s.Over&&s.Under);
    if(!pairedTotals.length)continue;
    pairedTotals.sort((a,b)=>Date.parse(b.Over.sourceUpdatedAt)-Date.parse(a.Over.sourceUpdatedAt));
    const t=pairedTotals[0].Over;
    const spreadGroups=new Map();
    for(const q of spreads){if(!finite(q.line)||!(q.priceDecimal>1))continue;
      const code=codeForName(q.selection);if(!code)continue;
      const k=`${q.sourceUpdatedAt}|${q.capturedAt}`,sides=spreadGroups.get(k)||{};sides[code]=q;spreadGroups.set(k,sides);}
    const pairedSpreads=[...spreadGroups.values()].filter(s=>s[game.home]&&s[game.away]);
    pairedSpreads.sort((a,b)=>Date.parse(b[game.home].sourceUpdatedAt)-Date.parse(a[game.home].sourceUpdatedAt));
    if(!pairedSpreads.length)continue;
    const h=pairedSpreads[0][game.home],a=pairedSpreads[0][game.away];
    if(h.sourceUpdatedAt!==a.sourceUpdatedAt||h.capturedAt!==a.capturedAt||Math.abs(h.line+a.line)>.26)continue;
    // Odds API spread points are the handicap for the named team: -2.5 means
    // that team is favored by 2.5. Convert to the repository's home-favorite sign.
    const homeSpread=-((h.line-a.line)/2),total=t.line;
    pointRows.push({key,homePoints:(total+homeSpread)/2,awayPoints:(total-homeSpread)/2,
      capturedAt:[t.capturedAt,h.capturedAt].sort().at(-1),sourceUpdatedAt:[t.sourceUpdatedAt,h.sourceUpdatedAt].sort().at(-1),
      provider:t.provider,bookmaker:t.bookmaker,bookmakerName:t.bookmakerName??t.bookmaker,totalLine:total,homeSpread});
  }
  if(!pointRows.length)return null;
  const med=key=>{const vals=pointRows.map(x=>x[key]).sort((a,b)=>a-b),m=Math.floor(vals.length/2);return vals.length%2?vals[m]:(vals[m-1]+vals[m])/2;};
  return {eventId:rows[0].eventId,home:game.home,away:game.away,
    homePoints:med('homePoints'),awayPoints:med('awayPoints'),total:med('totalLine'),
    source:'timestamped sportsbook consensus',providerCount:new Set(pointRows.map(r=>r.provider)).size,
    bookmakerCount:new Set(pointRows.map(r=>r.bookmaker)).size,
    capturedAt:pointRows.map(r=>r.capturedAt).sort().at(-1),sourceUpdatedAt:pointRows.map(r=>r.sourceUpdatedAt).sort().at(-1),
    books:pointRows};
}

function seeded(seed){let a=seed>>>0;return ()=>{a+=0x6D2B79F5;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};}
function poisson(mean,rng){if(!(mean>0))return 0;if(mean>25){let value=Math.round(mean+Math.sqrt(mean)*normal(rng));return Math.max(0,value);}const limit=Math.exp(-mean);let p=1,k=0;do{k++;p*=rng();}while(p>limit&&k<100);return k-1;}
function normal(rng){const u=Math.max(1e-12,rng()),v=Math.max(1e-12,rng());return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v);}
function binomial(n,p,rng){let total=0;for(let i=0;i<n;i++)if(rng()<p)total++;return total;}
function choose(weights,rng){const sum=weights.reduce((a,b)=>a+b,0);if(!(sum>0))return weights.length-1;let x=rng()*sum;for(let i=0;i<weights.length;i++){x-=weights[i];if(x<=0)return i;}return weights.length-1;}
function chronological(rows){return [...rows].sort((a,b)=>a.season-b.season||a.week-b.week);}
function teamRows(rows,team){return rows.filter(r=>r.team===team);}
function facingRows(rows,team){return rows.filter(r=>r.opponent===team);}
function flatten(rows){return rows.flatMap(r=>r.driveSamples??[]);}
function rates(drives,field='outcome'){
  const counts=Object.fromEntries(categories.map(k=>[k,0]));let n=0;
  for(const d of drives){const c=d[field];if(Object.hasOwn(counts,c)){counts[c]++;n++;}}
  return {counts,n,p:categories.map(c=>n?counts[c]/n:0)};
}
function smoothedCounts(a,b,prior){
  const ra=rates(a),rb=rates(b),all=[...a,...b],base=rates(all).p;
  const p=categories.map((_,i)=>.48*ra.p[i]+.48*rb.p[i]+.04*base[i]);
  const sum=p.reduce((x,y)=>x+y,0)||1;return p.map(x=>x/sum);
}
export function outOfRangeCategoryRates(ownRows,defRows){
  const count=rows=>{
    const counts=Object.fromEntries(categories.map(key=>[key,0]));let n=0;
    for(const row of rows)for(const drive of row.driveSamples||[]){
      if(Number.isFinite(drive.deepest)&&drive.deepest<=40)continue;
      if(Object.hasOwn(counts,drive.outcome)){counts[drive.outcome]++;n++;}
    }
    return {counts,n,p:categories.map(key=>n?counts[key]/n:0)};
  };
  const own=count(ownRows),allowed=count(defRows),pooled=count([...ownRows,...defRows]);
  if(!own.n&&!allowed.n&&!pooled.n)return smoothedCounts(flatten(ownRows),flatten(defRows),flatten([...ownRows,...defRows]));
  const p=categories.map((_,i)=>.48*own.p[i]+.48*allowed.p[i]+.04*pooled.p[i]);
  const sum=p.reduce((a,b)=>a+b,0)||1;return p.map(value=>value/sum);
}
function rangeProb(ownRows,defRows){
  const rateOf=rs=>{const entries=rs.reduce((n,r)=>n+(Number(r.scoringRangeOutcomes?.entry40)||0),0),drives=rs.reduce((n,r)=>n+(Number(r.driveCount)||0),0);return drives?entries/drives:null;};
  const a=rateOf(ownRows),b=rateOf(defRows);
  return clamp((a??.36)*.48+(b??.36)*.48+.04*.36,.08,.8);
}
function hasRangeFourth(d){return (d.fourthDowns||[]).some(x=>finite(x.yardline100)&&x.yardline100<=40);}
function rangeCategoryRates(ownRows,defRows){
  // Fourth-down actions are simulated separately below. Learn the non-fourth
  // scoring-range drive outcomes here so historical field goals are not
  // counted once as a terminal drive outcome and again as a simulated 4th-down kick.
  const calc=rs=>{let entries=0,td=0,fg=0;for(const r of rs){
    const sample=(r.driveSamples||[]).filter(d=>Number.isFinite(d.deepest)&&d.deepest<=40&&!hasRangeFourth(d));
    if(sample.length){entries+=sample.length;td+=sample.filter(d=>d.outcome==='touchdown').length;fg+=sample.filter(d=>d.outcome==='fieldGoal').length;}
    else {const o=r.scoringRangeOutcomes;if(!o)continue;entries+=o.entry40||0;td+=o.touchdown||0;fg+=o.fieldGoal||0;}
  }return entries?{td:td/entries,fg:fg/entries,stall:Math.max(0,1-(td+fg)/entries)}:null;};
  const a=calc(ownRows),b=calc(defRows),v={td:.16,fg:.29,stall:.55};
  for(const key of Object.keys(v))v[key]=clamp((a?.[key]??v[key])*.48+(b?.[key]??v[key])*.48+v[key]*.04,.01,.98);
  const s=v.td+v.fg+v.stall;return {touchdown:v.td/s,fieldGoal:v.fg/s,turnover:v.stall/s,punt:0,other:0};
}
function pgrFor(rows,fn){const values=rows.map(fn).filter(finite);return avg(values);}
function offenseGameMean(history,team,opponent){
  const own=chronological(history.filter(g=>(g.home===team||g.away===team)&&g.teams?.[team]?.pointsScored!=null)).slice(-8);
  const allowed=chronological(history.filter(g=>(g.home===opponent||g.away===opponent)&&g.teams?.[opponent]?.pointsAllowed!=null)).slice(-8);
  const a=avg(own.map(g=>g.teams[team].pointsScored)),b=avg(allowed.map(g=>g.teams[opponent].pointsAllowed));
  const league=avg(history.flatMap(g=>[g.teams?.[g.home]?.pointsScored,g.teams?.[g.away]?.pointsScored]).filter(finite))??21;
  return clamp((a??league)*.55+(b??league)*.35+league*.10,7,40);
}
function buildTemplatePools(own,def){
  const pools={};
  for(const category of categories)for(const range of [false,true]){
    const filter=rows=>rows.filter(d=>Object.hasOwn(d,'outcome')&&d.outcome===category&&((Number.isFinite(d.deepest)&&d.deepest<=40)===range));
    const a=filter(own),b=filter(def);pools[`${category}|${range}`]=[...(a.length?a:own),...(b.length?b:def)];
  }
  pools.fallback=[...own,...def];return pools;
}
function selectTemplate(pools,category,range,rng){
  const pool=pools[`${category}|${range}`]??pools.fallback;
  return pool.length?pool[Math.floor(rng()*pool.length)]:null;
}
const fourthDownCache=new Map(),rateCache=new WeakMap();
function p4Prob(decisions,team,state,cacheKey='',coach=null){
  const key=`${cacheKey}|${team}|${coach??''}|${Math.round(state.yardline100/5)}|${Math.round(state.yardsToGo/2)}|${Math.round(state.secondsRemaining/300)}|${Math.round(state.scoreDiff/7)}`;
  if(fourthDownCache.has(key))return fourthDownCache.get(key);
  if(!decisions.length)return [0.25,.55,.20];
  const nearest=decisions.map(d=>{
    const dist=(Math.abs(d.yardline100-state.yardline100)/18)**2+
      (Math.abs(d.yardsToGo-state.yardsToGo)/5)**2+
      (Math.abs(d.secondsRemaining-state.secondsRemaining)/1200)**2+
      (Math.abs(d.scoreDiff-state.scoreDiff)/12)**2;
    const same=(d.team===team?1.7:1)*(coach&&d.coach===coach?1.8:1);
    return {d,w:same*Math.exp(-.5*dist)};
  }).sort((a,b)=>b.w-a.w).slice(0,35);
  const counts=[.5,.5,.5];const index={go:0,fieldGoal:1,punt:2};
  for(const row of nearest){const k=index[row.d.action];if(k!==undefined)counts[k]+=row.w;}
  const total=counts.reduce((a,b)=>a+b,0),result=counts.map(x=>x/total);fourthDownCache.set(key,result);return result;
}
function makeRate(attempts,distance,kickerId,kind='FG'){
  let memo=rateCache.get(attempts);if(!memo){memo=new Map();rateCache.set(attempts,memo);}
  const cacheKey=`${kind}|${distance}|${kickerId??''}`;if(memo.has(cacheKey))return memo.get(cacheKey);
  const valid=attempts.filter(k=>k.kind===kind&&k.result&&(!k.blocked)&&
    (kind==='PAT'||finite(k.distance)));
  if(kind==='PAT'){
    const global=valid.filter(k=>['good','made'].includes(k.result)).length,gn=valid.filter(k=>['good','made','failed','missed'].includes(k.result)).length;
    const player=valid.filter(k=>k.playerId===kickerId&&['good','made'].includes(k.result)).length,pn=valid.filter(k=>k.playerId===kickerId&&['good','made','failed','missed'].includes(k.result)).length;
    const base=(global+1)/(gn+2),result={p:pn?(player+24*base)/(pn+24):base,n:pn,source:pn?'player prior + league shrinkage':'league prior'};memo.set(cacheKey,result);return result;
  }
  const band=k=>Math.max(15,Math.min(65,Math.round(k.distance/5)*5));
  const subset=valid.filter(k=>Math.abs(k.distance-distance)<=5);
  const baseSet=subset.length>=100?subset:valid.filter(k=>band(k)===band({distance}));
  const made=baseSet.filter(k=>k.result==='made').length,total=baseSet.filter(k=>['made','missed'].includes(k.result)).length;
  const globalMade=valid.filter(k=>k.result==='made').length,globalN=valid.filter(k=>['made','missed'].includes(k.result)).length;
  const globalP=(globalMade+1)/(globalN+2),playerRows=baseSet.filter(k=>k.playerId===kickerId),playerMade=playerRows.filter(k=>k.result==='made').length,playerN=playerRows.filter(k=>['made','missed'].includes(k.result)).length;
  const distP=(made+20*globalP)/(total+20),p=playerN?(playerMade+30*distP)/(playerN+30):distP;
  const result={p:clamp(p,.15,.99),n:playerN,source:playerN?'distance and kicker history, shrunk to league':'distance-bucket historical league rate'};memo.set(cacheKey,result);return result;
}
function targetMarketScore(market,team,fallback){return market&&finite(market[team==='home'?'homePoints':'awayPoints'])?market[team==='home'?'homePoints':'awayPoints']:fallback;}
function adjustCategoryWeights(weights,targetPointsPerDrive,patMake,fgMake){
  const pts={touchdown:6+patMake,fieldGoal:3*fgMake,turnover:0,punt:0,other:0};
  const expAt=delta=>{
    const w=categories.map(c=>weights[c]*Math.exp(clamp(delta*pts[c],-8,8))),sum=w.reduce((s,x)=>s+x,0)||1;
    return {expected:w.reduce((s,x,i)=>s+x*pts[categories[i]],0)/sum,p:w.map(x=>x/sum)};
  };
  let lo=-5,hi=5;for(let i=0;i<45;i++){const m=(lo+hi)/2;if(expAt(m).expected<targetPointsPerDrive)lo=m;else hi=m;}
  const result=expAt((lo+hi)/2);return Object.fromEntries(categories.map((c,i)=>[c,result.p[i]]));
}
function adjustSharedEnvironment(pRange,rangeWeights,outOfRangeWeights,targetPointsPerDrive,patMake,fgMake){
  const pts={touchdown:6+patMake,fieldGoal:3*fgMake,turnover:0,punt:0,other:0};
  const tilt=(weights,delta)=>{const w=categories.map(c=>(weights[c]||0)*Math.exp(clamp(delta*pts[c],-8,8))),sum=w.reduce((s,x)=>s+x,0)||1;return Object.fromEntries(categories.map((c,i)=>[c,w[i]/sum]));};
  const expected=(delta)=>{
    const r=tilt(rangeWeights,delta),a=tilt(outOfRangeWeights,delta);
    const er=categories.reduce((s,c)=>s+r[c]*pts[c],0),ea=categories.reduce((s,c)=>s+a[c]*pts[c],0);
    return pRange*er+(1-pRange)*ea;
  };
  let lo=-5,hi=5;for(let i=0;i<45;i++){const m=(lo+hi)/2;if(expected(m)<targetPointsPerDrive)lo=m;else hi=m;}
  return {range:tilt(rangeWeights,(lo+hi)/2),all:tilt(outOfRangeWeights,(lo+hi)/2)};
}
function probabilitiesToMap(p){return Object.fromEntries(categories.map((c,i)=>[c,p[i]]));}
function categoricalOutcome(weights,rng){return categories[choose(categories.map(c=>weights[c]||0),rng)];}
function gameKickStats(){return {fg_made_0_19:0,fg_made_20_29:0,fg_made_30_39:0,fg_made_40_49:0,fg_made_50_59:0,fg_made_60_:0,fg_missed_0_19:0,fg_missed_20_29:0,fg_missed_30_39:0,fg_missed_40_49:0,fg_missed_50_59:0,fg_missed_60_:0,pat_made:0,pat_missed:0};}
const distBin=d=>d<20?'0_19':d<30?'20_29':d<40?'30_39':d<50?'40_49':d<60?'50_59':'60_';
function actualKickerStats(kicks,playerId,gameId){const out=gameKickStats();for(const k of kicks){if(k.gameId!==gameId||k.playerId!==playerId||k.blocked)continue;if(k.kind==='FG'&&finite(k.distance)&&['made','missed'].includes(k.result))out[`fg_${k.result==='made'?'made':'missed'}_${distBin(k.distance)}`]++;if(k.kind==='PAT'&&['good','failed','made','missed'].includes(k.result))out[k.result==='good'||k.result==='made'?'pat_made':'pat_missed']++;}return out;}
function summarizeKickCounts(rows){
  if(!rows.length)return null;const means=Object.fromEntries(Object.keys(rows[0]).map(k=>[k,avg(rows.map(r=>r[k]))??0]));
  const bands=['0_19','20_29','30_39','40_49','50_59','60_'];
  const byDistance=Object.fromEntries(bands.map(b=>{const attempts=means[`fg_made_${b}`]+means[`fg_missed_${b}`];return [b,{attempts,made:means[`fg_made_${b}`],makeRate:attempts?means[`fg_made_${b}`]/attempts:null}];}));
  return {...means,fgAttempts:bands.reduce((s,b)=>s+means[`fg_made_${b}`]+means[`fg_missed_${b}`],0),fgMakes:bands.reduce((s,b)=>s+means[`fg_made_${b}`],0),patAttempts:means.pat_made+means.pat_missed,patMakeRate:means.pat_made+means.pat_missed?means.pat_made/(means.pat_made+means.pat_missed):null,byDistance};
}

// Attribute non-blocked historical field-goal attempts to the drive decision that
// produced them. Keep attempts without a matching drive sample explicitly unclassified.
export function actualFgSourceCounts({kicks,driveSamples,gameId,team}){
  const drives=new Map((driveSamples||[]).map(row=>[String(row.id),row]));
  const counts={fourthDown:0,scoringRange:0,outsideRange:0,unclassified:0};
  for(const kick of kicks||[]){
    if(kick.gameId!==gameId||kick.team!==team||kick.kind!=='FG'||kick.blocked||
      !finite(kick.distance)||!['made','missed'].includes(kick.result))continue;
    const drive=drives.get(String(kick.driveId));
    if(!drive){counts.unclassified++;continue;}
    if((drive.fourthDowns||[]).some(row=>row.action==='fieldGoal'))counts.fourthDown++;
    else if(finite(drive.deepest)&&drive.deepest<=40)counts.scoringRange++;
    else if(finite(drive.deepest))counts.outsideRange++;
    else counts.unclassified++;
  }
  return counts;
}

export function forecastJointGame({game,history,pbpRows,decisions,kicks,model,scoring,market=null,
  kickerIds={},simulations=500,seed=1}){
  const priorStats=history.filter(g=>priorTo(g,game));
  const priorPbp=chronological(pbpRows.filter(r=>priorTo(r,game)));
  const priorDecisions=decisions.filter(d=>priorTo(d,game));
  const priorKicks=kicks.filter(k=>priorTo(k,game));
  const rng=seeded(seed), teams=[game.away,game.home],offense={},defenseMeans={},kickerOutput={};
  for(const team of teams){
    const defender=team===game.home?game.away:game.home;
    const ownRows=chronological(priorPbp.filter(r=>r.team===team)).slice(-12);
    const defRows=chronological(priorPbp.filter(r=>r.opponent===defender)).slice(-12);
    const ownDrives=flatten(ownRows),allowedDrives=flatten(defRows);
    const pRange=rangeProb(ownRows,defRows);
    const outOfRangeWeights=outOfRangeCategoryRates(ownRows,defRows);
    const rangeWeights=rangeCategoryRates(ownRows,defRows);
    const teamKicks=priorKicks.filter(k=>k.team===team),tdKicks=teamKicks.filter(k=>k.kind==='PAT');
    const pat=makeRate(tdKicks,0,null,'PAT'),playerPat=makeRate(priorKicks.filter(k=>k.kind==='PAT'),0,kickerIds[team],'PAT');
    const fgAvg=makeRate(teamKicks,35,null).p,playerFg=makeRate(priorKicks,35,kickerIds[team]);
    const ownHistory=priorStats.filter(g=>g.home===team||g.away===team);
    const defHistory=priorStats.filter(g=>g.home===defender||g.away===defender);
    const meanDrives=clamp(((avg(ownRows.slice(-8).map(r=>r.driveCount))??11.3)+(avg(defRows.slice(-8).map(r=>r.driveCount))??11.3))/2,8,16);
    const fallback=offenseGameMean(priorStats,team,defender);
    const envMarket=market&&finite(market[team===game.home?'homePoints':'awayPoints'])?market[team===game.home?'homePoints':'awayPoints']:null;
    const expectedScore=envMarket??fallback;
    const adjusted=adjustSharedEnvironment(pRange,rangeWeights,outOfRangeWeights,expectedScore/meanDrives,pat.p,fgAvg);
    const ownTemplates=ownDrives,defTemplates=allowedDrives;
    const rangeDriveN=ownRows.reduce((n,r)=>n+(r.scoringRangeOutcomes?.entry40||0),0)+defRows.reduce((n,r)=>n+(r.scoringRangeOutcomes?.entry40||0),0);
    const rangeFourth=ownDrives.concat(allowedDrives).filter(d=>Number.isFinite(d.deepest)&&d.deepest<=40&&hasRangeFourth(d)).length;
    const pFourth=clamp(rangeDriveN?rangeFourth/rangeDriveN:.24,.02,.65);
    const depths=ownDrives.concat(allowedDrives).filter(d=>Number.isFinite(d.deepest)&&d.deepest<=40).map(d=>d.deepest);
    // Policy inputs must match the simulated state: decisions outside the red zone
    // do not inform whether a kick/go/punt decision occurs inside scoring range.
    const ytgRows=priorDecisions.filter(d=>(d.team===team||d.opponent===defender)&&d.yardline100<=40);
    const coachHistory=priorDecisions.filter(d=>d.team===team&&d.coach).sort((a,b)=>b.season-a.season||b.week-a.week);
    const currentCoach=coachHistory[0]?.coach??null;
    const targetDefHistory=priorPbp.filter(r=>r.opponent===team),leagueDefRows=priorPbp;
    const rate=(field,denom)=>{
      const vals=targetDefHistory.map(r=>denom(r)>0?r[field]/denom(r):null).filter(finite);
      const global=leagueDefRows.map(r=>denom(r)>0?r[field]/denom(r):null).filter(finite);
      return vals.length?avg(vals.slice(-16))*.75+(avg(global)||0)*.25:0;
    };
    const defSackRate=rate('sacks',r=>r.dropbacks),defIntRate=rate('interceptions',r=>r.passAttempts);
    const leagueSackRate=avg(leagueDefRows.map(r=>r.dropbacks>0?r.sacks/r.dropbacks:null).filter(finite))??.06;
    const leagueIntRate=avg(leagueDefRows.map(r=>r.passAttempts>0?r.interceptions/r.passAttempts:null).filter(finite))??.025;
    const latestKickDepth=teamKicks.length?teamKicks.sort((a,b)=>b.season-a.season||b.week-a.week).slice(0,20):[];
    const recoveryRows=priorStats.filter(g=>(g.home===team||g.away===team)&&finite(g.teams?.[team]?.def_fumbles_forced));
    const recoveryRate=avg(recoveryRows.slice(-16).map(g=>(g.teams?.[team]?.fumble_recovery_opp??0)/Math.max(1,g.teams?.[team]?.def_fumbles_forced)))??.55;
    const expectedProjection=model?projectKdst(game,team,priorStats,model).stats:null;
    const latestQBGame=ownRows.slice(-1)[0],latestQB=latestQBGame?.qbs?.slice().sort((a,b)=>b.dropbacks-a.dropbacks)[0]??null;
    const qbHistory=ownRows.flatMap(r=>(r.qbs||[]).filter(q=>latestQB&&q.playerId===latestQB.playerId));
    const qbDropbacks=qbHistory.reduce((n,q)=>n+q.dropbacks,0),qbSacks=qbHistory.reduce((n,q)=>n+q.sacks,0),qbAttempts=qbHistory.reduce((n,q)=>n+q.attempts,0),qbInts=qbHistory.reduce((n,q)=>n+q.interceptions,0);
    offense[team]={meanDrives,pRange,outOfRangeWeights,rangeWeights,adjusted,ownTemplates,defTemplates,templates:buildTemplatePools(ownTemplates,defTemplates),pFourth,depths,ytgRows,coach:currentCoach,pat,expectedScore,expectedProjection,
      priors:{teamGames:ownRows.length,opponentDefenseGames:defRows.length,drives:ownDrives.length+allowedDrives.length,
        projectedQB:latestQB?.playerId??null,qbGames:qbHistory.length,qbSackRate:qbDropbacks?qbSacks/qbDropbacks:null,qbInterceptionRate:qbAttempts?qbInts/qbAttempts:null},
      meanYards:clamp(((avg(ownRows.slice(-8).map(r=>r.plays?100*r.yards/r.plays:null).filter(finite))??5.3)*meanDrives),120,550),
      targetKicker:kickerIds[team]??null,fgHistory:teamKicks,playerKicks:priorKicks,tdKicks,pat,playerPat,playerFg,
      targetDefHistory,leagueDefRows,defSackRate,defIntRate,leagueSackRate,leagueIntRate,
      recoveryRate:clamp(recoveryRate,.15,.9),
      fumbleRecoveryRate:clamp(rate('fumble_recovery_opp',r=>Math.max(1,r.def_fumbles_forced||1)),.25,.85),
      defFumbleRate:Math.max(0,avg(ownHistory.slice(-16).map(g=>(g.teams?.[team]?.def_fumbles_forced??0)/Math.max(1,g.teams?.[team]?.driveCount??11)))||0)};
    if(model){defenseMeans[team]=projectKdst(game,team,priorStats,model).stats;}
  }
  const draws={};for(const team of teams){draws[team]={DEF:[],KTeam:[],KIndividual:[],teamKickStats:[],individualKickStats:[],rangeEntries:[],fourthDownEvents:[],
    fgFromFourthDown:[],fgFromScoringRangeOutcome:[],fgFromOutsideRangeOutcome:[]};}
  const pointsScored={};
  for(let s=0;s<simulations;s++){
    const side=Object.fromEntries(teams.map(team=>[team,{score:0,yards:0,dropbacks:0,passAttempts:0,passSacks:0,intThrown:0,drives:0,rangeEntries:0,fourthDownEvents:0,
      fgFromFourthDown:0,fgFromScoringRangeOutcome:0,fgFromOutsideRangeOutcome:0,k:gameKickStats(),kPlayer:gameKickStats()}]));
    const driveCounts=Object.fromEntries(teams.map(team=>[team,poisson(offense[team].meanDrives,rng)]));
    const maxDrives=Math.max(driveCounts[game.away],driveCounts[game.home]);
    for(let idx=0;idx<maxDrives;idx++)for(const team of teams){
      if(idx>=driveCounts[team])continue;
      const env=offense[team],opp=team===game.home?game.away:game.home,diff=side[team].score-side[opp].score;
      const inRange=rng()<env.pRange;
      if(inRange)side[team].rangeEntries++;
      let result=categoricalOutcome(inRange?env.adjusted.range:env.adjusted.all,rng);
      let fourthDownFieldGoal=false;
      if(inRange){
        const template=selectTemplate(env.templates,result,true,rng);
        if(rng()<env.pFourth){
          side[team].fourthDownEvents++;
          const depth=env.depths.length?env.depths[Math.floor(rng()*env.depths.length)]:30;
          const state={yardline100:clamp(depth,1,40),yardsToGo:env.ytgRows.length?env.ytgRows[Math.floor(rng()*env.ytgRows.length)].yardsToGo:6,
            secondsRemaining:Math.max(0,3600-(idx+1)*170),scoreDiff:diff};
          const policy=p4Prob(env.ytgRows,team,state,String(game.id??game.gameId),env.coach),action=['go','fieldGoal','punt'][choose(policy,rng)];
          if(action==='fieldGoal'){result='fieldGoal';fourthDownFieldGoal=true;side[team].fgFromFourthDown++;}
          else if(action==='punt')result='punt';
          else {
            const relevant=env.ytgRows.filter(d=>Math.abs(d.yardsToGo-state.yardsToGo)<=2);
            const conversion=(relevant.filter(d=>d.converted).length+1)/(relevant.length+2);
            if(rng()<conversion)result=rng()<.22?'touchdown':categoricalOutcome(env.rangeWeights,rng);
            else result='turnover';
          }
        }else{
          const rd=env.adjusted.range;result=categoricalOutcome(rd,rng);
        }
      }
      if(result==='fieldGoal'&&!fourthDownFieldGoal&&inRange)side[team].fgFromScoringRangeOutcome++;
      else if(result==='fieldGoal'&&!fourthDownFieldGoal&&!inRange)side[team].fgFromOutsideRangeOutcome++;
      let donor=selectTemplate(env.templates,result,inRange,rng);
      const yards=donor&&finite(donor.yards)?donor.yards:Math.round(5.3*(donor?.plays??5));
      const drops=donor&&finite(donor.dropbacks)?donor.dropbacks:Math.round((donor?.plays??5)*.55);
      side[team].drives++;side[team].yards+=yards;side[team].dropbacks+=drops;
      if(result==='touchdown'){
        side[team].score+=6;
        const madeTeamPat=rng()<env.pat.p,madePlayerPat=rng()<env.playerPat.p;
        if(madePlayerPat)side[team].score+=1;
        if(madeTeamPat)side[team].k.pat_made++;else side[team].k.pat_missed++;
        if(madePlayerPat)side[team].kPlayer.pat_made++;else side[team].kPlayer.pat_missed++;
      }else if(result==='fieldGoal'){
        const approx=clamp((donor?.deepest??30)+17,18,70),pool=env.fgHistory.filter(k=>k.kind==='FG'&&!k.blocked&&finite(k.distance)&&Math.abs(k.distance-approx)<=10);
        const kickDistance=pool.length?pool[Math.floor(rng()*pool.length)].distance:Math.round(approx);
        const fgTeam=makeRate(env.fgHistory,kickDistance,null),fgPlayer=makeRate(env.playerKicks,kickDistance,env.targetKicker);
        const madeTeam=rng()<fgTeam.p,madePlayer=rng()<fgPlayer.p;
        side[team].k[`fg_${madeTeam?'made':'missed'}_${distBin(kickDistance)}`]++;
        side[team].kPlayer[`fg_${madePlayer?'made':'missed'}_${distBin(kickDistance)}`]++;
        if(madePlayer)side[team].score+=3;
      }
    }
    for(const team of teams){
      const opp=team===game.home?game.away:game.home,oppOff=side[opp],proj=defenseMeans[team]||{};
      const env=offense[team];
      const qb=offense[opp].priors;
      const sackRate=clamp(env.defSackRate*(qb.qbSackRate&&env.leagueSackRate?qb.qbSackRate/env.leagueSackRate:1)**.25,.005,.18);
      const intRate=clamp(env.defIntRate*(qb.qbInterceptionRate&&env.leagueIntRate?qb.qbInterceptionRate/env.leagueIntRate:1)**.25,.002,.12);
      const sacks=binomial(oppOff.dropbacks,sackRate,rng);
      const attempts=Math.max(0,oppOff.dropbacks-sacks);
      const ints=binomial(attempts,intRate,rng);
      const ff=poisson(Math.max(0,env.defFumbleRate*oppOff.drives),rng);
      const recoveryProb=env.recoveryRate;
      const recoveries=Math.min(ff,binomial(ff,recoveryProb,rng));
      const stats={...proj,def_sacks:sacks,def_interceptions:ints,def_fumbles_forced:ff,fumble_recovery_opp:recoveries,
        pointsAllowed:oppOff.score,yardsAllowed:clamp(Math.round(oppOff.yards),0,700)};
      for(const field of ['def_tds','special_teams_tds','def_safeties','def_punt_blocks','def_pat_blocks','def_fg_blocks','def_st_ff','st_ff','def_st_fum_rec','st_fum_rec','def_st_td','fum_rec_td','def_2pt','blk_kick'])
        stats[field]=poisson(Math.max(0,proj[field]||0),rng);
      draws[team].DEF.push(scoreKdstLocal(stats,scoring,'DEF'));
      draws[team].KTeam.push(scoreKdstLocal(side[team].k,scoring,'K'));
      draws[team].KIndividual.push(scoreKdstLocal(side[team].kPlayer,scoring,'K'));
      draws[team].teamKickStats.push({...side[team].k});draws[team].individualKickStats.push({...side[team].kPlayer});
      draws[team].rangeEntries.push(side[team].rangeEntries);draws[team].fourthDownEvents.push(side[team].fourthDownEvents);
      draws[team].fgFromFourthDown.push(side[team].fgFromFourthDown);
      draws[team].fgFromScoringRangeOutcome.push(side[team].fgFromScoringRangeOutcome);
      draws[team].fgFromOutsideRangeOutcome.push(side[team].fgFromOutsideRangeOutcome);
      pointsScored[team]=(pointsScored[team]||[]);pointsScored[team].push(side[team].score);
    }
  }
  const summarize=values=>{
    const sorted=values.filter(finite).sort((a,b)=>a-b);if(!sorted.length)return null;
    const q=p=>{const ix=(sorted.length-1)*p,lo=Math.floor(ix),hi=Math.ceil(ix);return sorted[lo]+(sorted[hi]-sorted[lo])*(ix-lo);};
    return {mean:avg(sorted),median:q(.5),p10:q(.1),p90:q(.9),sampleSize:sorted.length,samples:sorted};
  };
  return {gameId:game.id??game.gameId,environment:{source:market?.closeOnly?'closing-line-only':market?'timestamped-market':'prior-team-offense-and-opponent-defense',market:market??null,
    expectedHomePoints:offense[game.home].expectedScore,expectedAwayPoints:offense[game.away].expectedScore,
    driveModel:'paired home/away drive simulation with empirical range entry, fourth-down policy, kick-distance and PAT draws',
    marketEligibility:market?.closeOnly?'retrospective closing line; not timestamped pregame evidence':market?'pregame timestamped sportsbook consensus':'no eligible timestamped game market'},
    teams:Object.fromEntries(teams.map(team=>[team,{team,opponent:team===game.home?game.away:game.home,
      DEF:summarize(draws[team].DEF),KTeam:summarize(draws[team].KTeam),KIndividual:summarize(draws[team].KIndividual),
      scoreEnvironment:summarize(pointsScored[team]),kicker:kickerIds[team]??null,
      kicking:{team:summarizeKickCounts(draws[team].teamKickStats),individual:summarizeKickCounts(draws[team].individualKickStats),
        meanScoringRangeEntries:avg(draws[team].rangeEntries)??null,meanFourthDownEvents:avg(draws[team].fourthDownEvents)??null,
        fgFromFourthDown:avg(draws[team].fgFromFourthDown)??null,
        fgFromScoringRangeOutcome:avg(draws[team].fgFromScoringRangeOutcome)??null,
        fgFromOutsideRangeOutcome:avg(draws[team].fgFromOutsideRangeOutcome)??null},
      driveModel:{meanDrives:offense[team].meanDrives,scoringRangeEntryProbability:offense[team].pRange,
        fourthDownEventProbabilityInRange:offense[team].pFourth,rangeOutcomeProbabilities:offense[team].adjusted.range,
        otherDriveOutcomeProbabilities:offense[team].adjusted.all,expectedOffensePoints:offense[team].expectedScore,
        priorSampleSizes:offense[team].priors,coachTendency:offense[team].coach},
      sourceCounts:offense[team].priors}]))};
}

// Imported dynamically to keep the pure data/market helpers usable in tests without model files.
import {scoreKdst} from '../dist/kdst-scoring.js';
function scoreKdstLocal(stats,scoring,position){return scoreKdst(stats,scoring,position).points;}

export function latestKickerIds(kicks,depth,game,{asOf=Date.now()}={}){
  const kickoff=Date.parse(game.kickoff??'');const ids={};
  const depthTime=Date.parse(depth?.capturedAt??'');
  for(const team of [game.home,game.away]){
    if(Number.isFinite(depthTime)&&depthTime<kickoff&&depth?.starters?.length){
      const listed=depth.starters.find(row=>(teamAliases[row.team]??row.team)===team);
      if(listed?.gsisId){ids[team]=listed.gsisId;continue;}
    }
    const prior=kicks.filter(k=>k.team===team&&k.playerId&&
      (k.season<game.season||k.season===game.season&&k.week<game.week))
      .sort((a,b)=>b.season-a.season||b.week-a.week||String(b.gameId).localeCompare(String(a.gameId)));
    if(prior.length)ids[team]=prior[0].playerId;
  }
  return ids;
}

export {actualKickerStats};
