import {readFile,writeFile,mkdir} from 'node:fs/promises';

const rows=JSON.parse(await readFile('data/kdst-research/pbp-team-games.json','utf8')).games;
const avg=xs=>xs.length?xs.reduce((s,x)=>s+x,0)/xs.length:null;
const prior=(a,b)=>b.season<a.season||(b.season===a.season&&b.week<a.week);
const components={
 scoringRangeEntry:r=>r.scoringRangeOutcomes?.entry40,
 scoringRangeStall:r=>r.scoringRangeOutcomes?.stalled,
 touchdownDrive:r=>r.scoringRangeOutcomes?.touchdown,
 fieldGoalAttempt:r=>r.fgAttempts,
 conditionalAttemptDistance:r=>r.fgDistance?.length?avg(r.fgDistance):null,
};
function features(r,history){
 const own=history.filter(x=>x.team===r.team),opp=history.filter(x=>x.team===r.opponent);
 if(!own.length||!opp.length)return null;
 const rate=(team,selector,denom)=>avg(team.map(x=>{const y=selector(x),d=denom(x);return Number.isFinite(y)&&Number.isFinite(d)&&d>0?y/d:null;}).filter(Number.isFinite));
 const div=r=>r.driveCount;
 const league=avg(history.map(x=>components.scoringRangeEntry(x)/div(x)).filter(Number.isFinite));
 const ownRange=rate(own,components.scoringRangeEntry,div),oppRange=rate(opp,components.scoringRangeEntry,div);
 const ownStall=rate(own,components.scoringRangeStall,components.scoringRangeEntry),oppStall=rate(opp,components.scoringRangeStall,components.scoringRangeEntry);
 const ownTd=rate(own,components.touchdownDrive,div),oppTd=rate(opp,components.touchdownDrive,div);
 const ownFg=rate(own,components.fieldGoalAttempt,div),oppFg=rate(opp,components.fieldGoalAttempt,div);
 const distance=team=>avg(team.flatMap(x=>x.fgDistance||[]).filter(Number.isFinite));
 const ownDistance=distance(own),oppDistance=distance(opp),leagueDistance=avg(history.flatMap(x=>x.fgDistance||[]).filter(Number.isFinite));
 const drives=avg(own.map(div));
 if(!Number.isFinite(drives)||!Number.isFinite(ownRange??league)||!Number.isFinite(oppRange??league))return null;
 return [1,drives,r.home?1:0,Math.min(18,r.week)/18,
  drives*(ownRange??league),drives*(oppRange??league),
  drives*(ownStall??.5),drives*(oppStall??.5),
  drives*(ownTd??0),drives*(oppTd??0),
  drives*(ownFg??0),drives*(oppFg??0),
  ownDistance??leagueDistance??35,oppDistance??leagueDistance??35];
}
const featureGroups=new Map();
for(const row of rows){const key=`${row.season}:${row.week}`,group=featureGroups.get(key)||[];group.push(row);featureGroups.set(key,group);}
const featureByRow=new Map();let featureHistory=[];
for(const key of [...featureGroups.keys()].sort((a,b)=>{const x=a.split(':').map(Number),y=b.split(':').map(Number);return x[0]-y[0]||x[1]-y[1];})){
 const group=featureGroups.get(key);for(const row of group)featureByRow.set(row,features(row,featureHistory));featureHistory.push(...group);
}
function solve(A,b){
 const m=A.map((row,i)=>[...row,b[i]]),n=b.length;
 for(let c=0;c<n;c++){let p=c;for(let r=c+1;r<n;r++)if(Math.abs(m[r][c])>Math.abs(m[p][c]))p=r;[m[c],m[p]]=[m[p],m[c]];const d=m[c][c];if(Math.abs(d)<1e-12)continue;for(let j=c;j<=n;j++)m[c][j]/=d;for(let r=0;r<n;r++)if(r!==c){const k=m[r][c];for(let j=c;j<=n;j++)m[r][j]-=k*m[c][j];}}
 return m.map(row=>row[n]);
}
function fitRidge(samples){
 if(samples.length<100)return null;const n=samples[0].x.length,mu=Array(n).fill(0),sd=Array(n).fill(1);
 for(let j=1;j<n;j++){mu[j]=avg(samples.map(s=>s.x[j]));sd[j]=Math.sqrt(avg(samples.map(s=>(s.x[j]-mu[j])**2)))||1;}
 const X=samples.map(s=>s.x.map((v,j)=>j?(v-mu[j])/sd[j]:1)),A=Array.from({length:n},()=>Array(n).fill(0)),b=Array(n).fill(0);
 for(let i=0;i<X.length;i++)for(let j=0;j<n;j++){b[j]+=X[i][j]*samples[i].y;for(let k=0;k<n;k++)A[j][k]+=X[i][j]*X[i][k];}
 for(let j=1;j<n;j++)A[j][j]+=1;
 return {mu,sd,beta:solve(A,b),n:samples.length};
}
function fitPoisson(samples){
 if(samples.length<100)return null;const n=samples[0].x.length,mu=Array(n).fill(0),sd=Array(n).fill(1);
 for(let j=1;j<n;j++){mu[j]=avg(samples.map(s=>s.x[j]));sd[j]=Math.sqrt(avg(samples.map(s=>(s.x[j]-mu[j])**2)))||1;}
 const X=samples.map(s=>s.x.map((v,j)=>j?(v-mu[j])/sd[j]:1)),beta=Array(n).fill(0);beta[0]=Math.log(Math.max(.01,avg(samples.map(s=>s.y))));
 for(let iter=0;iter<25;iter++){
  const A=Array.from({length:n},()=>Array(n).fill(0)),g=Array(n).fill(0);
  for(let i=0;i<X.length;i++){const eta=Math.max(-8,Math.min(5,X[i].reduce((v,x,j)=>v+x*beta[j],0))),pred=Math.exp(eta);
   for(let j=0;j<n;j++){g[j]+=X[i][j]*(samples[i].y-pred);for(let k=0;k<n;k++)A[j][k]+=pred*X[i][j]*X[i][k];}}
  for(let j=1;j<n;j++){A[j][j]+=.5;g[j]-=.5*beta[j];}
  const step=solve(A,g);for(let j=0;j<n;j++)beta[j]+=Math.max(-1,Math.min(1,step[j]));
 }
 return {mu,sd,beta,n:samples.length};
}
const predict=(model,x,type)=>{
 if(!model||!x)return null;const z=x.reduce((sum,v,j)=>sum+(j?(v-model.mu[j])/model.sd[j]:1)*model.beta[j],0);
 return Math.max(0,type==='poisson'?Math.exp(Math.max(-8,Math.min(5,z))):z);
};
const metrics=errors=>({n:errors.length,mae:avg(errors.map(e=>Math.abs(e))),rmse:Math.sqrt(avg(errors.map(e=>e*e))),bias:avg(errors)});
const results={};
for(const [target,getY] of Object.entries(components)){
 const folds=[];
 for(const season of [2023,2024,2025,2026]){
  const errs={ridge:[],poisson:[],expandingMean:[]};
  const weeks=[...new Set(rows.filter(r=>r.season===season).map(r=>r.week))].sort((a,b)=>a-b);
  for(const week of weeks){
   const trainRows=rows.filter(r=>prior({season,week},r)),testRows=rows.filter(r=>r.season===season&&r.week===week);
   const train=trainRows.map(r=>({x:featureByRow.get(r),y:getY(r)})).filter(s=>s.x&&Number.isFinite(s.y));
   if(train.length<100)continue;
   const ridge=fitRidge(train),poisson=target==='conditionalAttemptDistance'?null:fitPoisson(train),priorMean=avg(train.map(s=>s.y));
   for(const r of testRows){const y=getY(r);if(!Number.isFinite(y))continue;const x=featureByRow.get(r);if(!x)continue;
    const pr=predict(ridge,x,'ridge'),pp=predict(poisson,x,'poisson');
    if(Number.isFinite(pr))errs.ridge.push(pr-y);if(Number.isFinite(pp))errs.poisson.push(pp-y);if(Number.isFinite(priorMean))errs.expandingMean.push(priorMean-y);
   }
  }
  folds.push({season,metrics:Object.fromEntries(Object.entries(errs).map(([method,e])=>[method,metrics(e)]))});
 }
 results[target]={description:target==='conditionalAttemptDistance'?'Mean actual field-goal distance conditional on one or more attempts; no-attempt games excluded.':'Team-game count target; every component is modeled separately.',folds};
}
const output={version:'kdst-opportunity-components-v1',source:'nflverse PBP drive and kicking attempt records',
 evaluation:'Chronological rolling-origin NFL-week tests for seasons 2023–2026. Every feature uses prior weeks only; 2025–2026 are diagnostic and previously reviewed, not untouched holdouts.',
 features:['prior offense drives','scoring-range entries and stall rate','touchdown-drive rate','field-goal-attempt rate','opponent offense drive and scoring rates','historical team kick distance'],
 targets:Object.keys(components),methods:['nonnegative standardized ridge regression','Poisson regression for count targets','expanding mean on the same eligible cases'],limitations:['The targets are independent team-game components, not a joint drive simulator; their predictions do not automatically form a coherent fantasy-point projection.','Stall classification is based on PBP drive end text and a drive entering the opponent 40; only identified touchdown or field-goal outcomes are treated as scoring decisions.','Kick distance is conditional on an attempt and does not predict active kicker identity.','No point-in-time market or pregame weather feature was available for these historical tests.','No candidate is promoted.'],results};
await mkdir('reports',{recursive:true});await writeFile('reports/kdst-opportunity-components-walkforward.json',JSON.stringify(output,null,2));
console.log(JSON.stringify(Object.fromEntries(Object.entries(results).map(([target,r])=>[target,r.folds.map(f=>({season:f.season,metrics:f.metrics}))]))));
