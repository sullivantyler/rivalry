import {readFile,writeFile,mkdir} from 'node:fs/promises';
const source=JSON.parse(await readFile('data/kdst-research/pbp-team-games.json','utf8'));
const kicks=source.kickingAttempts.filter(k=>k.kind==='FG'&&k.playerId&&Number.isFinite(k.distance)&&['made','missed'].includes(k.result)).map(k=>({...k,made:k.result==='made',bucket:k.distance<20?'0-19':k.distance<30?'20-29':k.distance<40?'30-39':k.distance<50?'40-49':k.distance<60?'50-59':'60+'}));
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
function fitBucket(rows){
 const makes=rows.filter(x=>x.made).length,mu=(makes+.5)/(rows.length+1),groups=new Map();
 for(const x of rows){const a=groups.get(x.playerId)||{n:0,m:0};a.n++;a.m+=Number(x.made);groups.set(x.playerId,a);}
 const eligible=[...groups.values()].filter(x=>x.n>=2);if(eligible.length<8)return {mu,tau:null,players:eligible.length};
 const rates=eligible.map(x=>x.m/x.n),observed=mean(rates.map(p=>(p-mu)**2)),sampling=mean(eligible.map(x=>(mu*(1-mu))/x.n)),rho=Math.max(0,(observed-sampling)/(mu*(1-mu)));
 return {mu,tau:rho>0?Math.max(.5,Math.min(10000,1/rho-1)):10000,players:eligible.length};
}
const score=e=>({n:e.length,brier:mean(e.map(x=>(x.p-Number(x.y))**2)),logLoss:mean(e.map(x=>{const p=Math.min(.999999,Math.max(.000001,x.p));return -Number(x.y)*Math.log(p)-(1-Number(x.y))*Math.log(1-p);})),calibration:mean(e.map(x=>x.p-Number(x.y)))});
const cohorts=[];
for(const season of [2023,2024,2025,2026]){
 const evaluation=kicks.filter(k=>k.season===season),errs={distanceOnly:[],empiricalBayes:[]};
 for(const week of [...new Set(evaluation.map(k=>k.week))].sort((a,b)=>a-b)){
  const train=kicks.filter(k=>k.season<season||k.season===season&&k.week<week),test=evaluation.filter(k=>k.week===week);
  const buckets=new Map();for(const k of train){const a=buckets.get(k.bucket)||[];a.push(k);buckets.set(k.bucket,a);}
  const params=new Map([...buckets].map(([b,rows])=>[b,fitBucket(rows)]));
  const allBase=mean(train.map(k=>Number(k.made)));
  for(const k of test){const data=buckets.get(k.bucket)||[],p=params.get(k.bucket),other=data.filter(x=>x.playerId!==k.playerId),mu=other.length?(other.filter(x=>x.made).length+.5)/(other.length+1):(p?.mu??allBase??.75),own=data.filter(x=>x.playerId===k.playerId),ownMade=own.filter(x=>x.made).length;
   errs.distanceOnly.push({p:mu,y:k.made,bucket:k.bucket});
   const eb=p?.tau&&own.length?(ownMade+p.tau*mu)/(own.length+p.tau):mu;
   errs.empiricalBayes.push({p:eb,y:k.made,bucket:k.bucket});
  }
 }
 cohorts.push({season,fold:'pregame rolling origin by NFL week; only earlier seasons and weeks enter rates',byDistance:Object.fromEntries(['0-19','20-29','30-39','40-49','50-59','60+'].map(bucket=>[bucket,{distanceOnly:score(errs.distanceOnly.filter(x=>x.bucket===bucket)),empiricalBayes:score(errs.empiricalBayes.filter(x=>x.bucket===bucket))}])),overall:{distanceOnly:score(errs.distanceOnly),empiricalBayes:score(errs.empiricalBayes)}});
}
const report={version:'kicker-distance-eb-v1',method:'Distance-specific empirical Bayes beta-binomial. The distance baseline is the prior-year/earlier-week make rate excluding the target kicker. Prior concentration is estimated from cross-kicker dispersion within each distance band using a method-of-moments estimate; bands with fewer than eight repeat kickers use the distance baseline only. Blocked attempts are excluded from kicker accuracy.',source:'nflverse PBP attributed FG attempts using GSIS kicker IDs; PAT outcomes retained in source artifact but not modeled here.',coverage:{seasons:[...new Set(kicks.map(k=>k.season))],eligibleAttempts:kicks.length,uniqueVerifiedKickers:new Set(kicks.map(k=>k.playerId)).size,blockedExcluded:source.kickingAttempts.filter(k=>k.kind==='FG'&&k.blocked).length,playerAttributedPATAttempts:source.coverage.playerAttributedPatAttempts},limitations:['This evaluates make probability conditional on an attempt; it does not predict whether/when an individual kicker is the starter or project team FG/PAT opportunities.','Historical in-game weather is not a pregame forecast and is not used.','2025–2026 have been previously examined in V1 development; results are diagnostic, not untouched holdout evidence.','Distance bands and empirical-Bayes estimates are not yet connected to production projections.'],cohorts};
await mkdir('reports',{recursive:true});await writeFile('reports/kdst-kicker-walkforward.json',JSON.stringify(report,null,2));
console.log(JSON.stringify({coverage:report.coverage,cohorts:cohorts.map(x=>({season:x.season,overall:x.overall}))}));
