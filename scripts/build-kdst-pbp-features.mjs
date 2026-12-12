import {readFile,writeFile,mkdir,access} from 'node:fs/promises';
import {createGunzip} from 'node:zlib';
import {pipeline} from 'node:stream/promises';
import {createReadStream,createWriteStream} from 'node:fs';
import {csvRows} from '../dist/kdst-data.js';

// Reproducible compact team-game aggregates. Raw PBP is temporary and is never committed.
const seasons=Array.from({length:11},(_,i)=>2016+i),base='https://github.com/nflverse/nflverse-data/releases/download/pbp/';
const scheduleUrl='https://github.com/nflverse/nflverse-data/releases/download/schedules/games.csv';
const scheduleResponse=await fetch(scheduleUrl,{signal:AbortSignal.timeout(45000)});if(!scheduleResponse.ok)throw Error(`Schedule: HTTP ${scheduleResponse.status}`);
const scheduleRows=csvRows(await scheduleResponse.text()),scheduleById=new Map(scheduleRows.map(row=>[row.game_id,row]));
const manifest={source:'nflverse/nflverse-data pbp release',urlTemplate:`${base}play_by_play_{season}.csv.gz`,builtAt:new Date().toISOString(),seasons:[],games:[]};
const teams=new Map();let coverage={rows:0,playRows:0,drives:0,dropbacks:0,playsWithEPA:0,weatherDescriptions:0,linesPresentNoCutoff:0};
for(const season of seasons){
 const url=`${base}play_by_play_${season}.csv.gz`,gz=`work/pbp-${season}.csv.gz`,csv=`work/pbp-${season}.csv`;
 await mkdir('work',{recursive:true});try{await access(csv);}catch{const res=await fetch(url,{signal:AbortSignal.timeout(120000)});if(!res.ok)throw Error(`PBP ${season}: HTTP ${res.status}`);await pipeline(res.body,createWriteStream(gz));await pipeline(createReadStream(gz),createGunzip(),createWriteStream(csv));}
 const rows=csvRows(await readFile(csv,'utf8'));if(!rows.length)throw Error(`PBP ${season} contained no data`);const before=coverage.rows;
 const get=(row,...keys)=>{for(const k of keys)if(row[k]!==''&&row[k]!=null)return row[k];return null};
 for(const r of rows){
  if(r.season_type!=='REG'||!r.game_id||!r.posteam||!r.defteam)continue;
  const key=`${r.game_id}:${r.posteam}`,obj=teams.get(key)||{gameId:r.game_id,season:Number(r.season),week:Number(r.week),team:r.posteam,opponent:r.defteam,home:r.posteam===r.home_team,plays:0,dropbacks:0,sacks:0,passAttempts:0,interceptions:0,turnovers:0,epaSum:0,epaN:0,success:0,successN:0,drives:new Map(),fourthDowns:0,fourthGo:0,fgAttempts:0,fgDistance:[]};
  const play=Boolean(r.play_type&&r.play_type!=='no_play'&&r.play_type!=='kickoff'&&r.play_type!=='extra_point'&&r.play_type!=='field_goal'&&r.play_type!=='punt');
  if(play){obj.plays++;coverage.playRows++;}
  if(r.qb_dropback==='1'||r.sack==='1'||r.pass_attempt==='1'){obj.dropbacks++;coverage.dropbacks++;}
  if(r.sack==='1')obj.sacks++;if(r.pass_attempt==='1')obj.passAttempts++;if(r.interception==='1')obj.interceptions++;
  if(r.fumble_lost==='1'||r.interception==='1')obj.turnovers++;
  const epa=r.epa===''||r.epa==null?NaN:Number(r.epa);if(Number.isFinite(epa)&&play){obj.epaSum+=epa;obj.epaN++;coverage.playsWithEPA++;}
  if(r.success!==''&&r.success!=null){const succ=Number(r.success);if(Number.isFinite(succ)){obj.success+=succ;obj.successN++;}}
  const driveId=get(r,'drive');if(driveId){const d= obj.drives.get(driveId)||{plays:0,epa:0,epaN:0,start:null,result:null};d.plays+=Number(play);if(Number.isFinite(epa)){d.epa+=epa;d.epaN++;}if(d.start==null)d.start=get(r,'yardline_100');if(get(r,'fixed_drive_result'))d.result=get(r,'fixed_drive_result');obj.drives.set(driveId,d);}
  if(r.down==='4'){obj.fourthDowns++;if(r.wp!==''&&(r.play_type==='run'||r.play_type==='pass'||r.qb_dropback==='1'))obj.fourthGo++;}
  if(r.field_goal_attempt==='1'){obj.fgAttempts++;const dist=Number(get(r,'kick_distance'));if(Number.isFinite(dist))obj.fgDistance.push(dist);}
  if(r.weather)coverage.weatherDescriptions++;if(get(r,'spread_line')!=null||get(r,'total')!=null)coverage.linesPresentNoCutoff++;
  teams.set(key,obj);coverage.rows++;
 }
 manifest.seasons.push({season,rows:rows.length,regularSeasonRows:coverage.rows-before,source:url});
}
const historical=JSON.parse(await readFile('data/kdst-games.json','utf8')).games,labels=new Map(historical.map(g=>[g.id,g]));
for(const x of teams.values()){const drives=[...x.drives.values()],actual=labels.get(x.gameId)?.teams?.[x.team],opp=teams.get(`${x.gameId}:${x.opponent}`),g=scheduleById.get(x.gameId);manifest.games.push({gameId:x.gameId,season:x.season,week:x.week,team:x.team,opponent:x.opponent,home:x.home,schedule:g?{date:g.gameday||null,kickoff:g.gametime||null,stadium:g.stadium||null,surface:g.surface||null,roof:g.roof||null,neutralSite:g.neutral_site==='TRUE',weatherObserved:{temperature:g.temp===''?null:Number(g.temp),windMph:g.wind===''?null:Number(g.wind),description:g.weather||null},marketObserved:{spread:g.spread_line===''?null:Number(g.spread_line),total:g.total_line===''?null:Number(g.total_line)},marketTimestamp:null,marketEligibility:'excluded: schedule quote timestamp and pregame cutoff unavailable',weatherEligibility:'excluded: schedule/weather fields are not archived pregame forecasts'}:null,plays:x.plays,dropbacks:x.dropbacks,sacks:x.sacks,passAttempts:x.passAttempts,interceptions:x.interceptions,turnovers:x.turnovers,defDropbacks:opp?.dropbacks??null,defSacks:opp?.sacks??null,defInterceptions:opp?.interceptions??null,epaPerPlay:x.epaN?x.epaSum/x.epaN:null,successRate:x.successN?x.success/x.successN:null,pointsPerDrive:actual&&drives.length?actual.pointsScored/drives.length:null,pointsAllowed:actual?.pointsAllowed??null,yardsAllowed:actual?.yardsAllowed??null,drives:drives.length,fourthDowns:x.fourthDowns,fourthGo:x.fourthGo,fgAttempts:x.fgAttempts,fgDistance:x.fgDistance});coverage.drives+=drives.length;}
manifest.games.sort((a,b)=>a.season-b.season||a.week-b.week||a.gameId.localeCompare(b.gameId)||a.team.localeCompare(b.team));
manifest.coverage={...coverage,teamGames:manifest.games.length,scheduleCoverage:manifest.games.filter(g=>g.schedule).length,labelCoverage:manifest.games.filter(g=>Number.isFinite(g.pointsAllowed)).length,weather:'Observed historical conditions only; not archived forecasts and excluded',markets:'Historical schedule lines have no reliable quote timestamp/cutoff; excluded from predictive comparisons'};manifest.sourceUrls=[...manifest.seasons.map(s=>s.source),scheduleUrl];
await mkdir('data/kdst-research',{recursive:true});await writeFile('data/kdst-research/pbp-team-games.json',JSON.stringify(manifest));
console.log(JSON.stringify({seasons:manifest.seasons,teamGames:manifest.games.length,coverage:manifest.coverage}));
