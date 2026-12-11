import {readFile} from 'node:fs/promises';
import {fitKdst,backtestKdst,projectKdst,pregameFeatures,residualKdst,targets} from '../dist/kdst-model.js';
import {forecastKdst} from '../dist/kdst-forecast.js';
import {scoreKdst} from '../dist/kdst-scoring.js';
import {decisionMetrics} from '../dist/kdst-evaluation.js';
const data=JSON.parse(await readFile('data/kdst-games.json','utf8'));
const league=JSON.parse(await readFile('dist/data/initial.json','utf8'));
const model=fitKdst(data.games,2024),selection=backtestKdst(data.games,model,2025,2025);
for(const field of targets)if(selection[field].model.rmse>=selection[field].baseline.rmse)model.models[field].weights=[1,0,0];
const residuals=residualKdst(data.games,model,2025),prior=[],results={DEF:[],K:[]};
for(const game of data.games){
  if(game.season===2026)for(const team of [game.away,game.home]){
    const projection=projectKdst(game,team,prior,model);
    const baseline={...projection,stats:Object.fromEntries(targets.map(field=>[field,pregameFeatures(game,team,field,prior)?.base??null]))};
    for(const position of ['DEF','K']){
      const actual=scoreKdst(game.teams[team],league.league.scoring_settings,position).points;
      const forecast=forecastKdst(projection,residuals,league.league.scoring_settings,position);
      const simple=forecastKdst(baseline,residuals,league.league.scoring_settings,position);
      if(Number.isFinite(forecast.mean)&&Number.isFinite(simple.mean))results[position].push({actual,predicted:forecast.mean,baseline:simple.mean,week:game.week,floor:forecast.floor,ceiling:forecast.ceiling});
    }
  }
  prior.push(game);
}
const metrics=(rows,key)=>{const errors=rows.map(row=>row[key]-row.actual);return {n:rows.length,mae:errors.reduce((a,e)=>a+Math.abs(e),0)/errors.length,rmse:Math.sqrt(errors.reduce((a,e)=>a+e*e,0)/errors.length),bias:errors.reduce((a,e)=>a+e,0)/errors.length};};
console.log(JSON.stringify(Object.fromEntries(Object.entries(results).map(([position,rows])=>[position,{status:position==='DEF'?'sample-league scoring reconstructed from Sleeper defensive stat targets':'team kicking opportunity, not named kicker',model:metrics(rows,'predicted'),baseline:metrics(rows,'baseline'),decisions:decisionMetrics(rows,'predicted')}])) ,null,2));
