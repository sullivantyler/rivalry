export function csvRows(text){
  const rows=[];let cells=[],cell='',quoted=false;
  for(let i=0;i<text.length;i++){
    const ch=text[i];
    if(ch==='"') {if(quoted&&text[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}
    else if(ch===','&&!quoted){cells.push(cell);cell='';}
    else if((ch==='\n'||ch==='\r')&&!quoted){if(ch==='\r'&&text[i+1]==='\n')i++;cells.push(cell);cell='';if(cells.some(Boolean))rows.push(cells);cells=[];}
    else cell+=ch;
  }
  if(cell||cells.length){cells.push(cell);rows.push(cells);}
  const [header,...body]=rows;return body.map(row=>Object.fromEntries(header.map((key,index)=>[key.replace(/^\uFEFF/,''),row[index]??''])));
}

export const kdstFields=[
  'passing_yards','rushing_yards','passing_interceptions','sacks_suffered','sack_fumbles_lost','rushing_fumbles_lost','receiving_fumbles_lost',
  'def_sacks','def_qb_hits','def_interceptions','def_fumbles_forced','fumble_recovery_opp','def_tds','special_teams_tds','def_safeties','def_punt_blocks','def_pat_blocks','def_fg_blocks',
  'fg_att','fg_made_0_19','fg_made_20_29','fg_made_30_39','fg_made_40_49','fg_made_50_59','fg_made_60_',
  'fg_missed_0_19','fg_missed_20_29','fg_missed_30_39','fg_missed_40_49','fg_missed_50_59','fg_missed_60_',
  'pat_att','pat_made','pat_missed'
];
const numberOrNull=value=>value===''||value==null||!Number.isFinite(Number(value))?null:Number(value);
export function kickoffUtc(game){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(game?.date)||!/^\d{1,2}:\d{2}$/.test(game?.time))return null;
  const noon=new Date(`${game.date}T12:00:00Z`);
  const offset=Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',timeZoneName:'shortOffset'}).formatToParts(noon).find(part=>part.type==='timeZoneName')?.value;
  const hours=Number(offset?.match(/^GMT([+-]\d+)$/)?.[1]);
  if(!Number.isFinite(hours))return null;
  return Date.parse(`${game.date}T${game.time}:00${hours<0?'-':'+'}${String(Math.abs(hours)).padStart(2,'0')}:00`);
}
export function joinKdstGames(schedules,stats){
  const byGame=new Map();
  for(const row of stats){if(row.season_type&&row.season_type!=='REG')continue;if(!byGame.has(row.game_id))byGame.set(row.game_id,new Map());byGame.get(row.game_id).set(row.team,row);}
  return schedules.filter(game=>game.game_type==='REG'&&game.away_score!==''&&game.home_score!==''&&Number.isFinite(Number(game.away_score))&&Number.isFinite(Number(game.home_score)))
    .map(game=>{
      const pair=byGame.get(game.game_id);if(!pair?.has(game.away_team)||!pair?.has(game.home_team))return null;
      const teams={};for(const [team,opp,allowed] of [[game.away_team,game.home_team,game.home_score],[game.home_team,game.away_team,game.away_score]]){
        const row=pair.get(team),out={pointsAllowed:Number(allowed),pointsScored:Number(team===game.away_team?game.away_score:game.home_score)};
        for(const field of kdstFields)out[field]=numberOrNull(row[field]);
        const opponent=pair.get(opp);out.yardsAllowed=numberOrNull(opponent.passing_yards)!=null&&numberOrNull(opponent.rushing_yards)!=null?Number(opponent.passing_yards)+Number(opponent.rushing_yards):null;
        teams[team]=out;
      }
      return {id:game.game_id,season:Number(game.season),week:Number(game.week),date:game.gameday,time:game.gametime,away:game.away_team,home:game.home_team,
        totalLine:numberOrNull(game.total_line),spreadLine:numberOrNull(game.spread_line),wind:numberOrNull(game.wind),roof:game.roof||null,awayRest:numberOrNull(game.away_rest),homeRest:numberOrNull(game.home_rest),teams};
    }).filter(Boolean).sort((a,b)=>a.season-b.season||a.week-b.week||String(a.date).localeCompare(String(b.date)));
}
