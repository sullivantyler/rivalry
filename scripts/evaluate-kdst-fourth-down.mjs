import {readFile,writeFile,mkdir} from 'node:fs/promises';

const pbp=JSON.parse(await readFile('data/kdst-research/pbp-team-games.json','utf8'));
const decisions=pbp.fourthDownDecisions,classes=['go','fieldGoal','punt'],classIndex=new Map(classes.map((x,i)=>[x,i]));
const mean=values=>values.length?values.reduce((a,b)=>a+b,0)/values.length:null;
const distanceBucket=distance=>distance<30?'under30':distance<40?'30to39':distance<50?'40to49':distance<60?'50to59':'60plus';
const groupKey=(season,week)=>`${season}:${week}`;
const orderedGroups=[...new Set([...decisions.map(r=>groupKey(r.season,r.week)),...pbp.kickingAttempts.map(r=>groupKey(r.season,r.week))])]
  .map(key=>key.split(':').map(Number)).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
const decisionsByGroup=new Map(),kicksByGroup=new Map();
for(const row of decisions){const key=groupKey(row.season,row.week),group=decisionsByGroup.get(key)||[];group.push(row);decisionsByGroup.set(key,group);}
for(const row of pbp.kickingAttempts){if(row.kind!=='FG'||row.blocked||!row.playerId||!Number.isFinite(row.distance)||!['made','missed'].includes(row.result))continue;const key=groupKey(row.season,row.week),group=kicksByGroup.get(key)||[];group.push(row);kicksByGroup.set(key,group);}
const globalCounts=Array(classes.length).fill(0),teamCounts=new Map(),coachCounts=new Map(),teamKickCounts=new Map(),globalKickCounts=new Map();
const rates=(counts,prior,totalClasses=classes.length)=>counts.map(n=>(n+prior)/(totalClasses*prior+counts.reduce((s,x)=>s+x,0)));
const getActionCounts=(map,key)=>map.get(key)||Array(classes.length).fill(0);
const appendFeatures=(row,{teamRates,coachRates,makeRate})=>{
  const trailing=row.scoreDiff<0?1:0,late=row.quarter===4&&row.secondsRemaining<=300?1:0;
  const core=[1,row.yardline100/100,Math.min(20,row.yardsToGo)/10,row.secondsRemaining/3600,
    Math.max(-28,Math.min(28,row.scoreDiff))/28,row.quarter===4?1:0,trailing,late,
    trailing*late,Math.min(60,row.estimatedKickDistance)/60];
  return {core,policy:[...core,...teamRates,...coachRates],range:[...core,...teamRates,...coachRates,makeRate]};
};
const featureRows=new Map();
for(const [season,week] of orderedGroups){
  const key=groupKey(season,week),rows=decisionsByGroup.get(key)||[],kicks=kicksByGroup.get(key)||[];
  for(const row of rows){
    const band=distanceBucket(row.estimatedKickDistance),teamAction=rates(getActionCounts(teamCounts,row.team),1),coachAction=row.coach?rates(getActionCounts(coachCounts,row.coach),1):teamAction;
    const g=globalKickCounts.get(band)||{n:0,m:0},team=teamKickCounts.get(`${row.team}|${band}`)||{n:0,m:0};
    const globalRate=(g.m+1)/(g.n+2),makeRate=(team.m+20*globalRate)/(team.n+20);
    featureRows.set(row,appendFeatures(row,{teamRates:teamAction,coachRates:coachAction,makeRate}));
  }
  // All updates occur after the entire NFL week: no same-week decision or kick can leak.
  for(const row of rows){const action=classIndex.get(row.action);if(action==null)continue;globalCounts[action]++;for(const mapKey of [row.team]){const c=getActionCounts(teamCounts,mapKey);c[action]++;teamCounts.set(mapKey,c);}if(row.coach){const c=getActionCounts(coachCounts,row.coach);c[action]++;coachCounts.set(row.coach,c);}}
  for(const kick of kicks){const band=distanceBucket(kick.distance),global=globalKickCounts.get(band)||{n:0,m:0},team=teamKickCounts.get(`${kick.team}|${band}`)||{n:0,m:0};global.n++;global.m+=Number(kick.result==='made');team.n++;team.m+=Number(kick.result==='made');globalKickCounts.set(band,global);teamKickCounts.set(`${kick.team}|${band}`,team);}
}

function fit(rows,key){
  const samples=rows.map(row=>({x:featureRows.get(row)?.[key],y:classIndex.get(row.action)})).filter(s=>s.x&&s.y!=null);
  if(samples.length<500)return null;
  const n=samples[0].x.length,k=classes.length,mu=Array(n).fill(0),sd=Array(n).fill(1);
  for(let j=1;j<n;j++){mu[j]=mean(samples.map(s=>s.x[j]));sd[j]=Math.sqrt(mean(samples.map(s=>(s.x[j]-mu[j])**2)))||1;}
  const X=samples.map(s=>s.x.map((v,j)=>j?(v-mu[j])/sd[j]:1)),beta=Array.from({length:k},()=>Array(n).fill(0));
  const epochs=180,step=.18,lambda=.04;
  for(let epoch=0;epoch<epochs;epoch++){
    const grad=Array.from({length:k},()=>Array(n).fill(0));
    for(let i=0;i<X.length;i++){
      const logits=beta.map(b=>b.reduce((sum,w,j)=>sum+w*X[i][j],0)),max=Math.max(...logits),exp=logits.map(v=>Math.exp(v-max)),den=exp.reduce((a,b)=>a+b,0);
      for(let c=0;c<k;c++){const error=exp[c]/den-(samples[i].y===c?1:0);for(let j=0;j<n;j++)grad[c][j]+=error*X[i][j];}
    }
    const scale=step/X.length;
    for(let c=0;c<k;c++)for(let j=0;j<n;j++)beta[c][j]-=scale*(grad[c][j]+(j?lambda*beta[c][j]:0));
  }
  return {n,mu,sd,beta};
}
function predict(model,x){
  if(!model||!x)return null;
  const z=x.map((v,j)=>j?(v-model.mu[j])/model.sd[j]:1),logits=model.beta.map(b=>b.reduce((s,w,j)=>s+w*z[j],0)),max=Math.max(...logits),ex=logits.map(v=>Math.exp(v-max)),sum=ex.reduce((a,b)=>a+b,0);
  return ex.map(v=>v/sum);
}
function score(rows,preds){
  let logLoss=0,brier=0,correct=0,actualCounts=Array(classes.length).fill(0),predictedCounts=Array(classes.length).fill(0);
  for(let i=0;i<rows.length;i++){const y=classIndex.get(rows[i].action),p=preds[i];if(!p)continue;logLoss-=Math.log(Math.max(1e-12,p[y]));for(let c=0;c<classes.length;c++)brier+=(p[c]-(y===c?1:0))**2/classes.length;if(p.indexOf(Math.max(...p))===y)correct++;actualCounts[y]++;for(let c=0;c<classes.length;c++)predictedCounts[c]+=p[c];}
  const n=actualCounts.reduce((a,b)=>a+b,0);
  return {n,logLoss:logLoss/n,brier:brier/n,accuracy:correct/n,actualMix:actualCounts.map(x=>x/n),predictedMix:predictedCounts.map(x=>x/n)};
}
const folds=[];
for(const season of [2023,2024,2025,2026]){
  const train=decisions.filter(r=>r.season<season),test=decisions.filter(r=>r.season===season);
  const baselineCounts=Array(classes.length).fill(1);for(const row of train)baselineCounts[classIndex.get(row.action)]++;
  const baseline=baselineCounts.map(x=>x/baselineCounts.reduce((a,b)=>a+b,0));
  const metrics={};
  for(const key of ['core','policy','range']){
    const model=fit(train,key),preds=test.map(row=>predict(model,featureRows.get(row)?.[key]));
    metrics[key]=score(test,preds);
  }
  const baselinePreds=test.map(()=>baseline);
  metrics.priorActionRate=score(test,baselinePreds);
  folds.push({season,trainingDecisions:train.length,trainingMaxSeason:season-1,metrics});
}
const report={version:'fourth-down-policy-challenger-v1',source:'nflverse PBP fourthDownDecisions + prior field-goal results',
  target:'Observed historical choice among go, field goal and punt. This estimates historical coaching/team behavior; it is not a fourth-down strategy optimizer.',
  methodology:{evaluation:'Chronological season holdouts 2023–2026; all predictors and policy priors use earlier NFL weeks only; no same-week data.',
    models:'Regularized multinomial logistic regression; fixed L2 lambda 0.04; 180 batch-gradient epochs.',
    ablations:{core:['field position','yards to go','game clock','score differential','quarter/late-game interaction','estimated kick distance'],
      policy:['core','prior team action rates','prior head-coach action rates where identified'],
      range:['policy','prior team field-goal make probability at estimated kick distance with global-distance shrinkage']},
    kickerRange:'Estimated FG distance is yardline-to-goal +17 yards. Historical kicker make rate is a team-level proxy, not confirmation of current kicker availability.'},
  classes,limitations:['The policy target is observed behavior and should not be presented as optimal decision value.','Coach names can be absent or changed; policy features fall back to the team history.','Only three historical coach/strategy signals and no measured coach tenure are available.','The training is a regularized logistic challenger; tree boosting has not been tested on this dataset.','2025–2026 are diagnostic folds previously viewed during V1 development, not untouched holdouts.'],folds};
await mkdir('reports',{recursive:true});await writeFile('reports/kdst-fourth-down-walkforward.json',JSON.stringify(report,null,2));
  console.log(JSON.stringify({decisions:decisions.length,folds:folds.map(f=>({season:f.season,metrics:f.metrics}))}));
