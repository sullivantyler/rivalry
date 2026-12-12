// The Field: hold a player and drag him around his own half of the pitch (a customization toy; nothing is saved to the league).
// Pure functions (unprojection, clamping, storage) are separate from the pointer code so `node --test` can reach them.
import {projectPoint,tokenPos} from './rv-field.js';

const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
const round=n=>Math.round(n*10)/10+0;

/** Inverse of projectPoint: stage pixels back to plane percentages. */
export function unprojectPoint({px,py,W,H,tilt=30,persp=1500,plane={l:2,r:2,t:15,b:1},origin={x:.5,y:.12}}){
  const pw=W*(1-(plane.l+plane.r)/100),ph=H*(1-(plane.t+plane.b)/100);
  const a=tilt*Math.PI/180,ox=W*origin.x,oy=H*origin.y;
  const u=py-oy,c=H*plane.t/100+ph-oy;
  const dy=persp*(u-c)/(persp*Math.cos(a)+u*Math.sin(a));
  const k=persp/(persp-dy*Math.sin(a));
  const X=ox+(px-ox)/k;
  return {x:(X-W*plane.l/100)/pw*100,y:(dy/ph+1)*100};
}

/** Keep a token on its own half, behind the line of scrimmage, and on the pitch. */
export function clampToSide(side,x,y){
  return {x:round(clamp(x,4,96)),y:round(side==='home'?clamp(y,53,98):clamp(y,2,47))};
}

const KEY='rv-field-pos';
export const posKey=(side,id)=>side+':'+id;
export function loadPositions(storage){
  try{const o=JSON.parse(storage?.getItem(KEY)||'{}');return o&&typeof o==='object'&&!Array.isArray(o)?o:{}}catch{return {}}
}
export function savePositions(storage,map){try{storage?.setItem(KEY,JSON.stringify(map))}catch{}}

if(typeof document!=='undefined'){
  const store=()=>{try{return window.localStorage}catch{return null}};
  const sideOf=t=>t.classList.contains('rv-fp-away')?'away':'home';
  const num=(cs,n,d)=>{const v=parseFloat(cs.getPropertyValue(n));return Number.isFinite(v)?v:d};
  const geometry=field=>{
    const stage=field.querySelector('.rv-field-stage'),cs=getComputedStyle(field);
    return {stage,W:stage.clientWidth,H:stage.clientHeight,tilt:num(cs,'--tilt-n',30),persp:num(cs,'--persp-n',1500),
      plane:{l:num(cs,'--pf-l',2),r:num(cs,'--pf-r',2),t:num(cs,'--pf-t',15),b:num(cs,'--pf-b',1)}};
  };
  const place=(t,g)=>{
    const q=projectPoint({...tokenPos(t,matchMedia('(max-width:700px)').matches),W:g.W,H:g.H,tilt:g.tilt,persp:g.persp,plane:g.plane});
    t.style.left=q.px.toFixed(1)+'px';t.style.top=q.py.toFixed(1)+'px';t.style.setProperty('--k',q.scale.toFixed(3));
  };
  const syncReset=field=>{
    const b=field.querySelector('.rv-field-reset');if(b)b.hidden=!field.querySelector('.rv-fp[data-moved]');
  };

  const wire=()=>document.querySelectorAll('.rv-field:not([data-drag])').forEach(field=>{
    field.dataset.drag='1';
    const saved=loadPositions(store()),g=geometry(field);
    for(const t of field.querySelectorAll('.rv-fp')){
      t.dataset.dx=t.dataset.x;t.dataset.dy=t.dataset.y;
      const s=saved[posKey(sideOf(t),t.dataset.player)];
      if(s&&Number.isFinite(s.x)&&Number.isFinite(s.y)){
        const c=clampToSide(sideOf(t),s.x,s.y);t.dataset.x=c.x;t.dataset.y=c.y;t.dataset.moved='1';
        if(g.W&&g.H)place(t,g);
      }
    }
    syncReset(field);
  });
  new MutationObserver(wire).observe(document.body,{childList:true,subtree:true});wire();

  let drag=null,swallow=false;
  const stop=()=>{if(!drag)return;clearTimeout(drag.timer);drag.t.classList.remove('dragging','holding');drag.t.closest('.rv-field')?.classList.remove('dragging');drag=null};
  const begin=()=>{
    if(!drag||drag.on)return;drag.on=true;
    try{drag.t.setPointerCapture(drag.id)}catch{}
    drag.t.classList.add('dragging');drag.field.classList.add('dragging');navigator.vibrate?.(12);
  };
  document.addEventListener('pointerdown',e=>{
    const t=e.target?.closest?.('.rv-fp');if(!t||e.button>0||drag)return;
    const field=t.closest('.rv-field'),g=geometry(field),r=g.stage.getBoundingClientRect();
    drag={t,field,id:e.pointerId,touch:e.pointerType!=='mouse',sx:e.clientX,sy:e.clientY,on:false,
      // grab offset so the token does not jump to the pointer
      ox:e.clientX-(r.left+parseFloat(t.style.left||0)),oy:e.clientY-(r.top+parseFloat(t.style.top||0))};
    if(drag.touch){t.classList.add('holding');drag.timer=setTimeout(begin,260)}
  });
  document.addEventListener('pointermove',e=>{
    if(!drag||e.pointerId!==drag.id)return;
    const moved=Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy);
    if(!drag.on){
      if(drag.touch&&moved>9){stop();return}      // a swipe, so let the page scroll
      if(!drag.touch&&moved>5)begin();
      if(!drag.on)return;
    }
    e.preventDefault();
    const g=geometry(drag.field),r=g.stage.getBoundingClientRect(),side=sideOf(drag.t);
    const p=unprojectPoint({px:e.clientX-drag.ox-r.left,py:e.clientY-drag.oy-r.top,W:g.W,H:g.H,tilt:g.tilt,persp:g.persp,plane:g.plane});
    const c=clampToSide(side,p.x,p.y);
    drag.t.dataset.x=c.x;drag.t.dataset.y=c.y;drag.t.dataset.moved='1';place(drag.t,g);
  });
  // once a touch drag is live the page must not scroll under the finger
  document.addEventListener('touchmove',e=>{if(drag?.on&&e.cancelable)e.preventDefault()},{passive:false});
  const finish=e=>{
    if(!drag||e.pointerId!==drag.id)return;
    if(drag.on&&e.type==='pointerup'){
      const t=drag.t,side=sideOf(t),map=loadPositions(store());
      map[posKey(side,t.dataset.player)]={x:+t.dataset.x,y:+t.dataset.y};savePositions(store(),map);
      t.dataset.moved='1';syncReset(drag.field);
      swallow=true;setTimeout(()=>{swallow=false},60);
    }
    stop();
  };
  document.addEventListener('pointerup',finish);document.addEventListener('pointercancel',finish);
  document.addEventListener('click',e=>{if(swallow&&e.target?.closest?.('.rv-fp')){e.stopImmediatePropagation();e.preventDefault()}},true);
  // keyboard alternative: arrow keys nudge the focused player; Escape-free, Enter still opens the profile
  document.addEventListener('keydown',e=>{
    const t=e.target?.closest?.('.rv-fp');if(!t||!e.key.startsWith('Arrow')||!e.shiftKey)return;
    e.preventDefault();
    const step=e.altKey?1:3,dx={ArrowLeft:-step,ArrowRight:step}[e.key]||0,dy={ArrowUp:-step,ArrowDown:step}[e.key]||0;
    const side=sideOf(t),cur=tokenPos(t,matchMedia('(max-width:700px)').matches),c=clampToSide(side,cur.x+dx,cur.y+dy);
    t.dataset.x=c.x;t.dataset.y=c.y;t.dataset.moved='1';place(t,geometry(t.closest('.rv-field')));
    const map=loadPositions(store());map[posKey(side,t.dataset.player)]={x:c.x,y:c.y};savePositions(store(),map);syncReset(t.closest('.rv-field'));
  });
  document.addEventListener('dragstart',e=>{if(e.target?.closest?.('.rv-fp'))e.preventDefault()});
  document.addEventListener('contextmenu',e=>{if(drag?.on||e.target?.closest?.('.rv-fp.holding'))e.preventDefault()});

  document.addEventListener('click',e=>{
    const b=e.target?.closest?.('.rv-field-reset');if(!b)return;
    const field=b.closest('.rv-field'),g=geometry(field),map=loadPositions(store());
    for(const t of field.querySelectorAll('.rv-fp[data-moved]')){
      delete map[posKey(sideOf(t),t.dataset.player)];delete t.dataset.moved;place(t,g);
    }
    savePositions(store(),map);syncReset(field);
  });
}
