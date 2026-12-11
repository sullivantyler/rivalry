import {readFile,writeFile} from 'node:fs/promises';
import {fitKdst,backtestKdst,projectKdst,residualKdst} from '../dist/kdst-model.js';
import {kickoffUtc} from '../dist/kdst-data.js';

const data=JSON.parse(await readFile('data/kdst-games.json','utf8'));
const model=fitKdst(data.games,2024);
const backtest=backtestKdst(data.games,model,2025,2025);
const promoted=Object.fromEntries(Object.entries(backtest).map(([stat,result])=>[stat,result.model.rmse<result.baseline.rmse?'rolling':'baseline']));
// Rankings never use a fitted component that failed its held-out baseline.
for(const [stat,choice] of Object.entries(promoted))if(choice==='baseline')model.models[stat].weights=[1,0,0];
const upcoming=data.upcoming.filter(game=>game.week>=15&&game.week<=17&&!game.final&&kickoffUtc(game)>Date.now());
const projections=upcoming.flatMap(game=>[game.away,game.home].map(team=>({...projectKdst(game,team,data.games,model),date:game.date,time:game.time,home:game.home,away:game.away})));
const residuals=residualKdst(data.games,model,2025);
const finalTest=backtestKdst(data.games,model,2026,2026);
const artifact={...model,sourceBuiltAt:data.builtAt,generatedAt:new Date().toISOString(),validation:{season:2025,baseline:'expanding league mean',byStat:backtest,promoted},finalTest:{season:2026,byStat:finalTest},residuals,projections};
await writeFile('dist/data/kdst-model.json',JSON.stringify(artifact));
console.log(JSON.stringify({version:model.version,trainingGames:data.games.filter(g=>g.season<=2024).length,validationGames:data.games.filter(g=>g.season===2025).length,testGames:data.games.filter(g=>g.season===2026).length,upcomingGames:upcoming.length,projections:projections.length,residuals:residuals.length,promoted}));
