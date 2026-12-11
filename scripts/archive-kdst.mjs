import {readFile,writeFile,mkdir,access} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {kickoffUtc} from '../dist/kdst-data.js';
const model=JSON.parse(await readFile('dist/data/kdst-model.json','utf8'));
const capturedAt=model.generatedAt;
const now=Date.now(),projections=model.projections.filter(row=>Date.parse(capturedAt)<kickoffUtc(row)&&now<kickoffUtc(row));
if(!projections.length){console.log('No future games eligible for pregame archive.');process.exit(0);}
const record={capturedAt,modelVersion:model.version,sourceBuiltAt:model.sourceBuiltAt,kind:'team-stat-pregame',projections};
const hash=createHash('sha256').update(JSON.stringify(record)).digest('hex').slice(0,12);
const path=`data/kdst-snapshots/${capturedAt.replace(/[:.]/g,'-')}-${hash}.json`;
await mkdir('data/kdst-snapshots',{recursive:true});
try{await access(path);console.log(`Already archived ${path}`);}catch{await writeFile(path,JSON.stringify(record));console.log(`Archived ${projections.length} team-game pregame projections at ${path}`);}
