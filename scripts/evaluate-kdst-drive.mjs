import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {fitKdst,projectKdst} from '../dist/kdst-model.js';
const pbp=JSON.parse(await readFile('data/kdst-research/pbp-team-games.json','utf8')).games;
const sleeper=JSON.parse(await readFile('data/kdst-games.json','utf8')).games;
const avg=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
const prior=(r,p)=>p.season<r.season||(p.season===r.season&&p.week<r.week);
const path=(o,p)=>p.split('.').reduce((v,k)=>v?.[k],o);
function features(r){
 const h=pbp.filter(p=>prior(r,p)),own=h.filter(p=>p.team===r.team),opp=h.filter(p=>p.team===r.opponent);
 if(!own.length||!opp.length)return null;
 const rate=(a,n,d)=>avg(a.map(x=>{const den=path(x,d),num=path(x,n);return Number.isFinite(num)&&Number.isFinite(den)&&den>0?num/den:null;}).filter(Number.isFinite));
 return [1,avg(own.map(x=>x.driveCount)),rate(own,'fieldPositionReach.opponent40','driveCount')??0,rate(own,'fgAttempts','driveCount')??0,rate(own,'driveOutcomes.touchdown','driveCount')??0,rate(opp,'fieldPositionReach.opponent40','driveCount')??0,rate(opp,'fgAttempts','driveCount')??0,rate(opp,'driveOutcomes.touchdown','driveCount')??0];
}
function solve(M,v){const a=M.map((r,i)=>[...r,v[i]]),n=v.length;for(let c=0;c<n;c++){let p=c;for(let r=c+1;r<n;r++)if(Math.abs(a[r][c])>Math.abs(a[p][c]))p=r;[a[c],a[p]]=[a[p],a[c]];const d=a[c][c];if(Math.abs(d)<1e-10)continue;for(let j=c;j<=n;j++)a[c][j]/=d;for(let r=0;r<n;r++)if(r!==c){const k=a[r][c];for(let j=c;j<=n;j++)a[r][j]-=k*a[c][j];}}return a.map(r=>r[n]);}
function fit(rows){const q=rows.map(r=>({x:features(r),y:r.fgAttempts})).filter(p=>p.x&&Number.isFinite(p.y));if(q.length<100)return null;const n=q[0].x.length,mu=Array.from({length:n},(_,j)=>j?avg(q.map(p=>p.x[j])):0),sd=Array.from({length:n},(_,j)=>j?Math.sqrt(avg(q.map(p=>(p.x[j]-mu[j])**2)))||1:1),X=q.map(p=>p.x.map((v,j)=>j?(v-mu[j])/sd[j]:1)),M=Array.from({length:n},()=>Array(n).fill(0)),b=Array(n).fill(0);for(let i=0;i<q.length;i++)for(let j=0;j<n;j++){b[j]+=X[i][j]*q[i].y;for(let k=0;k<n;k++)M[j][k]+=X[i][j]*X[i][k];}for(let j=1;j<n;j++)M[j][j]+=1;return {beta:solve(M,b),mu,sd,n:q.length};}
const predict=(m,x)=>m?Math.max(0,x.reduce((s,v,j)=>s+(j?(v-m.mu[j])/m.sd[j]:1)*m.beta[j],0)):null;
const metric=e=>({n:e.length,mae:avg(e.map(x=>Math.abs(x))),rmse:e.length?Math.sqrt(avg(e.map(x=>x*x))):null,bias:avg(e)});
const cohorts=[];
for(const season of [2023,2024,2025,2026]){
 const test=pbp.filter(r=>r.season===season),trainSleeper=sleeper.filter(g=>g.season<season),v1model=fitKdst(trainSleeper,season-1),errs={pbpDrive:[],v1:[],expandingMean:[]};
 for(const week of [...new Set(test.map(x=>x.week))].sort((a,b)=>a-b)){
  const past=pbp.filter(r=>r.season<season||r.season===season&&r.week<week),model=fit(past);
  for(const r of test.filter(x=>x.week===week)){
   if(!Number.isFinite(r.fgAttempts))continue;const x=features(r),p=predict(model,x),base=avg(past.map(z=>z.fgAttempts).filter(Number.isFinite));
   const game={id:r.gameId,season:r.season,week:r.week,away:r.home?r.opponent:r.team,home:r.home?r.team:r.opponent};
   const stats=projectKdst(game,r.team,trainSleeper,v1model).stats;
   const v1=['0_19','20_29','30_39','40_49','50_59','60_'].reduce((s,b)=>s+(stats[`fg_made_${b}`]||0)+(stats[`fg_missed_${b}`]||0),0);
   if(Number.isFinite(p))errs.pbpDrive.push(p-r.fgAttempts);if(Number.isFinite(v1))errs.v1.push(v1-r.fgAttempts);if(Number.isFinite(base))errs.expandingMean.push(base-r.fgAttempts);
  }
 }
 cohorts.push({season,method:'rolling origin by week; fit only earlier games; features summarize each offense and opposing defense drives/field-position reaches/FG and TD rates',pbpDrive:metric(errs.pbpDrive),v1TeamOpportunity:metric(errs.v1),expandingMean:metric(errs.expandingMean)});
}
const report={version:'pbp-drive-fg-opportunity-v1',source:'nflverse PBP drive features and attempt outcomes; current V1 comparator uses existing Sleeper/nflverse model artifact',dataset:{teamGames:pbp.length,driveCount:pbp.reduce((n,r)=>n+r.driveCount,0),kickingAttempts:pbp.reduce((n,r)=>n+r.fgAttempts,0)},methodology:{candidate:'standardized ridge regression (lambda 1; intercept unpenalized)',features:['team prior-game drives','team drive reach rate at opponent 40','team FG attempts per drive','team touchdown drives per drive','opponent offense drive reach rate at opponent 40','opponent FG attempts per drive','opponent touchdown drives per drive'],output:'expected team FG attempts; no individual kicker mapping'},limitations:['2025–2026 were examined during V1 development and are diagnostic, not untouched holdouts.','This estimates team-level attempt opportunity only; it does not produce individual kicker projections or incorporate point-in-time weather, coaching, active status or market quotes.','Retain V1 unless validated unseen evidence supports promotion.'],cohorts};
await mkdir('reports',{recursive:true});await writeFile('reports/kdst-drive-walkforward.json',JSON.stringify(report,null,2));console.log(JSON.stringify({dataset:report.dataset,cohorts}));
