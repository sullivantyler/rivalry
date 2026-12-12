import test from 'node:test';
import assert from 'node:assert/strict';
import {fieldLayout,slotKind,yardLines,fieldHtml} from '../dist/rv-field.js';

const slots=['QB','RB','RB','WR','WR','WR','TE','FLEX','K','DEF','BN','BN'];
const ids=['1','2','3','4','5','6','7','8','9','10'];

test('slot kinds: known slots stay, flex variants collapse, unknown falls back to FLEX',()=>{
  assert.equal(slotKind('QB'),'QB');assert.equal(slotKind('WRRB_FLEX'),'FLEX');assert.equal(slotKind('SUPER_FLEX'),'SUPER_FLEX');
  assert.equal(slotKind('DST'),'DEF');assert.equal(slotKind('PK'),'K');assert.equal(slotKind('???'),'FLEX');
});
test('home lineup stands below the line of scrimmage, away lineup above it, same x so receivers face each other',()=>{
  const home=fieldLayout(ids,slots,'home'),away=fieldLayout(ids,slots,'away');
  assert.equal(home.length,10);
  assert.ok(home.every(p=>p.y>=54&&p.y<=100),'home is in the lower half');
  assert.ok(away.every(p=>p.y<=46&&p.y>=0),'away is in the upper half');
  home.forEach((p,i)=>{assert.equal(p.id,away[i].id);assert.equal(p.x,away[i].x)});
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

import {readFileSync} from 'node:fs';
test('the pitch never moves with the pointer, so tokens stay where the tap lands',()=>{
  const js=readFileSync(new URL('../dist/rv-field.js',import.meta.url),'utf8');
  assert.doesNotMatch(js,/pointermove|--tilt-[xy]/);
});

import {projectPoint} from '../dist/rv-field.js';
test('projection: the pivot edge is unscaled, far points shrink toward the vanishing point, left and right mirror',()=>{
  const W=1000,H=700,base={W,H,tilt:30,persp:1500},near=projectPoint({...base,x:50,y:100}),far=projectPoint({...base,x:50,y:0});
  assert.ok(Math.abs(near.px-500)<1e-6);assert.ok(Math.abs(near.scale-1)<1e-9);
  assert.ok(far.scale<1&&far.py<near.py);
  const l=projectPoint({...base,x:10,y:40}),r=projectPoint({...base,x:90,y:40});
  assert.ok(Math.abs((l.px+r.px)/2-500)<1e-6);assert.ok(Math.abs(l.py-r.py)<1e-9);
  const flat=projectPoint({...base,tilt:0,x:0,y:0});assert.ok(Math.abs(flat.scale-1)<1e-9);assert.ok(Math.abs(flat.px-20)<1e-6);
});

test('token transform is pinned against the global :active press rule (regression: release missed the token)',()=>{
  const css=readFileSync(new URL('../dist/rv-field.css',import.meta.url),'utf8');
  assert.match(css,/\.rv-fp:active[^{]*\{transform:translate\(-50%,-78%\) scale\(var\(--k,1\)\)!important\}/);
});

test('compact flag adds the compact class; Home no longer renders the field',()=>{
  const html=fieldHtml({home:['1'],away:['2'],homeName:'A',awayName:'B',homeScore:'1',awayScore:'2',rosterPositions:slots,compact:true,token:()=>({})});
  assert.match(html,/class="rv-field compact"/);
  assert.doesNotMatch(readFileSync(new URL('../dist/rivalry-home.js',import.meta.url),'utf8'),/rv-field|fieldHtml/);
});

import {unprojectPoint,clampToSide,loadPositions,savePositions,posKey} from '../dist/rv-field-drag.js';
test('unprojection inverts projection, so a dragged token lands where the pointer is',()=>{
  const base={W:1000,H:700,tilt:30,persp:1500};
  for(const [x,y] of [[10,60],[50,100],[88,75],[30,98]]){
    const q=projectPoint({...base,x,y}),b=unprojectPoint({...base,px:q.px,py:q.py});
    assert.ok(Math.abs(b.x-x)<1e-6&&Math.abs(b.y-y)<1e-6,`${x},${y} -> ${b.x},${b.y}`);
  }
});
test('dragging is clamped to the player\'s own half, behind the line of scrimmage',()=>{
  assert.equal(clampToSide('home',50,20).y,53);assert.equal(clampToSide('home',-9,120).y,98);assert.equal(clampToSide('home',-9,120).x,4);
  assert.equal(clampToSide('away',50,80).y,47);assert.equal(clampToSide('away',120,-5).y,2);assert.equal(clampToSide('away',120,-5).x,96);
});
test('saved positions survive junk storage',()=>{
  const mem=()=>{let v;return {getItem:()=>v,setItem:(k,s)=>{v=s}}};
  const s=mem();savePositions(s,{[posKey('home','7')]:{x:20,y:70}});
  assert.deepEqual(loadPositions(s),{'home:7':{x:20,y:70}});
  assert.deepEqual(loadPositions({getItem:()=>'not json'}),{});assert.deepEqual(loadPositions({getItem:()=>'[1]'}),{});assert.deepEqual(loadPositions(null),{});
});

test('phone layout: every token carries phone coordinates, receivers still face off, columns stay 20+ apart within a row',()=>{
  const home=fieldLayout(ids,slots,'home',true),away=fieldLayout(ids,slots,'away',true);
  home.forEach((p,i)=>assert.equal(p.x,away[i].x));
  assert.ok(home.every(p=>p.y>=54&&p.y<=100)&&away.every(p=>p.y<=46));
  const rows={};for(const p of home)(rows[p.y]??=[]).push(p.x);
  for(const xs of Object.values(rows)){xs.sort((a,b)=>a-b);xs.forEach((x,i)=>i&&assert.ok(x-xs[i-1]>=20,'row '+xs))}
  const html=fieldHtml({home:['1'],away:['2'],homeName:'A',awayName:'B',homeScore:'1',awayScore:'2',rosterPositions:slots,token:()=>({})});
  assert.match(html,/data-mx="[\d.]+" data-my="[\d.]+"/);
});
