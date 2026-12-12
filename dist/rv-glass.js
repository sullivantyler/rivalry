/* Liquid Glass specular: the highlight on the sidebar and its items follows the pointer.
   Pure maths in specularPos (tested); DOM wiring below does nothing under reduced motion or on touch. */
export function specularPos(rect,x,y){
  if(!rect||!rect.width||!rect.height)return {x:50,y:0};
  const clamp=v=>Math.max(0,Math.min(100,v));
  return {x:Math.round(clamp((x-rect.left)/rect.width*100)*10)/10,y:Math.round(clamp((y-rect.top)/rect.height*100)*10)/10};
}
export function wireGlass(root=globalThis.document){
  if(!root||!globalThis.matchMedia)return;
  if(globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches||globalThis.matchMedia('(pointer: coarse)').matches)return;
  let frame=0,last=null;
  const paint=()=>{
    frame=0;const e=last;if(!e)return;
    const sidebar=root.querySelector('.premium-sidebar');if(!sidebar)return;
    const sp=specularPos(sidebar.getBoundingClientRect(),e.clientX,e.clientY);
    sidebar.style.setProperty('--mx',sp.x+'%');sidebar.style.setProperty('--my',sp.y+'%');
    const item=e.target&&e.target.closest&&e.target.closest('.premium-nav-group button');
    if(item){const ip=specularPos(item.getBoundingClientRect(),e.clientX,e.clientY);item.style.setProperty('--mx',ip.x+'%');item.style.setProperty('--my',ip.y+'%');}
  };
  root.addEventListener('pointermove',e=>{
    if(!e.target||!e.target.closest||!e.target.closest('.premium-sidebar'))return;
    last=e;if(!frame)frame=requestAnimationFrame(paint);
  },{passive:true});
}
if(typeof document!=='undefined')wireGlass();
