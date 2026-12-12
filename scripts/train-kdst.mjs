import {readFile,writeFile} from 'node:fs/promises';
import {fitKdst,backtestKdst,projectKdst,residualKdst} from '../dist/kdst-model.js';
import {kickoffUtc} from '../dist/kdst-data.js';
import {kdstTrainingWindows} from './kdst-training-window.mjs';

const data=JSON.parse(await readFile('data/kdst-games.json','utf8'));
const windows=kdstTrainingWindows(data.games,data.upcoming);
// Fit on the expanding history before the held-out season, then refit on all
// completed history only after the per-stat baseline comparison is recorded.
const validationModel=fitKdst(data.games,windows.validationTrainThrough);
const backtest=backtestKdst(data.games,validationModel,windows.validationSeason,windows.validationSeason);
const promoted=Object.fromEntries(Object.entries(backtest).map(([stat,result])=>[stat,result.model.rmse<result.baseline.rmse?'rolling':'baseline']));
const model=fitKdst(data.games,windows.finalTrainThrough);
// For each component, only use the fitted challenger when the prior-season
// holdout beat the simple expanding-mean baseline; otherwise keep the baseline.
for(const [stat,choice] of Object.entries(promoted))if(choice==='baseline')model.models[stat].weights=[1,0,0];
const upcoming=data.upcoming.filter(game=>!game.final&&kickoffUtc(game)>Date.now());
const projections=upcoming.flatMap(game=>[game.away,game.home].map(team=>({...projectKdst(game,team,data.games,model),date:game.date,time:game.time,home:game.home,away:game.away})));
// Calibration residuals must come from the model frozen before that season,
// never from the refitted model that has already seen its outcomes.
const residuals=residualKdst(data.games,validationModel,windows.validationSeason);
const finalTest=backtestKdst(data.games,model,windows.forecastSeason,windows.forecastSeason);
const artifact={...model,sourceBuiltAt:data.builtAt,generatedAt:new Date().toISOString(),validation:{season:windows.validationSeason,trainThrough:windows.validationTrainThrough,baseline:'expanding league mean',byStat:backtest,promoted},finalTest:{season:windows.forecastSeason,trainThrough:windows.finalTrainThrough,byStat:finalTest},residuals,projections};
await writeFile('dist/data/kdst-model.json',JSON.stringify(artifact));
console.log(JSON.stringify({version:model.version,...windows,trainingGames:data.games.filter(g=>g.season<=windows.finalTrainThrough).length,validationGames:data.games.filter(g=>g.season===windows.validationSeason).length,testGames:data.games.filter(g=>g.season===windows.forecastSeason).length,upcomingGames:upcoming.length,projections:projections.length,residuals:residuals.length,promoted}));
