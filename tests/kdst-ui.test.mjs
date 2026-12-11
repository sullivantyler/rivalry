import test from 'node:test';
import assert from 'node:assert/strict';
import {renderKdst,kdstRows} from '../dist/kdst-ui.js';
const scoring={sack:2,fgm_40_49:4};
const projection={gameId:'g',team:'NYJ',opponent:'BUF',season:2026,week:15,stats:{def_sacks:2,fg_made_40_49:1}};
const artifact={generatedAt:'2026-12-11T00:00:00Z',projections:[projection],residuals:[{def_sacks:0,fg_made_40_49:0}]};
const data={league:{season:'2026',scoring_settings:scoring,settings:{playoff_week_start:15}},rosters:[{roster_id:4,players:['NYJ','1234']}],players:{NYJ:{position:'DEF',team:'NYJ'},1234:{position:'K',team:'NYJ',full_name:'Example Kicker'}}};
test('weekly and playoff research uses active league ownership and scoring',()=>{
  const html=renderKdst({artifact,data,week:15,selected:4,esc:String});
  assert.match(html,/New York Jets/);assert.match(html,/On your roster/);assert.match(html,/Example Kicker/);assert.match(html,/kdst-portrait/);
  assert.equal(kdstRows(artifact,{...data,rosters:[]})[0].owners.length,0);
  const other={...data,league:{...data.league,scoring_settings:{sack:4,fgm_40_49:4}},rosters:[]};
  assert.notEqual(kdstRows(artifact,other)[0].mean,kdstRows(artifact,data)[0].mean);
});
test('other seasons never receive 2026 projections',()=>{
  assert.match(renderKdst({artifact,data:{...data,league:{...data.league,season:'2025'}},week:15,selected:4,esc:String}),/No validated projections/);
});
