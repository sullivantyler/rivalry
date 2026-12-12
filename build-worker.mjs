import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises';
import path from 'node:path';
const root=new URL('./dist/',import.meta.url);
const assets={};
async function collect(dir,base='') {
  for(const entry of await readdir(dir,{withFileTypes:true})) {
    if(entry.name.startsWith('.') || ['client','server'].includes(entry.name)) continue;
    const name=base+'/'+entry.name;
    if(entry.isDirectory()) await collect(new URL(entry.name+'/',dir),name);
    else if(['.json','.js','.html','.css','.svg','.txt'].includes(path.extname(name))) assets[name]=await readFile(new URL(entry.name,dir),'utf8');
  }
}
await collect(root);
const scoringSource=(await readFile('dist/player-market-projection.js','utf8'))
  .replace(/^\uFEFF/,'').replace(/^import .*?;\r?\n/gm,'').replace(/^export /gm,'');
const scoringBundle='const scoreMarketStats=(()=>{'+scoringSource+'\nreturn scoreMarketStats;})();';
const modules=await Promise.all(['dist/adaptive.js','dist/nfl-teams.js','worker/matchups.js','worker/prop-model.js','worker/market-data.js','worker/propline.js','worker/market-consensus.js','worker/ledger.js','worker/exchange.js','worker/game-history.js','worker/weather.js','worker/kdst-input-archive.js','worker/projection-accuracy.js','worker/live-games.js','worker/player-ids.js'].map(f=>readFile(f,'utf8')));
const bundle=scoringBundle+'\n'+modules.map(code=>code.replace(/^\uFEFF/,'').replace(/^import .*?;\r?\n/gm,'').replace(/^export /gm,'')).join('\n');
const worker=bundle+'\nconst assets='+JSON.stringify(assets)+';\n'+
`export default { async fetch(request,env,ctx) {
  const pathname=new URL(request.url).pathname;
  if(pathname==='/api/kdst-status' && request.method==='GET') return reply(kdstOperationalStatus(env));
  if(pathname==='/api/market-quotes' && request.method==='GET') {try{return await marketQuotesAPI(env,Date.now(),Number(new URL(request.url).searchParams.get('offset')||0));}catch(error){console.error('market-quotes query failed',error);return reply({status:'unavailable',reason:/exceeded D1.*daily row read limit/i.test(String(error?.message))?'Cloudflare D1 daily read limit reached. Cached sportsbook observations will return when access resets.':'Market quote archive temporarily unavailable.',quotes:[]},503);}}
  if(pathname==='/api/market-consensus' && request.method==='GET') {try{return await marketConsensusAPI(request,env);}catch{return reply({status:'unavailable',markets:[]},503);}}
  if(pathname==='/api/market-accuracy' && request.method==='GET') {try{return await projectionAccuracyAPI(request,env);}catch{return reply({status:'unavailable',reason:'Accuracy archive is temporarily unavailable.'},503);}}
  if(pathname==='/api/market-projections' && request.method==='GET') {try{return await cachedMarketProjectionSnapshotsAPI(request,env);}catch(error){console.error('market-projections query failed',error);return reply({status:'unavailable',reason:/exceeded D1.*daily row read limit/i.test(String(error?.message))?'Cloudflare D1 daily read limit reached. Archived estimates will return when access resets.':'Projection archive temporarily unavailable.',snapshots:[]},503);}}
  if(pathname==='/api/market-accuracy/register') {try{return await registerProjectionLeague(request,env);}catch{return reply({error:'League registration is temporarily unavailable.'},503);}}
  if(pathname==='/api/game-lines' && request.method==='GET') {try{return await gameHistoryAPI(request,env);}catch{return reply({error:'Game line history is temporarily unavailable.'},503);}}
  if(pathname==='/api/game-weather' && request.method==='GET') {try{return await gameWeatherAPI(request,env);}catch{return Response.json({status:'unavailable',reason:'Weather is temporarily unavailable.'},{status:503});}}
  if(pathname==='/api/player-ids' && request.method==='GET') {try{return await playerIdsAPI(request,ctx);}catch{return Response.json({error:'Player ids unavailable.'},{status:503});}}
  if(pathname==='/api/nfl-games' && request.method==='GET') {try{return await nflGamesAPI(request,ctx);}catch{return Response.json({error:'NFL game status unavailable.'},{status:503});}}
  if(pathname==='/api/market-history') {try{return await marketHistory(request,env,JSON.parse(assets['/data/exchange.json']));}catch{return reply({error:'Market history is temporarily unavailable.'},503);}}
  if(pathname==='/api/player-market-snapshot') {try{return await exchangeAPI(env);}catch{return reply({...JSON.parse(assets['/data/exchange.json']),cached:true,stale:true});}}
  if(pathname.startsWith('/api/')) {
    try {return await ledgerAPI(request,env,JSON.parse(assets['/data/forecast-seed.json']),ctx);}
    catch {return reply({error:'The forecast archive is temporarily unavailable.'},503);}
  }
  const key=pathname==='/'?'/index.html':pathname;
  const asset=Object.hasOwn(assets,key)?assets[key]:null;
  if(asset==null)return new Response('Not found',{status:404});
  return new Response(request.method==='HEAD'?null:asset,{headers:{'content-type':({'js':'text/javascript','html':'text/html','css':'text/css','json':'application/json','svg':'image/svg+xml'})[key.split('.').pop()]+'; charset=utf-8'}});
}, async scheduled(event,env,ctx) {
  await Promise.allSettled([env.ODDS_CAPTURE_ENABLED==='true'?captureMarketQuotes(env):Promise.resolve(),
    env.PROPLINE_CAPTURE_ENABLED==='true'&&env.PROPLINE_API_KEY?
      capturePropLine(env).then(()=>runProjectionCapture(env)).catch(()=>{}):Promise.resolve(),
    exchangeAPI(env),env.KDST_ARCHIVE_ENABLED==='true'?captureKdstPregameInputs(env,{venueMap:JSON.parse(assets['/data/weather-venues.json']),
      kickerData:JSON.parse(assets['/data/kdst-kickers.json'])}):Promise.resolve({status:'paused',reason:env.KDST_ARCHIVE_STATUS||'D1 quota health not verified.'})]);
  await evaluateProjectionResults(env).catch(()=>{});
}};`;
await mkdir(new URL('server/',root),{recursive:true});
await writeFile(new URL('server/index.js',root),worker);
console.log('Bundled '+Object.keys(assets).length+' assets and forecast API.');

