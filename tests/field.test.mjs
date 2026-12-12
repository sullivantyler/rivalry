import test from 'node:test';
import assert from 'node:assert/strict';
import {fieldLayout,slotKind,yardLines,tiltFor,fieldHtml} from '../dist/rv-field.js';

const slots=['QB','RB','RB','WR','WR','WR','TE','FLEX','K','DEF','BN','BN'];
const ids=['1','2','3','4','5','6','7','8','9','10'];

test('slot kinds: known slots stay, flex variants collapse, unknown falls back to FLEX',()=>{
  assert.equal(slotKind('QB'),'QB');assert.equal(slotKind('WRRB_FLEX'),'FLEX');assert.equal(slotKind('SUPER_FLEX'),'SUPER_FLEX');
  assert.equal(slotKind('DST'),'DEF');assert.equal(slotKind('PK'),'K');assert.equal(slotKind('???'),'FLEX');
});
test('home lineup stands below the line of scrimmage, away lineup above it, mirrored left to right',()=>{
  const home=fieldLayout(ids,slots,'home'),away=fieldLayout(ids,slots,'away');
  assert.equal(home.length,10);
  assert.ok(home.every(p=>p.y>=54&&p.y<=100),'home is in the lower half');
  assert.ok(away.every(p=>p.y<=46&&p.y>=0),'away is in the upper half');
  home.forEach((p,i)=>{assert.equal(p.id,away[i].id);assert.equal(p.x,Math.round((100-away[i].x)*10)/10)});
});
test('quarterback is nearest the line, kicker and defense deepest; same-position players never share a spot',()=>{
  const l=fieldLayout(ids,slots,'home'),by=k=>l.filter(p=>p.kind===k);
  assert.ok(by('QB')[0].y<by('RB')[0].y);
  assert.ok(by('K')[0].y>by('QB')[0].y);
  const wr=by('WR');assert.equal(new Set(wr.map(p=>p.x+','+p.y)).size,wr.length);
  assert.equal(new Set(l.map(p=>p.x+','+p.y)).size,l.length,'no two starters on the same spot');
});
test('layout survives short, empty and oversize lineups',()=>{
  assert.deepEqual(fieldLayout([],slots),[]);
  assert.deepEqual(fieldLayout(null,null),[]);
  assert.equal(fieldLayout(['a','b'],[]).length,2);
  const many=fieldLayout(Array.from({length:14},(_,i)=>String(i)),slots);assert.equal(many.length,14);
  assert.ok(many.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)));
});
test('yard lines run 10 to 90 with 50 in the middle',()=>{
  const l=yardLines();assert.equal(l.length,9);assert.equal(l[4].label,'50');assert.equal(l[8].label,'10');
  assert.ok(l.every((x,i)=>i===0||x.y>l[i-1].y));
});
test('pointer tilt is bounded, centred at zero and safe on empty rects',()=>{
  const r={left:0,top:0,width:200,height:100};
  assert.deepEqual(tiltFor(r,100,50),{rx:0,ry:0});
  assert.equal(tiltFor(r,9999,9999).ry,3.2);assert.equal(tiltFor(r,-9999,-9999).rx,3.2);
  assert.deepEqual(tiltFor({left:0,top:0,width:0,height:0},5,5),{rx:0,ry:0});
});
test('markup escapes names, makes every token a player button, and clamps the win share',()=>{
  const html=fieldHtml({home:['1','2'],away:['3'],homeName:'<b>Me</b>',awayName:'Them',homeScore:'68.2',awayScore:'47.8',caption:'Live',rosterPositions:slots,homeShare:150,
    token:id=>({name:'N'+id,last:'L"'+id,pos:'QB',color:'#123456',points:'9.9'})});
  assert.equal((html.match(/data-player="/g)||[]).length,3);
  assert.doesNotMatch(html,/<b>Me<\/b>/);assert.match(html,/&lt;b&gt;Me/);
  assert.match(html,/--share:96%/);assert.match(html,/L&quot;1/);
});

import {formationLabel,hotHand} from '../dist/rv-field.js';
test('formation label counts positions and flex',()=>{
  assert.equal(formationLabel(fieldLayout(ids,slots,'home')),'2RB · 3WR · 1TE · 1FLEX');
  assert.equal(formationLabel([]),'');
});
test('hot hand is the highest positive scorer, null when nobody scored',()=>{
  const v={a:3,b:'12.5',c:null,d:-1};
  assert.equal(hotHand(['a','b','c','d'],id=>v[id]),'b');
  assert.equal(hotHand(['c','d'],id=>v[id]),null);assert.equal(hotHand(null,()=>1),null);
});
test('markup shows the hot hand, injury badge and bench sideline',()=>{
  const html=fieldHtml({home:['1','2'],away:['3'],homeName:'A',awayName:'B',homeScore:'1',awayScore:'2',rosterPositions:slots,bench:['9'],
    token:id=>({last:'L'+id,pos:'RB',value:id==='2'?20:id==='1'?5:0,points:'x',status:id==='1'?'Q':''})});
  assert.match(html,/rv-fp-home hot" data-player="2"/);assert.doesNotMatch(html,/hot" data-player="1"/);
  assert.match(html,/rv-fp-status">Q</);assert.match(html,/class="rv-sideline"/);assert.match(html,/data-player="9"/);
});
