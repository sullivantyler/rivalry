import test from 'node:test';
import assert from 'node:assert/strict';
import { exchangeGroups, matchedErrors, renderMarketProfiles } from '../dist/market-profiles.js';
const row={kind:'exchange',week:2,season:2025,kickoff:'2025-09-14T18:00:00Z',created:'2025-09-12T10:00:00Z',position:'WR',home:'BUF',away:'MIA',name:'Example',playerId:'1',stat:'rec_yd',baseline:40,estimate:50,thresholds:[],actual:null};
const last={...row,created:'2025-09-13T10:00:00Z',estimate:55,actual:0};
test('repeated market captures produce one earliest matched forecast, retaining zero outcomes',()=>{
  const groups=exchangeGroups([row],[last,row,{...last,created:row.kickoff},{...last,kind:'other'},{...last,thresholds:[{at:'2025-09-14T00:00:00Z'}]}]);
  assert.equal(groups.length,1);
  assert.deepEqual(groups[0].samples.map(r=>r.estimate),[50,55]);
  assert.deepEqual(matchedErrors(groups).map(r=>[r.actual,r.market,r.model]),[[0,50,40]]);
  assert.equal(matchedErrors(groups,Date.parse(row.kickoff)).length,0);
  assert.equal(matchedErrors(exchangeGroups([row],[])).length,0);
});
test('renders observed changes and scoring with selected week roster context',()=>{
  const D={league:{season:'2025',scoring_settings:{rec_yd:.1}},weeks:[[],[{players:['1'],starters:['1'],roster_id:2}]],rosters:[{roster_id:2,owner_id:'a'}],users:[{user_id:'a',display_name:'Alex'}]};
  const html=renderMarketProfiles({rows:[row],history:[last],D,week:2,esc:String,playerLink:()=> 'Player'});
  for(const expected of ['+5.0 yd','5.5 league points','+1.5 versus','Alex · starter','2025-09-12 10:00 UTC']) assert.ok(html.includes(expected),expected);
  const accuracy=renderMarketProfiles({rows:[row],history:[last],D,week:2,esc:String,playerLink:String,mode:'accuracy'});
  assert.match(accuracy,/1 settled player-stat/);
  assert.match(accuracy,/Chronological observations/);
  assert.match(renderMarketProfiles({rows:[row],D,week:1,esc:String,playerLink:String}),/No timestamped player markets/);
});
