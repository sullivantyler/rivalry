const finite=value=>typeof value==='number'&&Number.isFinite(value);
const avg=values=>values.length?values.reduce((sum,value)=>sum+value,0)/values.length:null;
const quantile=(values,p)=>{const sorted=[...values].sort((a,b)=>a-b);if(!sorted.length)return null;const i=(sorted.length-1)*p,lo=Math.floor(i),hi=Math.ceil(i);return sorted[lo]+(sorted[hi]-sorted[lo])*(i-lo);};
const compareTime=(a,b)=>a.season-b.season||a.week-b.week||String(a.gameId).localeCompare(String(b.gameId));

// Keep one pregame observation per game and team. A later pregame snapshot
// replaces an earlier one; post-kickoff or duplicate result rows are excluded.
export function uniquePregameResults(rows,asOf=Infinity){
  const latest=new Map();
  for(const row of rows??[]){
    if(!row||!['DEF','KTeam'].includes(row.position)||!finite(row.actual)||
      !finite(row.season)||!finite(row.week)||!row.gameId||!row.team)continue;
    const kickoff=Date.parse(row.kickoff??'');
    const captured=Date.parse(row.capturedAt??'');
    if(Number.isFinite(kickoff)&&kickoff>=asOf)continue;
    if(Number.isFinite(kickoff)&&Number.isFinite(captured)&&captured>=kickoff)continue;
    if(!finite(row.v1?.mean)||!finite(row.joint?.mean))continue;
    const key=[row.position,row.gameId,row.team].join('/'),prior=latest.get(key);
    if(!prior||String(row.capturedAt??'')>String(prior.capturedAt??''))latest.set(key,row);
  }
  return [...latest.values()].sort(compareTime);
}

function fitWeight(rows){
  let best={weight:0,mae:Infinity,bias:0};
  for(let step=0;step<=100;step++){
    const weight=step/100;
    const bias=avg(rows.map(row=>row.actual-((1-weight)*row.v1.mean+weight*row.joint.mean)))??0;
    const mae=avg(rows.map(row=>Math.abs((1-weight)*row.v1.mean+weight*row.joint.mean+bias-row.actual)))??Infinity;
    if(mae<best.mae-1e-12)best={weight,bias,mae};
  }
  return best;
}

function pairedImprovement(rows,weight,bias){
  const differences=rows.map(row=>Math.abs(row.v1.mean-row.actual)-
    Math.abs((1-weight)*row.v1.mean+weight*row.joint.mean+bias-row.actual));
  const mean=avg(differences)??0;
  const variance=differences.length>1?avg(differences.map(value=>(value-mean)**2)):0;
  const standardError=Math.sqrt((variance??0)/Math.max(1,differences.length));
  return {mean,standardError,lower95:mean-1.96*standardError,n:differences.length};
}

// Tune on earlier games and require a paired 95% lower confidence bound above
// zero on a later chronological block before allowing any blend into forecasts.
export function fitValidatedKdstBlend(input,{asOf=Infinity,minRows=80,minValidation=20}={}){
  const rows=uniquePregameResults(input,asOf);
  if(rows.length<minRows)return {status:'insufficient-data',weight:0,bias:0,rows:rows.length};
  const weekKeys=[...new Set(rows.map(row=>`${row.season}:${row.week}`))];
  if(weekKeys.length<4)return {status:'insufficient-weeks',weight:0,bias:0,rows:rows.length};
  const cut=Math.max(1,Math.floor(weekKeys.length*.7)),fitWeeks=new Set(weekKeys.slice(0,cut));
  const fitRows=rows.filter(row=>fitWeeks.has(`${row.season}:${row.week}`));
  const validationRows=rows.filter(row=>!fitWeeks.has(`${row.season}:${row.week}`));
  if(validationRows.length<minValidation)return {status:'insufficient-validation',weight:0,bias:0,rows:rows.length,
    fitRows:fitRows.length,validationRows:validationRows.length};
  const fitted=fitWeight(fitRows),gain=pairedImprovement(validationRows,fitted.weight,fitted.bias);
  const valid=gain.lower95>0;
  return {status:valid?'validated':'not-validated',weight:valid?fitted.weight:0,bias:valid?fitted.bias:0,
    candidateWeight:fitted.weight,candidateBias:fitted.bias,rows:rows.length,fitRows:fitRows.length,
    validationRows:validationRows.length,fitMae:fitted.mae,validationImprovement:gain,
    v1ValidationMae:avg(validationRows.map(row=>Math.abs(row.v1.mean-row.actual))),
    candidateValidationMae:avg(validationRows.map(row=>Math.abs((1-fitted.weight)*row.v1.mean+fitted.weight*row.joint.mean+fitted.bias-row.actual)))};
}

export function adaptiveKdstWalkForward(input,{minRows=80,minValidation=20,residualWindow=400}={}){
  const rows=uniquePregameResults(input),groups=new Map();
  for(const row of rows){const key=`${row.season}:${row.week}`;(groups.get(key)??groups.set(key,[]).get(key)).push(row);}
  const prior=[],forecastRows=[],trace=[];
  for(const [week,targets] of groups){
    const positions=[...new Set(targets.map(row=>row.position))];
    for(const position of positions){
      const history=prior.filter(row=>row.position===position);
      const model=fitValidatedKdstBlend(history,{minRows,minValidation});
      const calibration=forecastRows.filter(row=>row.position===position).slice(-residualWindow)
        .map(row=>row.actual-row.adaptiveMean).filter(finite);
      trace.push({week,position,...model,calibrationN:calibration.length});
      for(const row of targets.filter(item=>item.position===position)){
        const adaptiveMean=(1-model.weight)*row.v1.mean+model.weight*row.joint.mean+model.bias;
        const rawDistribution=model.weight===0?row.v1.samples:mixSamples(row,model.weight);
        const samples=calibration.length>=30?calibration.map((error,index)=>adaptiveMean+error):rawDistribution.map(value=>value+model.bias);
        const sorted=[...samples].sort((a,b)=>a-b);
        forecastRows.push({...row,adaptiveMean,p10:quantile(sorted,.1),p90:quantile(sorted,.9),samples});
      }
    }
    prior.push(...targets);
  }
  return {rows:forecastRows,trace};
}

function mixSamples(row,weight){
  const a=row.v1.samples??[],b=row.joint.samples??[];
  if(!a.length)return b;
  if(!b.length)return a;
  // Deterministic stratified mixture avoids extra RNG noise in model comparisons.
  const n=Math.min(500,Math.max(a.length,b.length)),out=[];
  for(let i=0;i<n;i++){
    const useJoint=((i+.5)/n)<weight;
    const source=useJoint?b:a;
    out.push(source[i%source.length]);
  }
  return out;
}

export function adaptiveKdstMetrics(rows){
  const errors=rows.map(row=>row.adaptiveMean-row.actual),n=errors.length;
  if(!n)return {n:0,mae:null,rmse:null,bias:null,crps:null,intervals:{}};
  const interval=(coverage)=>{
    const alpha=1-coverage,loP=alpha/2,hiP=1-alpha/2;
    const covered=rows.filter(row=>row.actual>=quantile(row.samples,loP)&&row.actual<=quantile(row.samples,hiP)).length;
    const widths=rows.map(row=>quantile(row.samples,hiP)-quantile(row.samples,loP));
    const score=avg(rows.map(row=>{const lo=quantile(row.samples,loP),hi=quantile(row.samples,hiP);return hi-lo+(2/alpha)*Math.max(0,lo-row.actual)+(2/alpha)*Math.max(0,row.actual-hi);}));
    return {coverage:covered/n,meanWidth:avg(widths),intervalScore:score};
  };
  const crps=avg(rows.map(row=>{
    const sample=[...row.samples].sort((a,b)=>a-b),m=sample.length;
    if(!m)return null;
    let first=0,second=0;for(let i=0;i<m;i++){first+=Math.abs(sample[i]-row.actual);second+=(2*i-m+1)*sample[i];}
    return first/m-second/(m*m);
  }).filter(finite));
  return {n,mae:avg(errors.map(Math.abs)),rmse:Math.sqrt(avg(errors.map(value=>value*value))),bias:avg(errors),crps,
    intervals:Object.fromEntries([.5,.8,.9,.95].map(level=>[`${Math.round(level*100)}%`,interval(level)]))};
}

