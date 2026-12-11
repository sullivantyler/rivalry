import {roofLabel} from './venue.js';
const safe = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number = (value, digits=0) => Number.isFinite(value) ? Number(value).toFixed(digits) : '—';
const has = value => typeof value==='number' && Number.isFinite(value);

// Open-Meteo publishes WMO weather codes; unmapped codes stay unknown.
export function weatherCondition(code) {
  if(!has(code))return null;
  if(code===0||code===1)return {icon:'sun',label:code===0?'Clear skies':'Mostly clear'};
  if(code===2)return {icon:'cloud-sun',label:'Partly cloudy'};
  if(code===3)return {icon:'cloud',label:'Overcast'};
  if(code===45||code===48)return {icon:'cloud-fog',label:'Fog'};
  if(code===56||code===57)return {icon:'cloud-rain',label:'Freezing drizzle'};
  if(code===66||code===67)return {icon:'cloud-rain',label:'Freezing rain'};
  if([51,53,55,61,63,65,80,81,82].includes(code))return {icon:'cloud-rain',label:code>=51&&code<=55?'Drizzle':'Rain'};
  if([71,73,75,77,85,86].includes(code))return {icon:'cloud-snow',label:'Snow'};
  if([95,96,97,99].includes(code))return {icon:'cloud-lightning',label:'Thunderstorms'};
  return null;
}

// A compact, Lucide-style stroke set drawn inline so no icon CDN is required.
const paths={
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/>',
  'cloud-sun':'<path d="M12 2v2m6.36.64-1.42 1.42M20 12h2M4 12H2m2.64-7.36 1.42 1.42"/><path d="M7 15a5 5 0 0 1 9.6-1.9A3.5 3.5 0 1 1 17.5 20H7a3 3 0 0 1 0-6Z"/>',
  cloud:'<path d="M20 16.6A4.4 4.4 0 0 0 17 9a6 6 0 0 0-11.4 2A4.5 4.5 0 0 0 7 20h10a4 4 0 0 0 3-3.4Z"/>',
  'cloud-fog':'<path d="M20 14a4 4 0 0 0-4-4 6 6 0 0 0-11.5 2M3 17h18M5 21h14"/>',
  'cloud-rain':'<path d="M20 15a4 4 0 0 0-4-4 6 6 0 0 0-11.5 2A3.5 3.5 0 0 0 7 19h10a4 4 0 0 0 3-4ZM8 21l-1 2m6-2-1 2m6-2-1 2"/>',
  'cloud-snow':'<path d="M20 14a4 4 0 0 0-4-4 6 6 0 0 0-11.5 2A3.5 3.5 0 0 0 7 18h10a4 4 0 0 0 3-4ZM8 21h.01M13 22h.01M18 21h.01"/>',
  'cloud-lightning':'<path d="M20 14a4 4 0 0 0-4-4 6 6 0 0 0-11.5 2A3.5 3.5 0 0 0 7 18h10a4 4 0 0 0 3-4ZM13 17l-2 4h3l-1 3"/>',
  wind:'<path d="M3 8h11a2 2 0 1 0-2-2M2 12h17a2 2 0 1 1-2 2M4 16h8a2 2 0 1 1-2 2"/>'
};
export const weatherIcon = (name) => paths[name] ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths[name]+'</svg>' : '';

export function weatherInsight(readings) {
  if(Array.isArray(readings)) {
    if(!readings.length)return 'Weather impact cannot be assessed from the available conditions.';
    const groups=[['thunderstorms',h=>[95,96,97,99].includes(h.code)],['freezing drizzle',h=>[56,57].includes(h.code)],['freezing rain',h=>[66,67].includes(h.code)],['snow',h=>[71,73,75,77,85,86].includes(h.code)],['heavy precipitation',h=>has(h.precipitation)&&h.precipitation>=0.2]];
    const notes=groups.map(([label,matches])=>{
      const quarters=readings.filter(matches).map(h=>'Q'+h.quarter);
      return quarters.length?quarters.join(' and ')+' '+label+' indicated; timing and intensity may vary.':null;
    }).filter(Boolean);
    const gusts=readings.filter(h=>has(h.gust));
    const peak=gusts.reduce((best,h)=>!best||h.gust>best.gust?h:best,null);
    if(peak?.gust>=30)notes.push('Peak gust '+number(peak.gust)+' mph around Q'+peak.quarter+' could add uncertainty to passing and kicking.');
    else {
      const winds=readings.filter(h=>has(h.wind));
      const strongest=winds.reduce((best,h)=>!best||h.wind>best.wind?h:best,null);
      if(strongest?.wind>=20)notes.push('Wind reaches '+number(strongest.wind)+' mph around Q'+strongest.quarter+' and could add uncertainty to passing and kicking.');
    }
    return notes.length?notes.join(' '):weatherInsight(readings[0]);
  }
  const hour=readings;
  const condition=weatherCondition(hour?.code);
  const windy=has(hour?.wind)&&hour.wind>=20 || has(hour?.gust)&&hour.gust>=30;
  const wet=has(hour?.precipitation)&&hour.precipitation>=0.2;
  const cold=has(hour?.temperature)&&hour.temperature<=32;
  const hot=has(hour?.temperature)&&hour.temperature>=95;
  if(condition?.icon==='cloud-lightning')return 'Thunderstorms could interrupt play; timing and intensity remain uncertain.';
  if(condition?.label==='Freezing drizzle'||condition?.label==='Freezing rain')return condition.label+' is indicated; slick conditions may affect traction and ball handling.';
  if(condition?.icon==='cloud-snow')return windy?'Snow and elevated winds could add uncertainty to ball handling and kicking.':'Snow may affect traction and ball handling.';
  if(condition?.icon==='cloud-rain' || wet){
    if(windy)return has(hour?.gust)&&hour.gust>=30?'Rain and gusty conditions could add uncertainty to ball handling and kicking.':'Rain and strong winds could add uncertainty to ball handling and kicking.';
    if(wet || [63,65,67,81,82].includes(hour.code))return 'Steadier rain could affect ball handling; monitor conditions near kickoff.';
    return 'Light rain or drizzle is possible; monitor conditions near kickoff.';
  }
  if(windy)return has(hour?.gust)&&hour.gust>=30?'Strong gusts could add uncertainty to deeper passing and long-distance kicking.':'Strong winds could add uncertainty to deeper passing and long-distance kicking.';
  if(cold)return 'Freezing temperatures may affect field conditions.';
  if(hot)return 'Extreme heat may affect on-field conditions.';
  if((condition?.icon==='sun'||condition?.icon==='cloud-sun') && has(hour?.wind)&&has(hour?.gust)&&has(hour?.precipitation))return 'Clear or partly cloudy conditions and light winds. No significant weather concerns for passing or kicking.';
  if(condition?.icon==='cloud')return has(hour?.wind)&&has(hour?.gust)&&has(hour?.precipitation)?'Cloud cover with no elevated wind or heavy precipitation indicated at kickoff.':'Cloud cover indicated at kickoff; other conditions are incomplete.';
  return 'Weather impact cannot be assessed from the available conditions.';
}

export function weatherContent(data) {
  const venue='<p class="slate-weather-venue">'+safe(data.stadium||'Venue unavailable')+'</p>';
  if(data.status==='indoor')return venue+'<p>Indoor venue · outdoor weather is not representative of on-field conditions.</p>';
  if(data.status!=='available')return venue+'<p>'+safe(data.reason||'Weather is unavailable for this game.')+'</p>';
  const kickoff=data.hours?.[0];
  if(!kickoff)return venue+'<p>Hourly weather is unavailable for this game.</p>';
  const historical=data.kind==='historical modeled weather';
  const label=historical?'Historical modeled weather':'Forecast';
  const condition=weatherCondition(kickoff.code);
  const windElevated=data.hours.some(h=>has(h.wind)&&h.wind>=20 || has(h.gust)&&h.gust>=30);
  const gusts=data.hours.filter(h=>has(h.gust));
  const peakGust=gusts.reduce((best,h)=>!best||h.gust>best.gust?h:best,null);
  const roof=data.roofStatus==='unverified'?roofLabel('unverified'):data.roofStatus==='outdoor'?roofLabel('outdoors'):'Roof status unavailable';
  const rows=data.hours.map(h=>{
    const current=weatherCondition(h.code),significant=current?.label?.startsWith('Freezing')?current.label:current?.icon==='cloud-lightning'?'Storm indicated':has(h.precipitation)&&h.precipitation>=0.2?'Precip. '+number(h.precipitation,2)+' in/h':has(h.gust)&&h.gust>=30?'Gust '+number(h.gust)+' mph':current?.icon==='cloud-snow'?'Snow indicated':null;
    return '<div class="slate-weather-hour"><strong>Q'+safe(h.quarter)+'</strong><span class="slate-weather-hour-condition">'+(current?weatherIcon(current.icon):'')+'<span>'+safe(current?.label??'Unknown')+'</span></span><span class="slate-weather-hour-temp">'+number(h.temperature)+'°</span><span class="slate-weather-hour-wind">Wind '+number(h.wind)+' mph</span>'+(significant?'<span class="slate-weather-hour-alert">'+safe(significant)+'</span>':'')+'</div>';
  }).join('');
  return '<div class="slate-weather-hero"><div class="slate-weather-kicker">Kickoff · '+safe(label)+(data.stale?' · Cached, may be stale':'')+'</div><div class="slate-weather-hero-main"><span class="slate-weather-hero-icon">'+(condition?weatherIcon(condition.icon):'')+'</span><div class="slate-weather-hero-temp"><strong>'+number(kickoff.temperature)+'°F</strong><span>'+safe(condition?.label??'Condition unavailable')+'</span></div><div class="slate-weather-hero-metrics">'+(has(kickoff.feelsLike)?'<span>Feels like '+number(kickoff.feelsLike)+'°F</span>':'')+'<span>Wind '+number(kickoff.wind)+' mph'+(peakGust?' · Peak gust '+number(peakGust.gust)+' mph'+(peakGust.quarter?' (Q'+safe(peakGust.quarter)+')':''):'')+'</span><span>Precipitation '+number(kickoff.precipitation,2)+' in/h</span></div></div><div class="slate-weather-hero-foot">'+venue+'<span>'+safe(roof)+'</span>'+(windElevated?'<span class="slate-weather-wind">'+weatherIcon('wind')+' Wind elevated</span>':'')+'</div></div>'+
    '<p class="slate-weather-insight">'+safe(weatherInsight(data.hours))+'</p>'+(data.caveat?'<p class="slate-weather-caveat">'+safe(data.caveat)+' Outside conditions may not apply on the field.</p>':'')+
    '<div class="slate-weather-quarters-head"><h4>By quarter</h4><span>Approximate hourly conditions</span></div><div class="slate-weather-hours">'+rows+'</div>'+
    '<details class="slate-weather-source"><summary>Source and limitations</summary><p>'+safe(data.source)+'. Retrieved '+safe(new Date(data.retrievedAt).toLocaleString())+'. Hourly values nearest kickoff and estimated quarter starts; quarter times are approximate. Weather does not change fantasy projections here. '+(label.startsWith('Historical')?'These are modeled historical conditions, not stadium observations.':'Forecasts can change before kickoff.')+'</p><p>Stadium coordinates: <a href="https://github.com/greerreNFL/Stadiums" target="_blank" rel="noopener noreferrer">Stadiums dataset</a>. Weather: <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a>.</p></details>';
}

if (typeof customElements !== 'undefined' && !customElements.get('game-weather')) {
  customElements.define('game-weather', class extends HTMLElement {
    connectedCallback() {
      this.render = () => {
        if (!this.closest('details.market-game')?.open || this.loaded) return;
        this.loaded = true;
        this.innerHTML = '<p role="status">Checking game weather…</p>';
        const params=new URLSearchParams({season:this.dataset.season,gameId:this.dataset.gameId});
        fetch('/api/game-weather?'+params,{signal:AbortSignal.timeout(15000)})
          .then(response=>response.json()).then(data=>{this.innerHTML=weatherContent(data);})
          .catch(()=>{this.innerHTML='<p>Weather is temporarily unavailable.</p>';});
      };
      this.gameDetails=this.closest('details.market-game');
      this.gameDetails?.addEventListener('toggle',this.render);
      this.render();
    }
    disconnectedCallback() { this.gameDetails?.removeEventListener('toggle',this.render); }
  });
}
