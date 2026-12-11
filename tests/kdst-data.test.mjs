import test from 'node:test';
import assert from 'node:assert/strict';
import {csvRows,joinKdstGames,kickoffUtc} from '../dist/kdst-data.js';

test('CSV parsing preserves quoted fields and does not confuse a missing statistic with zero',()=>{
 const rows=csvRows('game_id,team,fg_made_list,def_sacks\n1,NYJ,"20, 45",2\n2,BUF,,\n');
 assert.equal(rows[0].fg_made_list,'20, 45');
 assert.equal(rows[1].def_sacks,'');
});

test('joins only completed regular games to both team stat rows',()=>{
 const schedules=[{game_id:'2024_01_NYJ_BUF',season:'2024',week:'1',game_type:'REG',away_team:'NYJ',home_team:'BUF',away_score:'17',home_score:'23',gameday:'2024-09-08',gametime:'13:00',total_line:'42',spread_line:'2'},
  {game_id:'2024_02_NYJ_MIA',season:'2024',week:'2',game_type:'REG',away_team:'NYJ',home_team:'MIA',away_score:'',home_score:'',gameday:'2024-09-15',gametime:'13:00'}];
 const stats=[{game_id:'2024_01_NYJ_BUF',team:'NYJ',def_sacks:'3',fg_att:'2',fg_made_40_49:'1'},{game_id:'2024_01_NYJ_BUF',team:'BUF',def_sacks:'1',fg_att:'1'}];
 const games=joinKdstGames(schedules,stats);
 assert.equal(games.length,1);assert.equal(games[0].teams.NYJ.def_sacks,3);assert.equal(games[0].teams.NYJ.pointsAllowed,23);
 assert.equal(games[0].teams.BUF.pointsAllowed,17);assert.equal(games[0].teams.BUF.fg_made_40_49,null);
});
test('kickoff conversion handles Eastern daylight and standard time',()=>{
 assert.equal(new Date(kickoffUtc({date:'2026-09-13',time:'13:00'})).toISOString(),'2026-09-13T17:00:00.000Z');
 assert.equal(new Date(kickoffUtc({date:'2026-12-17',time:'20:15'})).toISOString(),'2026-12-18T01:15:00.000Z');
 assert.equal(kickoffUtc({date:'bad',time:'20:15'}),null);
});
