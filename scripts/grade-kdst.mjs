import {readFile,readdir,writeFile} from 'node:fs/promises';
import {targets} from '../dist/kdst-model.js';
import {kickoffUtc} from '../dist/kdst-data.js';
const games=JSON.parse(await readFile('data/kdst-games.json','utf8')).games;
const byId=new Map(games.map(game=>[game.id,game]));
const files=(await readdir('data/kdst-snapshots')).filter(file=>file.endsWith('.json'));
const records=[];
for(const file of files){const capture=JSON.parse(await readFile(`data/kdst-snapshots/${file}`,'utf8'));
  for(const row of capture.projections){const game=byId.get(row.gameId),actual=game?.teams?.[row.team];
    if(!(Date.parse(capture.capturedAt)<kickoffUtc(row))){records.push({gameId:row.gameId,team:row.team,capturedAt:capture.capturedAt,status:'excluded-after-kickoff'});continue;}
    if(!actual){records.push({gameId:row.gameId,team:row.team,capturedAt:capture.capturedAt,status:'awaiting-result'});continue;}
    const errors=Object.fromEntries(targets.filter(field=>Number.isFinite(row.stats[field])&&Number.isFinite(actual[field])).map(field=>[field,row.stats[field]-actual[field]]));
    records.push({gameId:row.gameId,team:row.team,capturedAt:capture.capturedAt,modelVersion:capture.modelVersion,status:'graded',errors});
  }
}
const metric=field=>{const values=records.filter(row=>row.status==='graded').map(row=>row.errors[field]).filter(Number.isFinite);return {n:values.length,mae:values.length?values.reduce((sum,e)=>sum+Math.abs(e),0)/values.length:null,rmse:values.length?Math.sqrt(values.reduce((sum,e)=>sum+e*e,0)/values.length):null,bias:values.length?values.reduce((sum,e)=>sum+e,0)/values.length:null};};
const report={generatedAt:new Date().toISOString(),captures:files.length,graded:records.filter(row=>row.status==='graded').length,awaiting:records.filter(row=>row.status==='awaiting-result').length,excluded:records.filter(row=>row.status==='excluded-after-kickoff').length,byStat:Object.fromEntries(targets.map(field=>[field,metric(field)])),records};
await writeFile('data/kdst-grade-report.json',JSON.stringify(report));
console.log(JSON.stringify({captures:report.captures,graded:report.graded,awaiting:report.awaiting}));
