// The Field: both lineups on one pitch, facing each other across the line of scrimmage.
// Pure functions (layout, markup) are separate from the pointer-tilt DOM code so `node --test` can reach them.

// Where each slot type stands on its own half. x: 0 (left) to 100 (right). d: depth behind the line, 0 to 100.
const TEMPLATES={
  QB:[[50,50]],
  RB:[[34,86],[66,86],[50,96]],
  WR:[[8,6],[92,6],[22,18],[78,18]],
  TE:[[72,14],[28,14]],
  FLEX:[[85,46],[15,46],[50,70]],
  SUPER_FLEX:[[15,50]],
  K:[[92,98]],
  DEF:[[8,98]],
};
const ALIAS={W:'FLEX',R:'FLEX',T:'FLEX',WRT:'FLEX',REC_FLEX:'FLEX',WR_RB_TE:'FLEX',WR_RB:'FLEX',WR_TE:'FLEX',RB_WR:'FLEX',SUPER_FLEX:'SUPER_FLEX',SFLX:'SUPER_FLEX',DST:'DEF',DL:'DEF',LB:'DEF',DB:'DEF',PK:'K'};
export const slotKind=slot=>{const s=String(slot||'').toUpperCase().replace(/[^A-Z_]/g,'');return TEMPLATES[s]?s:ALIAS[s]||'FLEX'};

/** Place a lineup. side 'home' stands in the lower half facing up, 'away' in the upper half facing down.
 *  Returns [{id, slot, kind, x, y}] where x and y are percentages of the whole pitch. Same order as starters. */
export function fieldLayout(starters,rosterPositions,side='home'){
  const slots=(rosterPositions||[]).filter(s=>s!=='BN'&&s!=='IR'&&s!=='TAXI');
  const used={};
  return (starters||[]).map((id,index)=>{
    const slot=slots[index]||'FLEX',kind=slotKind(slot),list=TEMPLATES[kind];
    const n=used[kind]=(used[kind]??-1)+1,[x,d]=list[n%list.length];
    const y=side==='home'?54+d*.42:46-d*.42;
    return {id:String(id),slot,kind,x:round(side==='home'?x:100-x),y:round(y)};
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
const round=n=>Math.round(n*10)/10+0;

/** The pitch markings for a 100-yard field seen end to end: yard lines every 10, hash marks, mowing stripes. */
export function yardLines(){
  return [10,20,30,40,50,60,70,80,90].map(n=>({n,label:String(n<=50?n:100-n),y:round(8+n*.84)}));
}

const esc=s=>String(s??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));

/** token(id) -> {name,last,pos,team,color,photo,alt,points,note,status}. Everything else is layout. */
export function fieldHtml({home,away,homeName,awayName,homeScore,awayScore,caption,rosterPositions,token,homeShare,bench}){
  const hot={home:hotHand(home,id=>token(id)?.value),away:hotHand(away,id=>token(id)?.value)};
  const place=(starters,side)=>fieldLayout(starters,rosterPositions,side).map(p=>{
    const t=token(p.id)||{};
    const face=t.photo?`<img src="${esc(t.photo)}"${t.alt?` data-alt="${esc(t.alt)}"`:''} alt="" loading="lazy" onerror="if(this.dataset.alt&&!this.dataset.tried){this.dataset.tried=1;this.src=this.dataset.alt}else this.remove()">`:'';
    return `<button class="rv-fp rv-fp-${side}${hot[side]===p.id?' hot':''}" data-player="${esc(p.id)}" style="--x:${p.x}%;--y:${p.y}%;--team:${esc(t.color||'#3c536a')}" aria-label="${esc(t.name||'Player')}, ${esc(p.slot)}, ${esc(t.points||'no score')}"><span class="rv-fp-face"><b>${esc((t.last||'?').slice(0,2).toUpperCase())}</b>${face}</span>${t.status?`<em class="rv-fp-status">${esc(t.status)}</em>`:''}<span class="rv-fp-tag"><i>${esc(t.pos||p.slot)}</i>${esc(t.last||'')}</span><span class="rv-fp-pts">${esc(t.points??'—')}</span></button>`;
  }).join('');
  const lines=yardLines().map(l=>`<i class="rv-yl${l.n===50?' mid':''}" style="--y:${l.y}%"><b>${l.label}</b><b>${l.label}</b></i>`).join('');
  const side=ids=>!ids?.length?'':`<div class="rv-sideline" aria-label="Bench"><span>Bench</span>${ids.map(id=>{const t=token(id)||{};return `<button data-player="${esc(id)}" style="--team:${esc(t.color||'#3c536a')}" aria-label="${esc(t.name||'Player')}, bench"><i>${esc((t.last||'?').slice(0,2).toUpperCase())}${t.photo?`<img src="${esc(t.photo)}" alt="" loading="lazy" onerror="this.remove()">`:''}</i><b>${esc(t.last||'')}</b><em>${esc(t.points??'—')}</em></button>`}).join('')}</div>`;
  const share=Number.isFinite(homeShare)?Math.max(4,Math.min(96,homeShare)):50;
  return `<section class="rv-field" aria-label="Both lineups on the field"><div class="rv-field-hud"><div class="rv-hud-side"><span>${esc(homeName)}</span><b>${esc(homeScore)}</b></div><div class="rv-hud-mid"><i style="--share:${share}%"></i><small>${esc(caption||'')}${formationLabel(fieldLayout(home,rosterPositions,'home'))?` · ${esc(formationLabel(fieldLayout(home,rosterPositions,'home')))}`:''}</small></div><div class="rv-hud-side away"><b>${esc(awayScore)}</b><span>${esc(awayName)}</span></div></div><div class="rv-field-stage"><div class="rv-pitch" aria-hidden="true"><i class="rv-ez rv-ez-away"><b>${esc(awayName)}</b></i><i class="rv-ez rv-ez-home"><b>${esc(homeName)}</b></i>${lines}<i class="rv-los"></i></div><div class="rv-roster-plane">${place(away,'away')}${place(home,'home')}</div></div>${side(bench)}</section>`;
}

/** Pointer tilt: the pitch leans a few degrees toward the pointer. Off for reduced motion and touch. */
export function tiltFor(rect,x,y,max=3.2){
  if(!rect||!rect.width||!rect.height)return {rx:0,ry:0};
  const nx=Math.max(-1,Math.min(1,((x-rect.left)/rect.width)*2-1)),ny=Math.max(-1,Math.min(1,((y-rect.top)/rect.height)*2-1));
  return {rx:round(-ny*max),ry:round(nx*max)};
}
if(typeof document!=='undefined'&&typeof matchMedia==='function'){
  const calm=matchMedia('(prefers-reduced-motion: reduce)'),fine=matchMedia('(hover:hover) and (pointer:fine)');
  document.addEventListener('pointermove',e=>{
    if(calm.matches||!fine.matches)return;
    const stage=e.target?.closest?.('.rv-field-stage');if(!stage)return;
    const t=tiltFor(stage.getBoundingClientRect(),e.clientX,e.clientY);
    stage.style.setProperty('--tilt-x',t.rx+'deg');stage.style.setProperty('--tilt-y',t.ry+'deg');
  },{passive:true});
  document.addEventListener('pointerdown',e=>{if(e.target?.closest?.('.rv-fp'))navigator.vibrate?.(8)},{passive:true});
  document.addEventListener('pointerout',e=>{const s=e.target?.closest?.('.rv-field-stage');if(s&&!s.contains(e.relatedTarget)){s.style.removeProperty('--tilt-x');s.style.removeProperty('--tilt-y')}},{passive:true});
}
