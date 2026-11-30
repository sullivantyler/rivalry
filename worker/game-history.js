import { easternUTC } from './matchups.js';

export function collectGameLines(csv, season, observed) {
  const [header,...lines]=csv.trim().split(/\r?\n/);
  const keys=header.split(',');
  const rows=[];
  for(const line of lines) {
    const cells=line.split(',');
    const get=k=>cells[keys.indexOf(k)];
    if(get('season')!==String(season)||get('game_type')!=='REG'||!get('gametime'))continue;
    const kickoff=easternUTC(get('gameday'),get('gametime'));
    if(kickoff<=observed || !get('total_line') || !get('spread_line'))continue;
    const total=Number(get('total_line')),spread=Number(get('spread_line'));
    if(!Number.isFinite(total)||!Number.isFinite(spread)||total<=0)continue;
    rows.push({id:get('game_id'),week:Number(get('week')),away:get('away_team'),home:get('home_team'),total,spread,kickoff,observed});
  }
  return rows;
}
export async function gameHistoryAPI(request,env) {
  const season=Number(new URL(request.url).searchParams.get('season'));
  const now=new Date(),year=now.getUTCFullYear();
  if(!Number.isInteger(season)||season<2000||season>year+1)return Response.json({error:'Invalid season'},{status:400});
  const db=env.DB;
  await db.prepare('CREATE TABLE IF NOT EXISTS game_line_history (season INTEGER, game TEXT, observed TEXT, payload TEXT, PRIMARY KEY(season,game,observed))').run();
  const latest=await db.prepare('SELECT MAX(observed) AS observed FROM game_line_history WHERE season=?').bind(season).first();
  if(season>=year-1 && (!latest?.observed || now-Date.parse(latest.observed)>900000)){
    const res=await fetch('https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv',{signal:AbortSignal.timeout(9000)});
    if(res.ok){
      const csv=await res.text(),observed=new Date().toISOString();
      const rows=collectGameLines(csv,season,observed);
      const query=db.prepare('INSERT OR IGNORE INTO game_line_history VALUES(?,?,?,?)');
      for(let i=0;i<rows.length;i+=60)await db.batch(rows.slice(i,i+60).map(r=>query.bind(season,r.id,observed,JSON.stringify(r))));
    }
  }
  const week=Number(new URL(request.url).searchParams.get('week'));
  const result=await db.prepare("SELECT payload FROM game_line_history WHERE season=? AND json_extract(payload,'$.week')=? ORDER BY observed").bind(season,week).all();
  return Response.json({rows:result.results.map(r=>JSON.parse(r.payload))});
}
