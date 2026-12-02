import { propMarkets, propForecasts } from './prop-model.js';
import { matchupForecasts, leagueContext } from './matchups.js';

const reply = (value,status=200) => Response.json(value,{status,headers:{'cache-control':'no-store'}});
async function insertRows(db, rows) {
  for (let i=0;i<rows.length;i+=50) {
    await db.batch(rows.slice(i,i+50).map(r=>db.prepare('INSERT OR IGNORE INTO forecast_archive (id,season,kind,created,kickoff,payload) VALUES (?,?,?,?,?,?)')
      .bind(r.id,r.season,r.kind,r.created,r.kickoff,JSON.stringify(r))));
  }
}
async function providerEvents(key) {
  const base='https://api.the-odds-api.com/v4/sports/americanfootball_nfl/events';
  async function query(path,params) {
    const url=new URL(base+path);
    for(const [k,v] of Object.entries({...params,apiKey:key})) url.searchParams.set(k,v);
    const res=await fetch(url,{signal:AbortSignal.timeout(12000)});
    if(!res.ok) throw Error('Odds provider returned HTTP '+res.status+'. Verify the key, quota and market access.');
    return res.json();
  }
  const now=Date.now();
  const upcoming=(await query('',{})).filter(e=>Date.parse(e.commence_time)>now)
    .sort((a,b)=>Date.parse(a.commence_time)-Date.parse(b.commence_time)).slice(0,3);
  return Promise.all(upcoming.map(e=>query('/'+encodeURIComponent(e.id)+'/odds',
    {markets:Object.keys(propMarkets).join(','),regions:'us',oddsFormat:'decimal'})));
}
function validateEvent(e) {
  if (!e || typeof e.id!=='string' || e.id.length>160 || e.sport_key!=='americanfootball_nfl' ||
    !Number.isFinite(Date.parse(e.commence_time)) || !Array.isArray(e.bookmakers) ||
    typeof e.away_team!=='string' || typeof e.home_team!=='string') throw Error('Expected an NFL event-odds JSON export with decimal prices and market timestamps.');
}
export async function ledgerAPI(request,env,seed,ctx) {
  const path=new URL(request.url).pathname;
  if(!env.DB) return reply({error:'Forecast database is unavailable.'},503);
  if(path==='/api/forecast-ledger' && request.method==='GET') {
    await insertRows(env.DB,seed);
    const {results}=await env.DB.prepare("SELECT payload FROM forecast_archive WHERE kind IN ('matchup','player') ORDER BY created DESC, id LIMIT 1000").all();
    return reply({rows:results.map(r=>JSON.parse(r.payload))});
  }
  if (request.method!=='POST' || !['/api/capture-matchups','/api/capture-props'].includes(path)) return reply({error:'Unknown endpoint.'},404);
  const origin=request.headers.get('origin');
  if(origin && origin!==new URL(request.url).origin) return reply({error:'Same-origin request required.'},403);
  // Cloudflare supplies this authenticated context; request headers cannot grant access.
  if(!env.CAPTURE_ACCESS_AUD || ctx?.access?.aud!==env.CAPTURE_ACCESS_AUD)
    return reply({error:'Sign in through the forecast capture access policy.'},403);
  try {
    if(path==='/api/capture-matchups') {
      const rows=await matchupForecasts();
      await insertRows(env.DB,rows);
      return reply({message:rows.length ? rows.length+' matchups checked. The first pregame capture is retained.' : 'No eligible upcoming regular-season matchups.'});
    }
    if(!request.headers.get('content-type')?.includes('application/json')) return reply({error:'JSON is required.'},415);
    const raw=await request.text();
    if(raw.length>128) return reply({error:'Provider configuration is managed by the site.'},400);
    const body=JSON.parse(raw||'{}');
    if(!body || typeof body!=='object' || Object.keys(body).length) return reply({error:'Provider credentials and uploads are not accepted.'},400);
    if(!env.ODDS_API_KEY) return reply({error:'The optional bookmaker feed is unavailable. Public exchange markets remain available.'},503);
    const events=await providerEvents(env.ODDS_API_KEY);
    events.forEach(validateEvent);
    const league=await leagueContext(),created=new Date().toISOString(),rows=[];
    for(const event of events) {
      for(const row of propForecasts(event,league.scoring_settings,created)) {
        const source='The Odds API';
        const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([row.event,row.name,row.kickoff,row.components,source])));
        const id=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
        rows.push({...row,id,source,season:+league.season});
      }
    }
    await insertRows(env.DB,rows);
    return reply({message:rows.length ? rows.length+' player projections checked. Identical quotes keep their original capture.' : 'No paired, timestamped pregame quotes in the 24-hour freshness window.'});
  } catch(error) {
    return reply({error:error.message || 'Capture failed.'},400);
  }
}
