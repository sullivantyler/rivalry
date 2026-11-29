const h = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const at = date => new Date(date).toLocaleString();
const fmt = v => Number(v).toFixed(1);
export class MarketForecastLedger extends HTMLElement {
  connectedCallback() {
    this.innerHTML = '<section class="panel"><div class="panel-body"><h2>2 in the Slot FFL ? Pregame forecast archive</h2><p>2 in the Slot FFL. Each record keeps the original projection, capture time and kickoff. The first matchup forecast for each week stays locked.</p><button type="button" data-capture>Capture upcoming matchups</button><details><summary>Capture player props</summary><p>Use a The Odds API key for the next three NFL events, or import its event-odds JSON export. Direct capture uses your provider quota. Imported records retain an upload label.</p><form><label>Provider key <input type="password" name="key" autocomplete="off" placeholder="The Odds API key"></label> <button>Fetch pregame props</button></form><label>Import event-odds JSON <input type="file" accept=".json,application/json"></label><p>Use decimal odds, with paired Over and Under outcomes and a market last_update within 24 hours. A single event or an array is accepted. <a href="https://the-odds-api.com/liveapi/guides/v4/#get-event-odds" target="_blank" rel="noopener">Provider format</a></p></details><p role="status" data-status></p><div data-rows>Loading captures…</div></div></section>';
    const input = this.querySelector('input[type=file]');
    this.querySelector('[data-capture]').onclick = () => this.capture('/api/capture-matchups',{});
    this.querySelector('form').onsubmit = e => {
      e.preventDefault();
      const key = e.currentTarget.elements.key; const apiKey = key.value.trim(); key.value='';
      this.capture('/api/capture-props',{apiKey});
    };
    input.onchange = async () => {
      try {
        const file=input.files[0]; if(!file) return;
        if(file.size>1500000) throw Error('Use an export under 1.5 MB.');
        const data=JSON.parse(await file.text());
        await this.capture('/api/capture-props',{events:Array.isArray(data)?data:[data]});
      } catch(e) {this.status(e.message);}
      input.value='';
    };
    this.refresh();
  }
  status(message) {this.querySelector('[data-status]').textContent=message;}
  async capture(url,body) {
    const buttons=[...this.querySelectorAll('button,input')]; buttons.forEach(b=>b.disabled=true);
    this.status('Checking pregame evidence…');
    try {
      const response=await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
      const data=await response.json(); if(!response.ok) throw Error(data.error);
      this.status(data.message); await this.refresh();
    } catch(e) {this.status(e.message);}
    finally {buttons.forEach(b=>b.disabled=false);}
  }
  async refresh() {
    let rows;
    try {
      const response=await fetch('/api/forecast-ledger'); if(!response.ok) throw Error();
      rows=(await response.json()).rows;
    } catch {
      try { rows=await (await fetch('./data/forecast-seed.json')).json(); }
      catch { rows=[]; }
      this.status('Showing the published capture. Live archive access is unavailable.');
    }
    if(!this.isConnected) return;
    const season=this.getAttribute('season');
    rows=rows.filter(r=>!season || String(r.season)===season);
    const pairs=rows.filter(r=>r.kind==='matchup'), players=rows.filter(r=>r.kind==='player');
    const table=(columns,body)=>'<div style="overflow-x:auto"><table><thead><tr>'+columns.map(c=>'<th>'+c+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody></table></div>';
    const tr=cells=>'<tr>'+cells.map(c=>'<td>'+c+'</td>').join('')+'</tr>';
    this.querySelector('[data-rows]').innerHTML='<h3>Matchup forecasts</h3>'+
      (pairs.length?table(['Week','Rosters','Projected score','First roster win','Through week','Captured','First NFL kickoff'],pairs.map(r=>tr([r.week,'#'+r.a+' vs #'+r.b,fmt(r.left)+' – '+fmt(r.right),fmt(100*r.probability)+'%',r.through,at(r.created),at(r.kickoff)])).join('')):'<p>No pregame matchup captures for this season.</p>')+
      '<h3>Market-based player projections</h3><p>Partial scoring coverage. Touchdown, interception and reception counts use paired no-vig probabilities to estimate a Poisson mean. Yardage uses the line as a mean approximation. Median estimates across books are weighted by league scoring. Unpriced stats and bonuses are excluded. Expand a player to audit the exact inputs.</p>'+
      (players.length?players.map(r=>'<details><summary>'+h(r.name)+' · '+fmt(r.points)+' covered points · '+h(r.matchup)+'</summary><p>'+h(r.source)+' · Captured '+h(at(r.created))+' · Kickoff '+h(at(r.kickoff))+'</p>'+table(['Stat','Median line','Estimated stat','League weight','Book quotes and market timestamps'],r.components.map(c=>tr([h(c.stat),c.line,fmt(c.expected ?? c.line),c.weight,c.quotes.map(q=>h(q.book)+' '+q.line+' ('+q.over+'/'+q.under+') · '+h(at(q.lastUpdate))).join('<br>')])).join(''))+'</details>').join(''):'<p>No timestamped player props have been captured for this season.</p>');
  }
}
customElements.define('market-forecast-ledger',MarketForecastLedger);
