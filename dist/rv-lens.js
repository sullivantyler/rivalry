/* Liquid Glass refraction for the sidebar (Chromium only).
   A displacement map for the sidebar's exact rounded rectangle is painted on a canvas and fed to
   feDisplacementMap through backdrop-filter:url(#rv-lens-sb), so whatever sits behind the glass bends
   along the rim and stays flat in the middle. Pure maths is exported and tested; the DOM wiring
   does nothing in other engines, under reduced motion/transparency, or on small screens. */

/* signed distance from (x,y) to the edge of a w×h rounded rect: positive inside */
export function roundRectSdf(x,y,w,h,r){
  const cx=Math.abs(x-w/2)-(w/2-r),cy=Math.abs(y-h/2)-(h/2-r);
  const ox=Math.max(cx,0),oy=Math.max(cy,0);
  return r-(Math.hypot(ox,oy)+Math.min(Math.max(cx,cy),0));
}

/* RGBA bytes of a displacement map: neutral (128,128) in the middle, the pixel samples from
   further inside along the inward normal across the bezel, strongest at the very edge. */
export function lensMapData(w,h,radius,bezel,power=2){
  const out=new Uint8ClampedArray(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const px=x+.5,py=y+.5,d=roundRectSdf(px,py,w,h,radius);
    let dx=0,dy=0;
    if(d<bezel){
      const e=.75;
      let gx=roundRectSdf(px+e,py,w,h,radius)-roundRectSdf(px-e,py,w,h,radius);
      let gy=roundRectSdf(px,py+e,w,h,radius)-roundRectSdf(px,py-e,w,h,radius);
      const len=Math.hypot(gx,gy)||1;gx/=len;gy/=len;          /* gradient of sdf points inward */
      const t=Math.max(0,Math.min(1,1-d/bezel)),mag=Math.pow(t,power);
      dx=gx*mag;dy=gy*mag;
    }
    const i=(y*w+x)*4;
    out[i]=Math.round(128+dx*127);out[i+1]=Math.round(128+dy*127);out[i+2]=128;out[i+3]=255;
  }
  return out;
}

export function isChromium(nav=globalThis.navigator){
  if(!nav)return false;
  const brands=nav.userAgentData&&nav.userAgentData.brands;
  if(brands&&brands.length)return brands.some(b=>/Chromium/i.test(b.brand));
  return /Chrome\//.test(nav.userAgent||'')&&!/CriOS|FxiOS/.test(nav.userAgent||'');
}

const SVG_NS='http://www.w3.org/2000/svg';
export function wireLens(doc=globalThis.document){
  if(!doc||!globalThis.matchMedia||!isChromium())return;
  const mq=q=>globalThis.matchMedia(q).matches;
  if(mq('(prefers-reduced-transparency: reduce)')||mq('(prefers-reduced-motion: reduce)'))return;
  let svg=null,img=null,disp=null,filter=null,key='';
  const build=()=>{
    if(mq('(max-width: 700px)'))return doc.documentElement.classList.remove('rv-lens');
    const sb=doc.querySelector('.premium-sidebar');if(!sb)return;
    const rect=sb.getBoundingClientRect();
    const w=Math.round(rect.width),h=Math.round(rect.height);
    if(w<40||h<40)return;
    const radius=Math.min(30,Math.floor(Math.min(w,h)/2)),bezel=Math.min(34,Math.floor(w/2.6));
    const k=w+'x'+h;if(k===key)return;key=k;
    const canvas=doc.createElement('canvas');canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext('2d');if(!ctx)return;
    const data=lensMapData(w,h,radius,bezel);
    const image=ctx.createImageData(w,h);image.data.set(data);ctx.putImageData(image,0,0);
    if(!svg){
      svg=doc.createElementNS(SVG_NS,'svg');svg.setAttribute('width','0');svg.setAttribute('height','0');
      svg.setAttribute('aria-hidden','true');svg.style.cssText='position:absolute;width:0;height:0;pointer-events:none';
      filter=doc.createElementNS(SVG_NS,'filter');filter.setAttribute('id','rv-lens-sb');
      filter.setAttribute('filterUnits','userSpaceOnUse');filter.setAttribute('color-interpolation-filters','sRGB');
      img=doc.createElementNS(SVG_NS,'feImage');img.setAttribute('result','map');img.setAttribute('preserveAspectRatio','none');
      disp=doc.createElementNS(SVG_NS,'feDisplacementMap');
      disp.setAttribute('in','SourceGraphic');disp.setAttribute('in2','map');
      disp.setAttribute('xChannelSelector','R');disp.setAttribute('yChannelSelector','G');
      filter.append(img,disp);svg.append(filter);doc.body.append(svg);
    }
    for(const a of ['x','y'])filter.setAttribute(a,'0');
    filter.setAttribute('width',w);filter.setAttribute('height',h);
    img.setAttribute('x','0');img.setAttribute('y','0');img.setAttribute('width',w);img.setAttribute('height',h);
    img.setAttribute('href',canvas.toDataURL('image/png'));
    disp.setAttribute('scale',String(Math.round(bezel*1.55)));
    doc.documentElement.classList.add('rv-lens');
  };
  let pending=0;
  const schedule=()=>{if(!pending)pending=requestAnimationFrame(()=>{pending=0;build()})};
  new MutationObserver(schedule).observe(doc.getElementById('app')||doc.body,{childList:true});
  if(globalThis.ResizeObserver)new ResizeObserver(schedule).observe(doc.documentElement);
  globalThis.addEventListener('resize',schedule);
  schedule();
}
if(typeof document!=='undefined')wireLens();
