const base = 'https://api.the-odds-api.com/v4/sports/americanfootball_nfl';
const playerMarkets = ['player_pass_yds','player_rush_yds','player_reception_yds','player_receptions',
  'player_pass_tds','player_rush_tds','player_reception_tds','player_pass_interceptions'];
const gameMarkets = ['h2h', 'spreads', 'totals'];
const exchangeBooks = new Set(['matchbook','smarkets','kalshi','polymarket']);
const quoteAge = 15 * 60_000;
const captureInterval = 24 * 60 * 60_000;
const minimumQuotaReserve = 10;
const positiveInteger = value => /^\d+$/.test(String(value??'')) && Number.isSafeInteger(Number(value)) && Number(value)>0 ? Number(value) : null;
const iso = value => Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : null;

export function upcomingSlate(events, now = Date.now()) {
  const seen=new Set();
  const upcoming = (Array.isArray(events) ? events : []).filter(event =>
    event?.sport_key === 'americanfootball_nfl' && event.id && iso(event.commence_time) &&
    typeof event.home_team==='string' && event.home_team.trim() &&
    typeof event.away_team==='string' && event.away_team.trim() &&
    Date.parse(event.commence_time) > now && !seen.has(event.id) && (seen.add(event.id),true)).sort((a,b) =>
    Date.parse(a.commence_time) - Date.parse(b.commence_time));
  if (!upcoming.length) return [];
  // The next NFL slate can span Thursday through Monday. Do not cap it at three games.
  const end = Date.parse(upcoming[0].commence_time) + 8 * 86_400_000;
  return upcoming.filter(event => Date.parse(event.commence_time) < end);
}

export function normalizeBookmakers(events, capturedAt) {
  const captured = Date.parse(capturedAt), rows = [];
  if (!Number.isFinite(captured)) return rows;
  for (const event of events) {
    const kickoff = iso(event?.commence_time);
    if (event?.sport_key !== 'americanfootball_nfl' || !event.id || !kickoff || Date.parse(kickoff) <= captured ||
      typeof event.home_team!=='string' || typeof event.away_team!=='string' ||
      !event.home_team.trim() || !event.away_team.trim() || event.home_team===event.away_team) continue;
    for (const book of event.bookmakers ?? []) {
      const bookmaker = String(book.key ?? '').toLowerCase();
      if (!/^[a-z0-9_]{2,50}$/.test(bookmaker)) continue;
      for (const market of book.markets ?? []) {
        if (![...gameMarkets, ...playerMarkets].includes(market.key)) continue;
        const sourceUpdatedAt = iso(market.last_update);
        if (!sourceUpdatedAt || Date.parse(sourceUpdatedAt) > captured ||
          captured-Date.parse(sourceUpdatedAt)>24*60*60_000) continue;
        for (const outcome of market.outcomes ?? []) {
          const priceDecimal = Number(outcome.price);
          const line = outcome.point == null ? null : Number(outcome.point);
          const player = playerMarkets.includes(market.key) ? String(outcome.description ?? '').trim() : null;
          if (!(priceDecimal > 1) || !Number.isFinite(priceDecimal) ||
            (line !== null && !Number.isFinite(line)) || (player !== null && !player) || !outcome.name) continue;
          if (player !== null && (!['Over','Under'].includes(outcome.name) || line===null || line<0)) continue;
          const year = new Date(kickoff).getUTCFullYear();
          rows.push({kind:'market-quote',provider:'The Odds API',
            sourceType:exchangeBooks.has(bookmaker)||bookmaker.includes('_ex_')?'exchange':'bookmaker',
            bookmaker,bookmakerName:String(book.title || book.key),eventId:String(event.id),
            away:String(event.away_team ?? ''),home:String(event.home_team ?? ''),
            season:new Date(kickoff).getUTCMonth()<3 ? year-1 : year,
            kickoff,marketType:market.key,player,selection:String(outcome.name),line,
            priceDecimal,sourceUpdatedAt,capturedAt});
        }
      }
    }
  }
  return rows;
}

export async function fetchOddsSlate(key, {fetcher=fetch, now=Date.now(),maxCredits=0,
  remainingFloor=minimumQuotaReserve} = {}) {
  if (!key) return {events:[],quotes:[],coverage:{available:0,checked:0,partial:true},error:'Odds API secret unavailable.'};
  if (!positiveInteger(maxCredits)) return {events:[],quotes:[],coverage:{available:0,checked:0,partial:true},error:'Capture credit budget is not configured.'};
  const started=Date.now();
  let remaining = null, used = 0, reportedUsed = null, quotaKnown = false;
  const query = async (path, params={}) => {
    const url = new URL(base + path);
    for (const [name,value] of Object.entries({...params,apiKey:key})) url.searchParams.set(name,value);
    const response = await fetcher(url,{signal:AbortSignal.timeout(12000)});
    const quota = Number(response.headers.get('x-requests-remaining'));
    const last = Number(response.headers.get('x-requests-last'));
    const total = Number(response.headers.get('x-requests-used'));
    const upperCost=path==='/events'?0:String(params.markets??'').split(',').filter(Boolean).length;
    const charged=response.headers.has('x-requests-last') && Number.isFinite(last)?last:upperCost;
    used+=charged;
    if (response.headers.has('x-requests-remaining') && Number.isFinite(quota)) {remaining=quota;quotaKnown=true;}
    else if (quotaKnown) remaining=Math.max(0,remaining-upperCost);
    if (response.headers.has('x-requests-used') && Number.isFinite(total)) reportedUsed=total;
    if (!response.ok) throw Error(`Odds API HTTP ${response.status}${response.status===429?' (rate limited)':''}`);
    return response.json();
  };
  const listed = upcomingSlate(await query('/events'),now);
  const byId = new Map(listed.map(event=>[event.id,event]));
  const sameFixture=e=>byId.has(e?.id)&&e.home_team===byId.get(e.id).home_team&&
    e.away_team===byId.get(e.id).away_team&&Date.parse(e.commence_time)===Date.parse(byId.get(e.id).commence_time);
  const capturedAt = new Date(now).toISOString();
  const events = [], failures = [];
  let gameOdds = [],blocked=false;
  const canSpend = cost => quotaKnown && used+cost<=maxCredits && remaining-cost>=remainingFloor;
  if (listed.length && maxCredits>=gameMarkets.length+playerMarkets.length && canSpend(gameMarkets.length)) {
    try {gameOdds = (await query('/odds',{regions:'us',markets:gameMarkets.join(','),oddsFormat:'decimal'})).filter(sameFixture);}
    catch(error) {failures.push('Game lines: '+error.message);blocked=/429|401|402|403/.test(error.message);}
  }
  for (const event of listed) {
    if(blocked) break;
    if (Date.now()-started>45_000) {
      failures.push('Capture time budget reached; remaining games were not checked.'); break;
    }
    const allowance=Math.min(playerMarkets.length,maxCredits-used,remaining-remainingFloor);
    if (!Number.isFinite(allowance) || allowance<1) {failures.push('Stopped at capture budget or provider quota reserve.');break;}
    const markets=playerMarkets.slice(0,allowance);
    try {
      const odds = await query('/events/'+encodeURIComponent(event.id)+'/odds',
        {regions:'us',markets:markets.join(','),oddsFormat:'decimal'});
      if (sameFixture(odds)) events.push(odds);
      else failures.push('Provider fixture mismatch for '+event.id);
    } catch(error) {
      failures.push(event.id+': '+error.message);
      if (/429|401|402|403/.test(error.message)) break;
    }
  }
  return {events,quotes:normalizeBookmakers([...gameOdds,...events],capturedAt),capturedAt,
    coverage:{available:listed.length,checked:events.length,partial:events.length<listed.length||failures.length>0},
    quotaRemaining:remaining,quotaUsed:reportedUsed,creditsSpent:used,failures};
}

const digest = async value => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',
  new TextEncoder().encode(JSON.stringify(value)))),byte=>byte.toString(16).padStart(2,'0')).join('');
export async function persistMarketQuotes(db, capture) {
  const rows = [];
  for (const quote of capture.quotes) {
    const id='market-quote-v1/'+await digest([quote.provider,quote.eventId,quote.bookmaker,
      quote.marketType,quote.player,quote.selection,quote.line,quote.priceDecimal,quote.sourceUpdatedAt]);
    rows.push({...quote,id,created:quote.capturedAt});
  }
  for(let i=0;i<rows.length;i+=50) await db.batch(rows.slice(i,i+50).map(row=>
    db.prepare('INSERT OR IGNORE INTO forecast_archive (id,season,kind,created,kickoff,payload) VALUES (?,?,?,?,?,?)')
      .bind(row.id,row.season,row.kind,row.created,row.kickoff,JSON.stringify(row))));
  return rows.length;
}

export async function captureMarketQuotes(env,{now=Date.now(),fetcher=fetch}={}) {
  if (!env.DB) return {status:'unavailable',reason:'Market database unavailable.'};
  if (!env.ODDS_API_KEY) return {status:'not-configured',reason:'Odds API secret unavailable.'};
  const perCapture=positiveInteger(env.ODDS_CAPTURE_MAX_CREDITS);
  const daily=positiveInteger(env.ODDS_DAILY_CREDIT_LIMIT);
  const monthly=positiveInteger(env.ODDS_MONTHLY_CREDIT_LIMIT);
  if (!perCapture||!daily||!monthly) return {status:'not-configured',reason:'Credit limits are not configured.'};
  const latest=await env.DB.prepare("SELECT payload FROM forecast_archive WHERE kind='market-capture-state' ORDER BY created DESC LIMIT 1").first();
  const previous=latest ? JSON.parse(latest.payload) : null;
  if (previous && now-Date.parse(previous.attemptedAt)<captureInterval)
    return {...previous,cacheHit:true,live:false};
  const startOfMonth=new Date(Date.UTC(new Date(now).getUTCFullYear(),new Date(now).getUTCMonth(),1)).toISOString();
  const {results:monthRows}=await env.DB.prepare("SELECT payload FROM forecast_archive WHERE kind='market-capture-lease' AND created>=?").bind(startOfMonth).all();
  const monthSpent=monthRows.reduce((sum,row)=>sum+(Number(JSON.parse(row.payload).creditsReserved)||0),0);
  const budget=Math.min(perCapture,daily,monthly-monthSpent);
  if (budget<1) return {status:'budget-exhausted',reason:'Configured sportsbook credit limit reached.',creditsSpent:monthSpent};
  const attemptedAt=new Date(now).toISOString(),leaseId='market-capture-lease/'+attemptedAt.slice(0,10);
  const lease=await env.DB.prepare('INSERT OR IGNORE INTO forecast_archive (id,season,kind,created,kickoff,payload) VALUES (?,?,?,?,?,?)')
    .bind(leaseId,new Date(now).getUTCFullYear(),'market-capture-lease',attemptedAt,attemptedAt,
      JSON.stringify({creditsReserved:budget})).run();
  if (!lease.meta?.changes && !lease.changes) return {status:'throttled',reason:'A capture already started today.',cacheHit:true};
  let capture, status='ok', reason=null;
  try {
    capture=await fetchOddsSlate(env.ODDS_API_KEY,{fetcher,now,maxCredits:budget});
    await persistMarketQuotes(env.DB,capture);
    if (capture.coverage.partial) status='partial';
    else if (!capture.quotes.length) status='no-markets';
  } catch(error) {status='failed';reason=error.message;}
  const state={kind:'market-capture-state',status,reason,attemptedAt:new Date(now).toISOString(),
    capturedAt:capture?.capturedAt??null,coverage:capture?.coverage??null,
    quotaRemaining:capture?.quotaRemaining??null,quotaUsed:capture?.quotaUsed??null,
    creditsSpent:capture?.creditsSpent??0,failures:capture?.failures??[],live:false};
  await env.DB.prepare('INSERT OR IGNORE INTO forecast_archive (id,season,kind,created,kickoff,payload) VALUES (?,?,?,?,?,?)')
    .bind('market-state-v2/'+Math.floor(now/60_000),new Date(now).getUTCFullYear(),
      state.kind,state.attemptedAt,state.attemptedAt,JSON.stringify(state)).run();
  // An interrupted capture retains its full reservation; a finished one releases unused credits.
  await env.DB.prepare('UPDATE forecast_archive SET payload=? WHERE id=?')
    .bind(JSON.stringify({creditsReserved:state.creditsSpent}),leaseId).run();
  return {...state,events:capture?.events??[]};
}

export async function marketQuotesAPI(env,now=Date.now(),offset=0,cache=globalThis.caches?.default) {
  if (!env.DB) return Response.json({status:'unavailable',quotes:[]},{status:503});
  const pageSize=1000;
  offset=Number.isInteger(offset)&&offset>=0&&offset<=1_000_000 ? offset : 0;
  // Public page views commonly request the same market page concurrently. A
  // short edge cache prevents repeated full D1 reads while leaving failed or
  // quota-limited responses uncached so they can recover immediately.
  const bucket=Math.floor(now/30_000),cacheKey=new Request(`https://rivalryff.win/api/market-quotes?offset=${offset}&bucket=${bucket}`);
  try {const cached=await cache?.match(cacheKey);if(cached)return cached;}
  catch { /* Cache is an optimization; D1 remains the source of truth. */ }
  const stateRow=await env.DB.prepare("SELECT payload FROM forecast_archive WHERE kind='market-capture-state' ORDER BY created DESC LIMIT 1").first();
  const state=stateRow ? JSON.parse(stateRow.payload) : null;
  const {results}=await env.DB.prepare("SELECT payload FROM forecast_archive WHERE kind='market-quote' AND kickoff>? ORDER BY created DESC,id LIMIT ? OFFSET ?")
    .bind(new Date(now).toISOString(),pageSize+1,offset).all();
  const quotes=results.slice(0,pageSize).map(({payload})=>JSON.parse(payload)).map(row=>({
    ...row,freshness:now-Date.parse(row.sourceUpdatedAt)<=quoteAge && now>=Date.parse(row.sourceUpdatedAt)?'current':'stale'
  }));
  const latestBookmakerUpdate=quotes.reduce((latest,q)=>q.sourceType==='bookmaker'&&
    (!latest||q.sourceUpdatedAt>latest)?q.sourceUpdatedAt:latest,null);
  const feedStatus=!env.ODDS_API_KEY?'not-configured':state?.status==='failed'?'provider-unavailable':
    !latestBookmakerUpdate?'no-coverage':quotes.some(q=>q.sourceType==='bookmaker'&&q.freshness==='current')?
      state?.coverage?.partial?'partial':'current':'stale';
  const response=Response.json({status:state?.status??'unavailable',feedStatus,
    latestBookmakerUpdate,lastCapture:state?.capturedAt??null,lastAttempt:state?.attemptedAt??null,
    coverage:state?.coverage??null,quotaRemaining:state?.quotaRemaining??null,quotes,
    nextOffset:results.length>pageSize?offset+pageSize:null},
    {headers:{'cache-control':'public, max-age=30'}});
  try {await cache?.put(cacheKey,response.clone());}
  catch { /* Cache failures do not change a successful D1 response. */ }
  return response;
}
