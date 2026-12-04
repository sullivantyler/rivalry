const safe = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number = (value, digits=0) => Number.isFinite(value) ? Number(value).toFixed(digits) : '—';

export function weatherContent(data) {
  const venue='<p class="slate-weather-venue">'+safe(data.stadium||'Venue unavailable')+'</p>';
  if(data.status==='indoor')return venue+'<p>Indoor venue · outdoor weather is not representative of on-field conditions.</p>';
  if(data.status!=='available')return venue+'<p>'+safe(data.reason||'Weather is unavailable for this game.')+'</p>';
  const label=data.kind==='historical modeled weather'?'Historical modeled weather':'Weather forecast';
  const rows=data.hours.map(h=>'<div class="slate-weather-hour"><strong>Q'+h.quarter+' <small>approx.</small></strong><span>'+number(h.temperature)+'°F</span><span>Wind '+number(h.wind)+' mph</span><span>Gust '+number(h.gust)+' mph</span><span>Precip. '+number(h.precipitation,2)+' in/h</span></div>').join('');
  const notes=(data.notes||[]).map(n=>'<li>'+safe(n)+'</li>').join('');
  return venue+'<p class="slate-weather-type">'+safe(label)+(data.stale?' · cached, may be stale':'')+'</p>'+
    (data.caveat?'<p>'+safe(data.caveat)+' Outside conditions may not apply on the field.</p>':'')+
    '<div class="slate-weather-hours">'+rows+'</div>'+
    (notes?'<ul class="slate-weather-notes">'+notes+'</ul>':'<p>No strong wind, heavy precipitation, or freezing temperature in the available hourly data.</p>')+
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
