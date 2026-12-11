import {writeFile,mkdir,readFile} from 'node:fs/promises';
import {csvRows,joinKdstGames} from '../dist/kdst-data.js';

const seasons=[2022,2023,2024,2025,2026];
const release='https://github.com/nflverse/nflverse-data/releases/download/';
async function csv(url){const response=await fetch(url,{signal:AbortSignal.timeout(45000)});if(!response.ok)throw Error(`${response.status} from ${url}`);return csvRows(await response.text());}
const schedule=await csv(release+'schedules/games.csv');
const stats=(await Promise.all(seasons.map(season=>csv(release+`stats_team/stats_team_week_${season}.csv`)))).flat();
const games=joinKdstGames(schedule.filter(row=>seasons.includes(Number(row.season))),stats);
const upcoming=schedule.filter(row=>Number(row.season)===2026&&row.game_type==='REG').map(row=>({id:row.game_id,season:2026,week:Number(row.week),date:row.gameday,time:row.gametime,away:row.away_team,home:row.home_team,totalLine:row.total_line===''?null:Number(row.total_line),spreadLine:row.spread_line===''?null:Number(row.spread_line),wind:row.wind===''?null:Number(row.wind),roof:row.roof||null,awayRest:row.away_rest===''?null:Number(row.away_rest),homeRest:row.home_rest===''?null:Number(row.home_rest),final:row.away_score!==''&&row.home_score!==''}));
const path='data/kdst-games.json';
const artifact={source:'nflverse/nflverse-data stats_team and schedules releases',sourceUrls:[release+'schedules/games.csv',...seasons.map(season=>release+`stats_team/stats_team_week_${season}.csv`)],builtAt:new Date().toISOString(),seasons,games,upcoming};
let previous=null;
try{previous=JSON.parse(await readFile(path,'utf8'));}catch(error){if(error.code!=='ENOENT')throw error;}
const changed=JSON.stringify({games,upcoming})!==JSON.stringify({games:previous?.games,upcoming:previous?.upcoming});
if(changed){await mkdir('data',{recursive:true});await writeFile(path,JSON.stringify(artifact));}
console.log(JSON.stringify({games:games.length,bySeason:Object.fromEntries(seasons.map(season=>[season,games.filter(game=>game.season===season).length])),upcoming:upcoming.length,changed,bytes:JSON.stringify(artifact).length}));
