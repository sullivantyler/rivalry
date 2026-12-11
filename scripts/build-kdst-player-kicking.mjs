import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {csvRows} from '../dist/kdst-data.js';

const season=2026;
const url=`https://github.com/nflverse/nflverse-data/releases/download/stats_player/stats_player_week_${season}.csv`;
const response=await fetch(url,{signal:AbortSignal.timeout(45000)});
if(!response.ok)throw Error(`nflverse player stats returned ${response.status}`);
const fields=['fg_made_0_19','fg_made_20_29','fg_made_30_39','fg_made_40_49','fg_made_50_59','fg_made_60_',
  'fg_missed_0_19','fg_missed_20_29','fg_missed_30_39','fg_missed_40_49','fg_missed_50_59','fg_missed_60_',
  'pat_made','pat_missed','fg_att','pat_att'];
const games=csvRows(await response.text()).filter(row=>row.season_type==='REG'&&
  (Number(row.fg_att)>0||Number(row.pat_att)>0)).map(row=>({
  gameId:row.game_id,week:Number(row.week),team:row.team,gsisId:row.player_id,
  name:row.player_display_name,position:row.position,
  stats:Object.fromEntries(fields.map(field=>[field,row[field]===''?null:Number(row[field])]))
})).sort((a,b)=>a.week-b.week||a.gameId.localeCompare(b.gameId)||a.gsisId.localeCompare(b.gsisId));
const path=`data/kdst-player-kicking-${season}.json`;
let previous=null;try{previous=JSON.parse(await readFile(path,'utf8'));}catch(error){if(error.code!=='ENOENT')throw error;}
const changed=JSON.stringify(games)!==JSON.stringify(previous?.games);
if(changed){await mkdir('data',{recursive:true});await writeFile(path,JSON.stringify({season,source:url,builtAt:new Date().toISOString(),games}));}
console.log(JSON.stringify({season,attributedPlayerGames:games.length,distinctPlayers:new Set(games.map(row=>row.gsisId)).size,nonKickerAttempts:games.filter(row=>row.position!=='K').length,changed}));
