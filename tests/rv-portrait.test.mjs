import test from 'node:test';
import assert from 'node:assert/strict';
import {portraitUrl,missingPortraitMetadataIds,splitName,injuryCode,slotLabel} from '../dist/rv-portrait.js';
import {rivalryHome} from '../dist/rivalry-home.js';

test('portrait uses the ESPN transparent cutout only when an espn_id exists',()=>{
  assert.equal(portraitUrl({espn_id:'3918298'}),'https://a.espncdn.com/i/headshots/nfl/players/full/3918298.png');
  assert.equal(portraitUrl({espn_id:3918298}),'https://a.espncdn.com/i/headshots/nfl/players/full/3918298.png');
  for(const bad of [{},{espn_id:null},{espn_id:'abc'},{espn_id:'12/../x'},null,undefined])assert.equal(portraitUrl(bad),null);
});
test('cold-load backfill includes missing player IDs even when other portraits exist',()=>{
  assert.deepEqual(missingPortraitMetadataIds({
    complete:{position:'TE',espn_id:'123',number:87},
    noPortrait:{position:'QB',number:1},
    noNumber:{position:'RB',espn_id:'456'},
    defense:{position:'DEF'}
  }),['noPortrait','noNumber']);
});
test('names split into a small first name and a large surname, keeping suffixes',()=>{
  assert.deepEqual(splitName('Josh Allen'),{first:'Josh',last:'Allen'});
  assert.deepEqual(splitName('Marvin Harrison Jr.'),{first:'Marvin',last:'Harrison Jr.'});
  assert.deepEqual(splitName('Kenneth Walker III'),{first:'Kenneth',last:'Walker III'});
  assert.deepEqual(splitName('Chicago Bears'),{first:'Chicago',last:'Bears'});
  assert.deepEqual(splitName('Madonna'),{first:'',last:'Madonna'});
  assert.deepEqual(splitName(''),{first:'',last:''});
});
test('injury and slot labels are compact and never invented',()=>{
  assert.equal(injuryCode('Questionable'),'Q');assert.equal(injuryCode('Out'),'OUT');assert.equal(injuryCode(null),null);assert.equal(injuryCode(''),null);
  assert.equal(slotLabel('SUPER_FLEX'),'SFLX');assert.equal(slotLabel('RB'),'RB');
});
test('card renders cutout, logo, jersey number, status chip and keeps the score contract',()=>{
  const data={league:{name:'L',roster_positions:['SUPER_FLEX']},rosters:[{roster_id:1,starters:['1']}],players:{'1':{full_name:'Josh Allen',position:'QB',team:'BUF',espn_id:'3918298',number:17,injury_status:'Questionable'}},weeks:[[{roster_id:1,matchup_id:1,starters:['1'],players_points:{'1':21.4},points:21.4},{roster_id:2,matchup_id:1,starters:[],players_points:{},points:0}]],transactions:[],nflSchedule:null};
  const team=(id)=>({id,name:'T'+id,manager:'T'+id,wins:1,losses:0,ties:0,pf:100,expected:1,ap:.5,players:id===1?['1']:[],games:[]});
  const c={state:()=>({D:data,T:[team(1),team(2)],selected:1,asOf:1,personalized:true,sampleMode:false}),completed:()=>1,pairs:r=>[r],avatar:t=>t.name,record:t=>'1–0',f:n=>Number(n).toFixed(1),pct:n=>n,esc:s=>String(s).replace(/[&<>"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m])),player:id=>data.players[id].full_name,sim:null};
  const html=rivalryHome(c);
  assert.match(html,/full\/3918298\.png/);
  assert.match(html,/<strong>Allen<\/strong>/);
  assert.match(html,/rv-pc-num[^>]*>17</);
  assert.match(html,/rv-status" title="Questionable">Q</);
  assert.match(html,/SFLX/);
});
