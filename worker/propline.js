// PropLine is captured only by the scheduled Worker. Raw bundles stay in D1.
const proplineMarkets=['player_pass_yds','player_pass_tds','player_pass_interceptions',
  'player_rush_yds','player_rush_tds','player_reception_yds','player_reception_tds','player_receptions'];
const proplineSportsbooks=new Set(['betmgm','betrivers','bovada','draftkings','elabet',
  'fanatics','fanduel','hardrock','pinnacle','stoiximan']);
const proplineTeams={
  'Arizona Cardinals':'ARI','Atlanta Falcons':'ATL','Baltimore Ravens':'BAL','Buffalo Bills':'BUF',
  'Carolina Panthers':'CAR','Chicago Bears':'CHI','Cincinnati Bengals':'CIN','Cleveland Browns':'CLE',
  'Dallas Cowboys':'DAL','Denver Broncos':'DEN','Detroit Lions':'DET','Green Bay Packers':'GB',
  'Houston Texans':'HOU','Indianapolis Colts':'IND','Jacksonville Jaguars':'JAX','Kansas City Chiefs':'KC',
  'Las Vegas Raiders':'LV','Los Angeles Chargers':'LAC','Los Angeles Rams':'LAR','Miami Dolphins':'MIA',
  'Minnesota Vikings':'MIN','New England Patriots':'NE','New Orleans Saints':'NO','New York Giants':'NYG',
  'New York Jets':'NYJ','Philadelphia Eagles':'PHI','Pittsburgh Steelers':'PIT',
  'San Francisco 49ers':'SF','Seattle Seahawks':'SEA','Tampa Bay Buccaneers':'TB',
  'Tennessee Titans':'TEN','Washington Commanders':'WAS'};
const proplineDate=value=>Number.isFinite(Date.parse(value))?new Date(value).toISOString():null;
const proplineName=value=>String(value??'').replace(/\s*\([A-Z]{2,3}\)$/,'')
  .normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[’‘]/g,"'")
  .replace(/\b(jr|sr|ii|iii|iv)\.?\b/gi,'').replace(/[^a-z]/gi,'').toLowerCase();
const proplinePositive=value=>/^\d+$/.test(String(value??''))&&Number(value)>0&&
  Number.isSafeInteger(Number(value))?Number(value):null;
export function americanToDecimal(price) {
  if(typeof price!=='number'||!Number.isInteger(price)||price===0)return null;
  return price>0?1+price/100:1+100/-price;
}
function proplineDirectory(directory) {
  const index=new Map();
  for(const [id,p] of Object.entries(directory??{})) {
    if(!p?.full_name||!p.team||!['QB','RB','WR','TE'].includes(p.position))continue;
    const key=proplineName(p.full_name)+'|'+p.team;
    if(!index.has(key))index.set(key,[]);
    index.get(key).push({id,...p});
  }
  return index;
}
export function normalizePropLine(events,directory,{now=Date.now()}={}) {
  const capturedAt=new Date(now).toISOString(),index=proplineDirectory(directory);
  const pairs=new Map(),stats={events:0,excludedSources:0,unverifiedPlayers:0,
    stale:0,suspended:0,invalid:0,unpaired:0,bookPublished:0};
  for(const event of Array.isArray(events)?events:[]) {
    const kickoff=proplineDate(event?.commence_time),home=proplineTeams[event?.home_team],
      away=proplineTeams[event?.away_team];
    if(event?.sport_key!=='football_nfl'||!event.id||!home||!away||home===away||
      !kickoff||Date.parse(kickoff)<=now||event.live||event.is_outright)continue;
    stats.events++;
    for(const book of event.bookmakers??[]) for(const market of book.markets??[]) {
      if(!proplineMarkets.includes(market.key)||market.period)continue;
      const bookmaker=String(book.key??'').toLowerCase();
      if(!proplineSportsbooks.has(bookmaker)) {
        stats.excludedSources+=(market.outcomes??[]).length;continue;
      }
      if(market.suspended_at){stats.suspended+=(market.outcomes??[]).length;continue;}
      const marketTime=proplineDate(market.last_update);
      if(!marketTime||Date.parse(marketTime)>now||now-Date.parse(marketTime)>15*60_000){
        stats.stale+=(market.outcomes??[]).length;continue;
      }
      for(const outcome of market.outcomes??[]) {
        const priceDecimal=americanToDecimal(outcome.price),line=Number(outcome.point),
          seen=proplineDate(outcome.last_seen_at),playerTeam=proplineTeams[outcome.player_team]||
            String(outcome.player_team??'').split(' ')[0];
        if(!['Over','Under'].includes(outcome.name)||priceDecimal===null||
          outcome.point===null||!Number.isFinite(line)||line<0||!seen||
          Math.abs(Date.parse(seen)-Date.parse(marketTime))>1000||
          Date.parse(seen)>now||now-Date.parse(seen)>15*60_000) {stats.invalid++;continue;}
        if(![home,away].includes(playerTeam)){stats.unverifiedPlayers++;continue;}
        const matches=index.get(proplineName(outcome.description)+'|'+playerTeam)??[];
        if(matches.length!==1){stats.unverifiedPlayers++;continue;}
        const p=matches[0],key=JSON.stringify([event.id,bookmaker,market.key,p.id,line]);
        if(!pairs.has(key))pairs.set(key,{eventId:String(event.id),home:event.home_team,
          away:event.away_team,kickoff,bookmaker,bookmakerName:String(book.title??book.key),
          marketType:market.key,player:p.full_name,playerId:p.id,position:p.position,
          playerStatus:p.status??null,
          playerTeam,providerPlayerId:outcome.player_id??null,line,sides:{}});
        const pair=pairs.get(key);
        const quote={kind:'market-quote',provider:'PropLine',sourceType:'bookmaker',
          bookmaker,bookmakerName:pair.bookmakerName,eventId:pair.eventId,
          home:pair.home,away:pair.away,kickoff,season:new Date(kickoff).getUTCFullYear(),
          marketType:market.key,player:p.full_name,playerId:p.id,position:p.position,
          playerStatus:p.status??null,
          playerTeam,providerPlayerId:outcome.player_id??null,selection:outcome.name,
          line,priceDecimal,sourceUpdatedAt:seen,bookUpdatedAt:proplineDate(outcome.book_updated_at),
          lastChangeAt:proplineDate(outcome.last_change_at),capturedAt};
        if(quote.bookUpdatedAt)stats.bookPublished++;
        const old=pair.sides[outcome.name];
        if(!old||String(quote.lastChangeAt??'')>String(old.lastChangeAt??''))pair.sides[outcome.name]=quote;
      }
    }
  }
  const bundles=new Map(),quotes=[];
  for(const pair of pairs.values()) {
    if(!pair.sides.Over||!pair.sides.Under||
      pair.sides.Over.sourceUpdatedAt!==pair.sides.Under.sourceUpdatedAt){
      stats.unpaired++;continue;
    }
    const key=JSON.stringify([pair.eventId,pair.bookmaker,pair.marketType,pair.playerId]);
    if(!bundles.has(key))bundles.set(key,{kind:'propline-bundle',provider:'PropLine',
      eventId:pair.eventId,home:pair.home,away:pair.away,kickoff:pair.kickoff,
      season:new Date(pair.kickoff).getUTCFullYear(),bookmaker:pair.bookmaker,
      bookmakerName:pair.bookmakerName,marketType:pair.marketType,player:pair.player,
      playerId:pair.playerId,position:pair.position,playerStatus:pair.sides.Over.playerStatus,
      playerTeam:pair.playerTeam,
      providerPlayerId:pair.providerPlayerId,capturedAt,pairs:[]});
    bundles.get(key).pairs.push({line:pair.line,
      over:pair.sides.Over.priceDecimal,under:pair.sides.Under.priceDecimal,
      sourceUpdatedAt:pair.sides.Over.sourceUpdatedAt,
      overBookUpdatedAt:pair.sides.Over.bookUpdatedAt,
      underBookUpdatedAt:pair.sides.Under.bookUpdatedAt,
      overLastChangeAt:pair.sides.Over.lastChangeAt,
      underLastChangeAt:pair.sides.Under.lastChangeAt});
    quotes.push(pair.sides.Over,pair.sides.Under);
  }
  return {bundles:[...bundles.values()],quotes,stats};
}
export async function fetchPropLineSlate(key,{fetcher=fetch,clock=Date.now}={}) {
  if(!key)throw Error('PropLine secret unavailable.');
  const url=new URL('https://api.prop-line.com/v1/sports/football_nfl/odds');
  url.searchParams.set('markets',proplineMarkets.join(','));
  url.searchParams.set('bookmakers',[...proplineSportsbooks].join(','));
  const response=await fetcher(url,{headers:{'X-API-Key':key,Accept:'application/json'},
    signal:AbortSignal.timeout(45_000)});
  const h=response.headers,quota={limit:Number(h.get('x-daily-limit'))||null,
    used:Number(h.get('x-daily-used'))||null,
    remaining:h.has('x-daily-remaining')?Number(h.get('x-daily-remaining')):null,
    reset:h.get('x-daily-reset')??null};
  if(!response.ok)throw Error('PropLine HTTP '+response.status);
  const events=await response.json();
  if(!Array.isArray(events))throw Error('PropLine bulk response was not an event array.');
  return {events,quota,capturedAt:new Date(clock()).toISOString(),
    missingMarkets:h.get('x-propline-missing-markets')??null};
}
async function proplineSleeperDirectory(fetcher) {
  const response=await fetcher('https://api.sleeper.app/v1/players/nfl',
    {signal:AbortSignal.timeout(20_000)});
  if(!response.ok)throw Error('Sleeper player directory HTTP '+response.status);
  const directory=await response.json();
  if(!directory||typeof directory!=='object'||Object.keys(directory).length<1000)
    throw Error('Sleeper player directory is incomplete.');
  return directory;
}
export async function capturePropLine(env,{now=Date.now(),fetcher=fetch,clock=Date.now}={}) {
  if(!env.DB)return {status:'unavailable',reason:'Market database unavailable.'};
  if(env.PROPLINE_CAPTURE_ENABLED!=='true'||!env.PROPLINE_API_KEY)
    return {status:'not-configured',reason:'PropLine scheduled capture is disabled or its secret is absent.'};
  const daily=proplinePositive(env.PROPLINE_DAILY_REQUEST_LIMIT),
    hours=proplinePositive(env.PROPLINE_CAPTURE_INTERVAL_HOURS);
  if(!daily||daily>1000||!hours||hours>24)
    return {status:'not-configured',reason:'PropLine request limits are not configured.'};
  const interval=hours*3600_000,latest=await env.DB.prepare(
    "SELECT payload FROM forecast_archive WHERE kind='propline-capture-state' ORDER BY created DESC LIMIT 1").first();
  const previous=latest?JSON.parse(latest.payload):null;
  if(previous&&now-Date.parse(previous.attemptedAt)<interval)return {...previous,cacheHit:true};
  const attemptedAt=new Date(now).toISOString(),day=attemptedAt.slice(0,10);
  const spent=await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM forecast_archive WHERE kind='propline-capture-lease' AND created>=? AND created<?")
    .bind(day+'T00:00:00.000Z',new Date(Date.parse(day+'T00:00:00.000Z')+86_400_000).toISOString()).first();
  if(Number(spent?.n??0)>=daily)return {status:'budget-exhausted',reason:'Configured daily PropLine request limit reached.'};
  const bucket=Math.floor(now/interval),leaseId='propline-lease-v1/'+bucket;
  const lease=await env.DB.prepare(
    'INSERT OR IGNORE INTO forecast_archive (id,season,kind,created,kickoff,payload) VALUES (?,?,?,?,?,?)')
    .bind(leaseId,new Date(now).getUTCFullYear(),'propline-capture-lease',attemptedAt,attemptedAt,
      JSON.stringify({attemptedAt})).run();
  if(!lease.meta?.changes&&!lease.changes)return {status:'throttled',cacheHit:true};
  let capture=null,normalized=null,status='ok',reason=null;
  try {
    const directory=await proplineSleeperDirectory(fetcher);
    capture=await fetchPropLineSlate(env.PROPLINE_API_KEY,{fetcher,clock});
    normalized=normalizePropLine(capture.events,directory,{now:Date.parse(capture.capturedAt)});
    if(capture.missingMarkets)status='partial';
    if(!normalized.quotes.length)status='no-markets';
    for(let i=0;i<normalized.bundles.length;i+=40) {
      const batch=normalized.bundles.slice(i,i+40).map((bundle,j)=>{
        const id='propline-bundle-v1/'+bucket+'/'+(i+j);
        return env.DB.prepare('INSERT OR IGNORE INTO forecast_archive (id,season,kind,created,kickoff,payload) VALUES (?,?,?,?,?,?)')
          .bind(id,bundle.season,bundle.kind,bundle.capturedAt,bundle.kickoff,JSON.stringify(bundle));
      });
      await env.DB.batch(batch);
    }
  } catch(error) {status='failed';reason=error.message;}
  const state={kind:'propline-capture-state',status,reason,attemptedAt,
    capturedAt:status==='failed'?null:capture?.capturedAt??null,quota:capture?.quota??null,
    coverage:normalized?{events:normalized.stats.events,bundles:normalized.bundles.length,
      pairedQuotes:normalized.quotes.length,excludedSources:normalized.stats.excludedSources,
      unverifiedPlayers:normalized.stats.unverifiedPlayers,
      missingMarkets:capture.missingMarkets}:null};
  await env.DB.prepare(
    'INSERT OR IGNORE INTO forecast_archive (id,season,kind,created,kickoff,payload) VALUES (?,?,?,?,?,?)')
    .bind('propline-state-v1/'+bucket,new Date(now).getUTCFullYear(),state.kind,attemptedAt,
      attemptedAt,JSON.stringify(state)).run();
  return state;
}

// Archive reads never contact PropLine. The public API receives derived consensus only.
export async function readPropLineCapture(db,{asOf,eventId=null}={}) {
  const {results:states}=await db.prepare(
    "SELECT payload FROM forecast_archive WHERE kind='propline-capture-state' AND created<=?"+
    " AND json_extract(payload,'$.capturedAt') IS NOT NULL"+
    " AND json_extract(payload,'$.capturedAt')<=? ORDER BY created DESC LIMIT 1")
    .bind(asOf,asOf).all();
  const state=states[0];
  if(!state)return null;
  const capture=JSON.parse(state.payload),sql=
    "SELECT payload FROM forecast_archive WHERE kind='propline-bundle' AND created=?"+
    (eventId?" AND json_extract(payload,'$.eventId')=?":" AND kickoff>?")+
    " ORDER BY id LIMIT 5001";
  const args=eventId?[capture.capturedAt,eventId]:[capture.capturedAt,asOf];
  const {results}=await db.prepare(sql).bind(...args).all();
  const truncated=results.length>5000,bundles=results.slice(0,5000).map(r=>JSON.parse(r.payload));
  const quotes=bundles.flatMap(bundle=>bundle.pairs.flatMap(pair=>
    [['Over',pair.over,pair.overBookUpdatedAt,pair.overLastChangeAt],
      ['Under',pair.under,pair.underBookUpdatedAt,pair.underLastChangeAt]].map(
      ([selection,priceDecimal,bookUpdatedAt,lastChangeAt])=>({
        kind:'market-quote',provider:'PropLine',sourceType:'bookmaker',
        bookmaker:bundle.bookmaker,bookmakerName:bundle.bookmakerName,
        eventId:bundle.eventId,home:bundle.home,away:bundle.away,kickoff:bundle.kickoff,
        marketType:bundle.marketType,player:bundle.player,playerId:bundle.playerId,
        position:bundle.position,playerStatus:bundle.playerStatus??null,playerTeam:bundle.playerTeam,
        providerPlayerId:bundle.providerPlayerId,selection,line:pair.line,priceDecimal,
        sourceUpdatedAt:pair.sourceUpdatedAt,bookUpdatedAt,lastChangeAt,
        capturedAt:bundle.capturedAt}))));
  return {capture,bundles,truncated,quotes};
}
