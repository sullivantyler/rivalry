import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {fitKdst,projectKdst} from '../dist/kdst-model.js';

const pbp=JSON.parse(await readFile('data/kdst-research/pbp-team-games.json','utf8'));
const sleeper=JSON.parse(await readFile('data/kdst-games.json','utf8')).games;
const rows=pbp.games;
const prior=(r,p)=>p.season<r.season||(p.season===r.season&&p.week<r.week);
const avg=xs=>xs.length?xs.reduce((s,x)=>s+x,0)/xs.length:null;
const features=(r,variant='base')=>{
 const hist=rows.filter(p=>prior(r,p)),own=hist.filter(p=>p.team===r.team),opp=hist.filter(p=>p.team===r.opponent);
 const league=hist.filter(p=>p.defDropbacks>0), leagueRate=avg(league.map(p=>p.defSacks/p.defDropbacks));
 const ownRate=avg(own.filter(p=>p.defDropbacks>0).map(p=>p.defSacks/p.defDropbacks));
 const oppRate=avg(opp.filter(p=>p.dropbacks>0).map(p=>p.sacks/p.dropbacks));
 const expectedDb=avg(opp.map(p=>p.dropbacks));
 if(!Number.isFinite(expectedDb))return null;
 const base=[1,expectedDb,expectedDb*(ownRate??leagueRate??0),expectedDb*(oppRate??leagueRate??0)];
 if(variant==='base')return base;
 const leagueInt=avg(league.filter(p=>p.defDropbacks>0).map(p=>(p.defInterceptions??0)/p.defDropbacks))??0;
 const defenseInt=avg(own.filter(p=>p.defDropbacks>0).map(p=>(p.defInterceptions??0)/p.defDropbacks))??leagueInt;
 const offenseInt=avg(opp.filter(p=>p.passAttempts>0).map(p=>p.interceptions/p.passAttempts))??leagueInt;
 const leagueEpa=avg(league.map(p=>p.passEpaPerDropback).filter(Number.isFinite))??0;
 const offenseEpa=avg(opp.map(p=>p.passEpaPerDropback).filter(Number.isFinite))??leagueEpa;
 const qbRows=opp.flatMap(p=>p.qbs||[]),qbDb=qbRows.reduce((s,q)=>s+(q.dropbacks||0),0),qbAtt=qbRows.reduce((s,q)=>s+(q.attempts||0),0);
 const qbSack=qbDb?qbRows.reduce((s,q)=>s+(q.sacks||0),0)/qbDb:(oppRate??leagueRate??0);
 const qbInt=qbAtt?qbRows.reduce((s,q)=>s+(q.interceptions||0),0)/qbAtt:offenseInt;
 return [...base,expectedDb*defenseInt,expectedDb*offenseInt,expectedDb*qbSack,expectedDb*qbInt,
   expectedDb*offenseEpa,expectedDb*(offenseEpa-leagueEpa)];
};
function solve(matrix,vector){
 const a=matrix.map((row,i)=>[...row,vector[i]]),n=vector.length;
 for(let c=0;c<n;c++){let pivot=c;for(let r=c+1;r<n;r++)if(Math.abs(a[r][c])>Math.abs(a[pivot][c]))pivot=r;[a[c],a[pivot]]=[a[pivot],a[c]];const d=a[c][c];if(Math.abs(d)<1e-10)continue;for(let j=c;j<=n;j++)a[c][j]/=d;for(let r=0;r<n;r++)if(r!==c){const k=a[r][c];for(let j=c;j<=n;j++)a[r][j]-=k*a[c][j];}}
 return a.map(row=>row[n]);
}
function fit(train,target,variant='base'){
 const pairs=train.map(r=>({x:features(r,variant),y:r[target==='def_sacks'?'defSacks':'defInterceptions']})).filter(p=>p.x&&Number.isFinite(p.y));
 if(pairs.length<40)return null;
 const n=pairs[0].x.length,means=Array.from({length:n},(_,j)=>j?avg(pairs.map(p=>p.x[j])):0),scales=Array.from({length:n},(_,j)=>j?Math.sqrt(avg(pairs.map(p=>(p.x[j]-means[j])**2)))||1:1);
 const xs=pairs.map(p=>p.x.map((v,j)=>j?(v-means[j])/scales[j]:1)),xtx=Array.from({length:n},()=>Array(n).fill(0)),xty=Array(n).fill(0);
 for(let i=0;i<pairs.length;i++)for(let j=0;j<n;j++){xty[j]+=xs[i][j]*pairs[i].y;for(let k=0;k<n;k++)xtx[j][k]+=xs[i][j]*xs[i][k];}
 // Ridge penalty is fixed and declared; it stabilizes correlated predictors and is not tuned on evaluation seasons.
 for(let j=1;j<n;j++)xtx[j][j]+=1;
 return {beta:solve(xtx,xty),means,scales,n:pairs.length};
}
const predict=(model,x)=>model?Math.max(0,x.reduce((s,v,j)=>s+((j?(v-model.means[j])/model.scales[j]:1)*model.beta[j]),0)):null;
const metric=e=>({n:e.length,mae:e.length?e.reduce((s,x)=>s+Math.abs(x),0)/e.length:null,rmse:e.length?Math.sqrt(e.reduce((s,x)=>s+x*x,0)/e.length):null,bias:e.length?e.reduce((s,x)=>s+x,0)/e.length:null});
const cohorts=[];
for(const season of [2023,2024,2025,2026]){
 const trainRows=rows.filter(r=>r.season<season), seasonRows=rows.filter(r=>r.season===season), trainSleeper=sleeper.filter(g=>g.season<season);
 const v1=fitKdst(trainSleeper,season-1), byMetric={};
 for(const target of ['def_sacks','def_interceptions']){
  const model=fit(trainRows,target,'base'),adjusted=fit(trainRows,target,'opponentAdjusted'), errors={learnedPbp:[],opponentAdjusted:[],v1:[],expandingMean:[]};
  for(const r of seasonRows){const field=target==='def_sacks'?'defSacks':'defInterceptions',actual=r[field],x=features(r);if(!Number.isFinite(actual)||!x)continue;
   const p=predict(model,x),xp=features(r,'opponentAdjusted'),pa=predict(adjusted,xp),v=projectKdst({id:r.gameId,season:r.season,week:r.week,away:r.home?r.opponent:r.team,home:r.home?r.team:r.opponent},r.team,trainSleeper,v1).stats[target];
   const base=avg(trainRows.map(z=>z[field]).filter(Number.isFinite));if(Number.isFinite(p))errors.learnedPbp.push(p-actual);if(Number.isFinite(pa))errors.opponentAdjusted.push(pa-actual);if(Number.isFinite(v))errors.v1.push(v-actual);if(Number.isFinite(base))errors.expandingMean.push(base-actual);
  }
  byMetric[target]={trainingN:model?.n??0,learnedPbp:metric(errors.learnedPbp),opponentAdjusted:metric(errors.opponentAdjusted),v1FantasyStatComponent:metric(errors.v1),expandingMean:metric(errors.expandingMean)};
 }
 cohorts.push({season,method:'chronological season folds; learned ridge coefficients fit only to earlier team-games; within-season features exclude the target week',byMetric});
}
const output={version:'pbp-learned-ridge-v1',source:'nflverse PBP aggregates + PBP sack/interception outcomes; Sleeper labels only used for V1 comparator',generatedAt:new Date().toISOString(),dataset:{seasons:pbp.seasons.map(x=>x.season),teamGames:rows.length,coverage:pbp.coverage},methodology:{features:['intercept','opponent prior mean dropbacks','expected dropbacks × team prior defensive sack/interception rate','expected dropbacks × opponent prior offense sack/interception rate','opponent offensive pass EPA and interception tendency','QB-level sack/interception rates aggregated for prior opponent team quarterbacks'],fit:'standardized ridge regression (lambda 1), refit independently inside each chronological fold; intercept unpenalized; nonnegative output floor',baselines:['existing V1 model on same test rows','expanding historical mean on same test rows']},limitations:['2025–2026 were previously examined during V1 development; metrics are diagnostic, not untouched holdout evidence.','Market lines have no verified historical capture cutoff and were excluded.','PBP weather descriptions are not archived pregame forecasts and were excluded.','Injury, active-status and depth-chart data are not point-in-time complete, so excluded.','PBP pressure input is sack rate only; defensive QB-hit events and game-day starting QB identity are not fully captured.','This is a D/ST stat-component research challenger, not a complete fantasy projection or promoted replacement. Individual kicker model and joint drive simulation remain future work.'],cohorts};
await mkdir('reports',{recursive:true});await writeFile('reports/kdst-pbp-walkforward.json',JSON.stringify(output,null,2));
console.log(JSON.stringify({teamGames:rows.length,cohorts:cohorts.map(x=>({season:x.season,...x.byMetric}))}));
