// Chrome behaviours: accent themes, and the phone large-title collapse (the brand in the top bar becomes the page title
// once the page hero scrolls away). Pure helpers are exported for node --test; DOM wiring is guarded.
export const THEMES=['azure','mint','gold'];
export const normalizeTheme=v=>THEMES.includes(String(v||'').toLowerCase())?String(v).toLowerCase():'azure';
export const cleanTitle=t=>String(t||'').replace(/\s+/g,' ').trim().replace(/[.。]+$/,'').slice(0,28);

if(typeof document!=='undefined'){
  const root=document.documentElement;
  const read=()=>{try{return new URLSearchParams(location.search).get('theme')||localStorage.getItem('rv-theme')}catch{return null}};
  const apply=t=>{root.dataset.rvTheme=normalizeTheme(t)};
  apply(read());

  const mountThemePicker=()=>{
    const foot=document.querySelector('.premium-app main footer');
    if(!foot||foot.querySelector('.rv-theme'))return;
    const cur=normalizeTheme(root.dataset.rvTheme);
    const box=document.createElement('span');box.className='rv-theme';box.setAttribute('role','group');box.setAttribute('aria-label','Accent colour');
    box.innerHTML='<small>Accent</small>'+THEMES.map(t=>`<button type="button" data-rv-theme="${t}" aria-pressed="${t===cur}" aria-label="${t}"><i></i></button>`).join('');
    foot.append(box);
  };
  document.addEventListener('click',e=>{
    const b=e.target?.closest?.('[data-rv-theme]');if(!b)return;
    const t=normalizeTheme(b.dataset.rvTheme);apply(t);try{localStorage.setItem('rv-theme',t)}catch{}
    document.querySelectorAll('button[data-rv-theme]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.rvTheme===t)));
  });

  let io=null,brandText=null;
  const watchTitle=()=>{
    const bar=document.querySelector('.premium-mobile-logo');
    const h=document.querySelector('.premium-app .screen .rv-lh h1, .premium-app .screen .rv-home-head h1, .premium-app .screen h1');
    io?.disconnect();io=null;
    if(!bar||!h||typeof IntersectionObserver!=='function')return;
    brandText??=bar.textContent;
    io=new IntersectionObserver(([entry])=>{
      const collapsed=!entry.isIntersecting&&entry.boundingClientRect.top<0;
      bar.textContent=collapsed?(cleanTitle(h.textContent)||brandText):brandText;
      bar.toggleAttribute('data-collapsed',collapsed);
    },{rootMargin:'-70px 0px 0px 0px'});
    io.observe(h);
  };
  let queued=false;
  new MutationObserver(()=>{if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;mountThemePicker();watchTitle()})}).observe(document.getElementById('app')||document.body,{childList:true,subtree:true});
}
