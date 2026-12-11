import {readFile,writeFile} from 'node:fs/promises';
import {applySleeperDefenseStats} from '../dist/kdst-sleeper.js';

const path='data/kdst-games.json';
const history=JSON.parse(await readFile(path,'utf8'));
const sleeper=JSON.parse(await readFile('data/kdst-sleeper-defense.json','utf8'));
const result=applySleeperDefenseStats(history.games,sleeper.records);
const next={...history,defenseSource:'Sleeper official weekly defensive stats where available; nflverse fallback labeled',games:result.games};
const changed=JSON.stringify(next)!==JSON.stringify(history);
if(changed)await writeFile(path,JSON.stringify(next));
console.log(JSON.stringify({matched:result.matched,missing:result.missing,changed}));
