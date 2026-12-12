// The Field: both lineups on one pitch, facing each other across the line of scrimmage.
// Pure functions (layout, markup) are separate from the pointer-tilt DOM code so `node --test` can reach them.

// Where each slot type stands on its own half. x: 0 (left) to 100 (right). d: depth behind the line, 0 to 100.
const TEMPLATES={
  QB:[[50,50]],
  RB:[[34,86],[66,86],[50,96]],
  WR:[[8,21],[92,21],[22,30],[78,30]],
  TE:[[72,21],[28,21]],
  FLEX:[[85,46],[15,46],[50,70]],
  SUPER_FLEX:[[15,50]],
  K:[[92,98]],
  DEF:[[8,98]],
};
// Phone: a four-column staggered grid so labels clear each other on a 390px pitch. Same x on both sides, so receivers still face off.
const PHONE={
  QB:[[50,38]],
  RB:[[37,66],[63,66],[50,94]],
  WR:[[12,10],[88,10],[25,38],[75,38]],
  TE:[[37,10],[63,10]],
  FLEX:[[88,66],[12,66],[50,94]],
  SUPER_FLEX:[[50,94]],
  K:[[75,94]],
  DEF:[[25,94]],
};
const ALIAS={W:'FLEX',R:'FLEX',T:'FLEX',WRT:'FLEX',REC_FLEX:'FLEX',WR_RB_TE:'FLEX',WR_RB:'FLEX',WR_TE:'FLEX',RB_WR:'FLEX',SUPER_FLEX:'SUPER_FLEX',SFLX:'SUPER_FLEX',DST:'DEF',DL:'DEF',LB:'DEF',DB:'DEF',PK:'K'};
export const slotKind=slot=>{const s=String(slot||'').toUpperCase().replace(/[^A-Z_]/g,'');return TEMPLATES[s]?s:ALIAS[s]||'FLEX'};

/** Place a lineup. side 'home' stands in the lower half facing up, 'away' in the upper half facing down.
 *  Both sides use the same x, so every receiver lines up head-on against the opposing receiver.
 *  Returns [{id, slot, kind, x, y}] where x and y are percentages of the whole pitch. Same order as starters. */
export function fieldLayout(starters,rosterPositions,side='home',phone=false){
  const slots=(rosterPositions||[]).filter(s=>s!=='BN'&&s!=='IR'&&s!=='TAXI');
  const used={};
  return (starters||[]).map((id,index)=>{
    const slot=slots[index]||'FLEX',kind=slotKind(slot),list=(phone?PHONE:TEMPLATES)[kind];
    const n=used[kind]=(used[kind]??-1)+1,[x,d]=list[n%list.length];
    const y=side==='home'?54+d*.42:46-d*.42;
    return {id:String(id),slot,kind,x:round(x),y:round(y)};
  });
}
export function formationLabel(layout){
  const n=k=>layout.filter(p=>p.kind===k).length,flex=layout.filter(p=>p.kind==='FLEX'||p.kind==='SUPER_FLEX').length;
  return [n('RB')&&n('RB')+'RB',n('WR')&&n('WR')+'WR',n('TE')&&n('TE')+'TE',flex&&flex+'FLEX'].filter(Boolean).join(' · ');
}
/** The id with the highest numeric value on a side, or null when nobody has scored. */
export function hotHand(ids,valueOf){
  let best=null,top=0;
  for(const id of ids||[]){const v=Number(valueOf(id));if(Number.isFinite(v)&&v>top){top=v;best=String(id)}}
  return best;
}
/** Where a token stands now: where the user put it, else the default for this screen size. */
export function tokenPos(t,phone){
  const d=t.dataset,pick=(x,y)=>({x:parseFloat(x),y:parseFloat(y)});
  if(d.moved)return pick(d.x,d.y);
  return phone&&d.mx!=null?pick(d.mx,d.my):pick(d.dx??d.x,d.dy??d.y);
}
const round=n=>Math.round(n*10)/10+0;

/** The pitch markings for a 100-yard field seen end to end: yard lines every 10, hash marks, mowing stripes. */
export function yardLines(){
  return [10,20,30,40,50,60,70,80,90].map(n=>({n,label:String(n<=50?n:100-n),y:round(8+n*.84)}));
}

const esc=s=>String(s??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));

/** token(id) -> {name,last,pos,team,color,photo,alt,points,note,status}. Everything else is layout. */
export function fieldHtml({home,away,homeName,awayName,homeScore,awayScore,caption,rosterPositions,token,homeShare,bench,compact}){
  const hot={home:hotHand(home,id=>token(id)?.value),away:hotHand(away,id=>token(id)?.value)};
  const place=(starters,side)=>{const ph=fieldLayout(starters,rosterPositions,side,true);return fieldLayout(starters,rosterPositions,side).map((p,i)=>{
    const t=token(p.id)||{};
    const face=t.photo?`<img src="${esc(t.photo)}"${t.alt?` data-alt="${esc(t.alt)}"`:''} alt="" loading="lazy" onerror="if(this.dataset.alt&&!this.dataset.tried){this.dataset.tried=1;this.src=this.dataset.alt}else this.remove()">`:'';
    return `<button class="rv-fp rv-fp-${side}${hot[side]===p.id?' hot':''}" data-player="${esc(p.id)}" data-x="${p.x}" data-y="${p.y}" data-mx="${ph[i].x}" data-my="${ph[i].y}" style="--team:${esc(t.color||'#3c536a')}" aria-label="${esc(t.name||'Player')}, ${esc(p.slot)}, ${esc(t.points||'no score')}"><span class="rv-fp-face">${t.logo?`<img class="rv-fp-logo" src="${esc(t.logo)}" alt="" loading="lazy" onerror="this.remove()">`:''}${face}</span>${t.status?`<em class="rv-fp-status">${esc(t.status)}</em>`:''}<span class="rv-fp-tag"><i>${esc(t.pos||p.slot)}</i>${esc(t.last||'')}</span><span class="rv-fp-pts">${esc(t.points??'—')}</span></button>`;
  }).join('')};
  const lines=yardLines().map(l=>`<i class="rv-yl${l.n===50?' mid':''}" style="--y:${l.y}%"><b>${l.label}</b><b>${l.label}</b></i>`).join('');
  const side=ids=>!ids?.length?'':`<div class="rv-sideline" aria-label="Bench"><span>Bench</span>${ids.map(id=>{const t=token(id)||{};return `<button data-player="${esc(id)}" style="--team:${esc(t.color||'#3c536a')}" aria-label="${esc(t.name||'Player')}, bench"><i>${esc((t.last||'?').slice(0,2).toUpperCase())}${t.photo?`<img src="${esc(t.photo)}" alt="" loading="lazy" onerror="this.remove()">`:''}</i><b>${esc(t.last||'')}</b><em>${esc(t.points??'—')}</em></button>`}).join('')}</div>`;
  const share=Number.isFinite(homeShare)?Math.max(4,Math.min(96,homeShare)):50;
  return `<section class="rv-field${compact?' compact':''}" aria-label="Both lineups on the field" aria-description="Drag a player, or press Shift and an arrow key, to rearrange your side. Enter opens the profile."><div class="rv-field-hud"><div class="rv-hud-side"><span>${esc(homeName)}</span><b>${esc(homeScore)}</b></div><div class="rv-hud-mid"><i style="--share:${share}%"></i><small>${esc(caption||'')}${formationLabel(fieldLayout(home,rosterPositions,'home'))?` · ${esc(formationLabel(fieldLayout(home,rosterPositions,'home')))}`:''}</small></div><div class="rv-hud-side away"><b>${esc(awayScore)}</b><span>${esc(awayName)}</span></div></div><div class="rv-field-stage"><div class="rv-pitch" aria-hidden="true"><i class="rv-ez rv-ez-away"><b>${esc(awayName)}</b></i><i class="rv-ez rv-ez-home"><b>${esc(homeName)}</b></i>${lines}<i class="rv-los"></i></div><div class="rv-roster-plane">${place(away,'away')}${place(home,'home')}</div><button type="button" class="rv-field-reset" hidden>Reset lineup</button></div>${side(bench)}</section>`;
}

/** Project a point on the tilted pitch to flat stage pixels, mirroring the CSS (rotateX about the bottom edge, then perspective).
 *  x, y are percentages of the plane (0 left/far, 100 right/near). Returns {px, py, scale} in stage pixels; scale is the perspective factor. */
export function projectPoint({x,y,W,H,tilt=30,persp=1500,plane={l:2,r:2,t:15,b:1},origin={x:.5,y:.12}}){
  const pw=W*(1-(plane.l+plane.r)/100),ph=H*(1-(plane.t+plane.b)/100);
  const a=tilt*Math.PI/180,dx=x/100*pw-pw/2,dy=y/100*ph-ph;
  const X=W*plane.l/100+pw/2+dx,Y=H*plane.t/100+ph+dy*Math.cos(a),Z=dy*Math.sin(a);
  const k=persp/(persp-Z),ox=W*origin.x,oy=H*origin.y;
  return {px:ox+(X-ox)*k,py:oy+(Y-oy)*k,scale:k};
}

if(typeof document!=='undefined'){
  document.addEventListener('pointerdown',e=>{if(e.target?.closest?.('.rv-fp'))navigator.vibrate?.(8)},{passive:true});
  // Place tokens on the flat overlay. The pitch is 3D for looks; tokens are flat so taps always land on them.
  const num=(cs,name,d)=>{const v=parseFloat(cs.getPropertyValue(name));return Number.isFinite(v)?v:d};
  const layout=field=>{
    const stage=field.querySelector('.rv-field-stage');if(!stage)return;
    const W=stage.clientWidth,H=stage.clientHeight;if(!W||!H)return;
    const cs=getComputedStyle(field),plane={l:num(cs,'--pf-l',2),r:num(cs,'--pf-r',2),t:num(cs,'--pf-t',15),b:num(cs,'--pf-b',1)};
    const tilt=num(cs,'--tilt-n',30),persp=num(cs,'--persp-n',1500);
    for(const t of stage.querySelectorAll('.rv-fp')){
      const q=projectPoint({...tokenPos(t,matchMedia('(max-width:700px)').matches),W,H,tilt,persp,plane});
      t.style.left=q.px.toFixed(1)+'px';t.style.top=q.py.toFixed(1)+'px';t.style.setProperty('--k',q.scale.toFixed(3));
    }
    field.classList.add('laid');
  };
  const ro=typeof ResizeObserver==='function'?new ResizeObserver(es=>es.forEach(e=>layout(e.target.closest('.rv-field')))):null;
  const wire=()=>document.querySelectorAll('.rv-field:not([data-wired])').forEach(f=>{f.dataset.wired='1';const st=f.querySelector('.rv-field-stage');layout(f);ro?.observe(st)});
  new MutationObserver(()=>wire()).observe(document.body,{childList:true,subtree:true});wire();
}
