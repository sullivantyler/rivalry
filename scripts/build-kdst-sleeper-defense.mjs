import {readFile,writeFile} from 'node:fs/promises';
import {officialDefenseStats,sleeperDefenseCode} from '../dist/kdst-sleeper.js';

const source='https://api.sleeper.app/v1/stats/nfl/regular';
const path='data/kdst-sleeper-defense.json';
const history=JSON.parse(await readFile('data/kdst-games.json','utf8'));
let prior={records:{}};try{prior=JSON.parse(await readFile(path,'utf8'));}catch(error){if(error.code!=='ENOENT')throw error;}
const records={...prior.records};
const byWeek=new Map();
for(const game of history.games){const key=`${game.season}:${game.week}`;if(!byWeek.has(key))byWeek.set(key,[]);byWeek.get(key).push(game);}
const latestSeason=Math.max(...history.games.map(game=>game.season));
const latestWeek=Math.max(...history.games.filter(game=>game.season===latestSeason).map(game=>game.week));
const needed=[...byWeek].filter(([key,games])=>games.some(game=>[game.away,game.home].some(team=>!records[`${key}:${team}`]))||
  Number(key.split(':')[0])===latestSeason&&Number(key.split(':')[1])>=latestWeek-1);
let fetched=0;
for(let i=0;i<needed.length;i+=4){
  await Promise.all(needed.slice(i,i+4).map(async([key,games])=>{
    const [season,week]=key.split(':');
    const response=await fetch(`${source}/${season}/${week}`,{signal:AbortSignal.timeout(20000)});
    if(!response.ok)throw Error(`Sleeper ${season} Week ${week}: HTTP ${response.status}`);
    const rows=await response.json();
    for(const game of games)for(const team of [game.away,game.home]){
      const stats=officialDefenseStats(rows[sleeperDefenseCode(team)]);
      if(stats)records[`${key}:${team}`]={stats};
    }
    fetched++;
  }));
}
const changed=JSON.stringify(records)!==JSON.stringify(prior.records);
if(changed)await writeFile(path,JSON.stringify({source,updatedAt:new Date().toISOString(),records}));
console.log(JSON.stringify({weeks:byWeek.size,fetched,teams:Object.keys(records).length,changed}));
