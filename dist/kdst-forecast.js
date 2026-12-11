import {scoreKdst} from './kdst-scoring.js';
const quantile=(values,q)=>{const index=(values.length-1)*q,low=Math.floor(index),high=Math.ceil(index);return values[low]+(values[high]-values[low])*(index-low);};
export function forecastKdst(projection,residuals,scoring,position){
  const reference=scoreKdst(projection.stats,scoring,position);
  if(!residuals?.length)return {...reference,status:'unavailable',reason:'No held-out residual distribution is available.'};
  if(reference.missing.length)return {...reference,mean:null,median:null,floor:null,ceiling:null,status:'unavailable',reason:`Missing required source statistics: ${reference.missing.join(', ')}.`};
  const samples=residuals.map(row=>{
    const stats={};for(const [field,mean] of Object.entries(projection.stats))stats[field]=Number.isFinite(mean)&&Number.isFinite(row[field])?Math.max(0,Math.round(mean+row[field])):null;
    return scoreKdst(stats,scoring,position).points;
  }).sort((a,b)=>a-b);
  const mean=samples.reduce((sum,value)=>sum+value,0)/samples.length;
  return {mean,median:quantile(samples,.5),floor:quantile(samples,.1),ceiling:quantile(samples,.9),sampleSize:samples.length,status:reference.status,missing:reference.missing,unsupported:reference.unsupported,caveat:reference.caveat};
}
export function playoffStrategies(projections,weeks,position){
  const byWeek=new Map(weeks.map(week=>[week,projections.filter(p=>p.week===week&&p.position===position&&Number.isFinite(p.mean))]));
  const teams=[...new Set(projections.filter(p=>p.position===position).map(p=>p.team))];
  const options=teams.map(team=>({team,weekly:weeks.map(week=>byWeek.get(week)?.find(p=>p.team===team)||null)}));
  const complete=options.filter(o=>o.weekly.every(Boolean));
  const holds=complete.map(o=>({teams:[o.team],total:o.weekly.reduce((sum,p)=>sum+p.mean,0),weekly:o.weekly})).sort((a,b)=>b.total-a.total);
  const pairs=[];
  for(let i=0;i<options.length;i++)for(let j=i+1;j<options.length;j++){
    const weekly=weeks.map((week,index)=>[options[i].weekly[index],options[j].weekly[index]].filter(Boolean).sort((a,b)=>b.mean-a.mean)[0]||null);
    if(weekly.every(Boolean))pairs.push({teams:[options[i].team,options[j].team],total:weekly.reduce((sum,p)=>sum+p.mean,0),weekly});
  }
  pairs.sort((a,b)=>b.total-a.total);
  const weeklyBest=weeks.map(week=>[...(byWeek.get(week)||[])].sort((a,b)=>b.mean-a.mean)[0]||null);
  return {hold:holds[0]||null,pair:pairs[0]||null,weeklyBest,weekCount:weeks.length};
}
