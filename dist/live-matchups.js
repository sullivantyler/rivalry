import { liveRace, nflClocks } from './live-race.js';
export function installLiveMatchups(context) {
  class LiveMatchups extends HTMLElement {
    connectedCallback() {
      this.innerHTML='<p>Checking the current Sleeper scoreboard...</p>';
      this.refresh();
      this.timer=setInterval(()=>{if(!document.hidden)this.refresh();},45000);
    }
    disconnectedCallback(){clearInterval(this.timer);}
    async refresh() {
      if(this.pending)return;
      const {data,teams,through,esc,name}=context(),week=Number(data.state.week);
      if(String(data.state.season)!==String(data.league.season)||through!==data.league.settings.last_scored_leg||week!==through+1){this.innerHTML='';return;}
      this.pending=true;
      try{
        const [response,clocks]=await Promise.all([fetch('https://api.sleeper.app/v1/league/'+data.league.league_id+'/matchups/'+week,{cache:'no-store',signal:AbortSignal.timeout(12000)}),nflClocks(week,data.league.season).catch(()=>new Map())]);
        if(!response.ok)throw Error();
        const rows=await response.json();
        if(!this.isConnected)return;
        const race=liveRace(data,teams,week,rows,clocks);
        const pct=v=>(100*v).toFixed(1)+'%';
        const pairs=new Map();
        for(const row of rows){if(row.matchup_id==null)continue;const p=pairs.get(row.matchup_id)||[];p.push(row);pairs.set(row.matchup_id,p);}
        this.innerHTML='<section class="panel rv-live"><div class="panel-body"><h2>Week '+week+' live scoreboard</h2><p>Sleeper scores checked '+esc(new Date().toLocaleTimeString())+' / refreshes every 45 seconds while open.</p><div class="rv-live-grid">'+[...pairs.values()].filter(p=>p.length===2).map(([a,b])=>{
          const line=r=>'<span><b>'+esc(name(r.roster_id))+'</b><strong>'+Number(r.custom_points??r.points).toFixed(2)+'</strong></span>';
          let outlook='';
          if(race){const x=race.samples.get(a.roster_id),y=race.samples.get(b.roster_id);
            const chance=x.reduce((sum,v)=>sum+y.reduce((t,w)=>t+(v>w?1:v===w?.5:0),0),0)/(x.length*y.length);
            outlook='<small>'+esc(name(a.roster_id))+' win estimate '+pct(chance)+'</small>';}
          return '<article>'+line(a)+line(b)+outlook+'</article>';
        }).join('')+'</div>'+(race?'<details open><summary>Projected standings and playoff race</summary><div class="table-wrap"><table><thead><tr><th>Manager</th><th>Expected rank</th><th>Playoffs before</th><th>Playoffs now</th><th>Title now</th></tr></thead><tbody>'+
          [...race.live].sort((a,b)=>a.expectedSeed-b.expectedSeed).map(r=>'<tr><td>'+esc(name(r.id))+'</td><td>'+r.expectedSeed.toFixed(1)+'</td><td>'+pct(race.base.find(b=>b.id===r.id).odds)+'</td><td>'+pct(r.odds)+'</td><td>'+pct(r.champion/r.n)+'</td></tr>').join('')+'</tbody></table></div><p>1,000 season paths. Each starter keeps the points already scored. Historical scoring supplies remaining production, scaled by the NFL game clock. Possession, overtime extensions and last-minute role changes add uncertainty.</p></details>':'<p>Live playoff estimates need supported seeding, NFL clocks and sufficient lineup scoring history for every team.</p>')+'</div></section>';
      }catch{if(this.isConnected)this.insertAdjacentHTML('beforeend','<p>Live refresh unavailable. Check the timestamp on any displayed scores.</p>');}
      finally{this.pending=false;}
    }
  }
  customElements.define('live-matchups',LiveMatchups);
}
