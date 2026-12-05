import {propMarkets} from './prop-model.js';
import {readPropLineCapture} from './propline.js';

const maxAge=15*60_000;
const countStats=new Set(['pass_td','rush_td','rec_td','rec','pass_int']);
const validTime=value=>Number.isFinite(Date.parse(value))?Date.parse(value):null;
const median=values=>{
  const sorted=[...values].sort((a,b)=>a-b),mid=Math.floor(sorted.length/2);
  return sorted.length?(sorted[mid]+sorted[Math.floor((sorted.length-1)/2)])/2:null;
};
export function fairOver(over,under) {
  if(!(Number.isFinite(over)&&over>1&&Number.isFinite(under)&&under>1))return null;
  const a=1/over,b=1/under;
  return a/(a+b);
}
function normalCdf(z) {
  const t=1/(1+.2316419*Math.abs(z));
  const tail=.3989422804014327*Math.exp(-z*z/2)*t*(.319381530+t*(-.356563782+t*(1.781477937+t*(-1.821255978+1.330274429*t))));
  return z>=0?1-tail:tail;
}
function normalQuantile(p) {
  let low=-8,high=8;
  for(let i=0;i<55;i++){const mid=(low+high)/2;if(normalCdf(mid)<p)low=mid;else high=mid;}
  return (low+high)/2;
}
function poissonOver(lambda,line) {
  const k=Math.floor(line);
  let term=Math.exp(-lambda),cdf=term,at=term;
  for(let n=1;n<=k;n++){term*=lambda/n;cdf+=term;at=term;}
  const over=1-cdf;
  return Number.isInteger(line)?over/(1-at):over;
}
function negativeBinomialOver(mean,shape,line) {
  const success=shape/(shape+mean),failure=mean/(shape+mean);
  let term=Math.exp(shape*Math.log(success)),cdf=term;
  for(let n=1;n<=Math.floor(line);n++){
    term*=((n-1+shape)/n)*failure;
    cdf+=term;
  }
  return 1-cdf;
}
function invertCountTail(tail,line,probability) {
  let low=.00001,high=100;
  for(let i=0;i<55;i++){
    const mid=(low+high)/2;
    if(tail(mid,line)<probability)low=mid;else high=mid;
  }
  return (low+high)/2;
}
function countFit(thresholds,tail) {
  const primary=thresholds.reduce((best,t)=>t.bookmakerCount>best.bookmakerCount?t:best);
  const mean=invertCountTail(tail,primary.line,primary.fairOver);
  const errors=thresholds.map(t=>Math.abs(tail(mean,t.line)-t.fairOver));
  const maxResidual=Math.max(...errors);
  const weightedError=thresholds.reduce((sum,t,i)=>sum+
    (t.bookmakerCount/primary.bookmakerCount)*errors[i]**2,0);
  return {mean,maxResidual,weightedError,
    primaryResidual:Math.abs(tail(mean,primary.line)-primary.fairOver)};
}
function fit(thresholds,stat) {
  // A single half-integer count line identifies a mean only under a Poisson
  // assumption. Integer push lines remain display-only.
  const usable=thresholds.filter(t=>!Number.isInteger(t.line)&&t.fairOver>.01&&t.fairOver<.99);
  if(!usable.length||(!countStats.has(stat)&&usable.length<2)||
    (usable.length===1&&(thresholds.length!==1||usable[0].disagreement>.06)))return null;
  const first=usable[0],last=usable.at(-1);
  if(usable.length>1&&(first.line>=last.line||first.fairOver<=last.fairOver))return null;
  if(countStats.has(stat)) {
    if(usable.some((t,i)=>i>0&&t.fairOver>=usable[i-1].fairOver))return null;
    const poisson=countFit(usable,poissonOver);
    let best=null;
    if(stat==='rec'&&usable.length>=3) {
      for(let shape=.25;shape<=128;shape*=1.18){
        const candidate=countFit(usable,(mean,line)=>negativeBinomialOver(mean,shape,line));
        if(!best||candidate.weightedError<best.weightedError)best={...candidate,shape};
      }
    }
    if(best&&best.primaryResidual<.001&&best.maxResidual<=.06&&best.shape>.25&&best.shape<128&&
      (poisson.maxResidual>.06||
        (best.weightedError*4<poisson.weightedError&&best.maxResidual*2<poisson.maxResidual)))
      return {distribution:'negative-binomial',expected:best.mean,
        estimatedUncertainty:Math.sqrt(best.mean+best.mean**2/best.shape),
        fitMaxResidual:best.maxResidual,estimationBasis:'multi-threshold negative-binomial fit'};
    if(poisson.primaryResidual<.001&&poisson.maxResidual<=.06)return {distribution:'poisson',expected:poisson.mean,
      estimatedUncertainty:Math.sqrt(poisson.mean),fitMaxResidual:poisson.maxResidual,
      estimationBasis:usable.length===1?'single-threshold Poisson assumption':'multi-threshold Poisson fit'};
    return null;
  }
  const z1=normalQuantile(1-first.fairOver),z2=normalQuantile(1-last.fairOver);
  const sd=(last.line-first.line)/(z2-z1),mean=first.line-z1*sd;
  if(!(sd>0&&sd<500&&mean>=0&&Number.isFinite(mean)))return null;
  if(usable.some(t=>Math.abs(1-normalCdf((t.line-mean)/sd)-t.fairOver)>.06))return null;
  return {distribution:'normal',expected:mean,estimatedUncertainty:sd};
}
const keyOf=q=>JSON.stringify([q.eventId,q.kickoff,q.home,q.away,
  q.playerId?String(q.playerId):q.player?.trim().toLowerCase(),q.marketType]);
export function consensus(quotes,{asOf=Date.now()}={}) {
  const time=typeof asOf==='number'?asOf:validTime(asOf);
  if(time===null||!Number.isFinite(time))return [];
  const groups=new Map();
  for(const q of quotes??[]) {
    if(!propMarkets[q.marketType]||!q.eventId||!q.player?.trim()||!q.home||!q.away||
      !Number.isFinite(q.line)||q.line<0)continue;
    const kickoff=validTime(q.kickoff),captured=validTime(q.capturedAt),updated=validTime(q.sourceUpdatedAt);
    if(kickoff===null||captured===null||updated===null||captured>time||updated>time||
      updated>captured||updated>=kickoff)continue;
    const key=keyOf(q);
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(q);
  }
  return [...groups.values()].map(rows=>{
    const sample=rows[0],stat=propMarkets[sample.marketType],candidates=new Map();
    for(const q of rows) {
      if(q.sourceType!=='bookmaker'||q.suspended||q.status==='suspended'||
        !q.bookmaker||!['Over','Under'].includes(q.selection)||
        !(Number.isFinite(q.priceDecimal)&&q.priceDecimal>1))continue;
      const updated=validTime(q.sourceUpdatedAt);
      if(time-updated>maxAge)continue;
      const k=JSON.stringify([q.provider,q.bookmaker,q.line,q.sourceUpdatedAt]);
      if(!candidates.has(k))candidates.set(k,{});
      const side=candidates.get(k);
      if(!side[q.selection]||validTime(q.capturedAt)>validTime(side[q.selection].capturedAt))
        side[q.selection]=q;
    }
    const latest=new Map();
    for(const sides of candidates.values()) {
      const over=sides.Over,under=sides.Under;
      if(!over||!under||over.capturedAt!==under.capturedAt)continue;
      const probability=fairOver(over.priceDecimal,under.priceDecimal);
      if(probability===null)continue;
      const k=JSON.stringify([over.bookmaker,over.line]);
      if(!latest.has(k)||validTime(over.sourceUpdatedAt)>validTime(latest.get(k).sourceUpdatedAt))
        latest.set(k,{provider:over.provider,bookmaker:over.bookmaker,bookmakerName:over.bookmakerName,
          line:over.line,over:over.priceDecimal,under:under.priceDecimal,
          fairOver:probability,sourceUpdatedAt:over.sourceUpdatedAt,capturedAt:over.capturedAt});
    }
    const selected=[...latest.values()].sort((a,b)=>a.line-b.line||a.bookmaker.localeCompare(b.bookmaker));
    const byLine=new Map();
    for(const q of selected){if(!byLine.has(q.line))byLine.set(q.line,[]);byLine.get(q.line).push(q);}
    const thresholds=[...byLine].sort((a,b)=>a[0]-b[0]).map(([line,items])=>({
      line,pushRule:Number.isInteger(line)?'push-at-line':'no-push',
      fairOver:median(items.map(q=>q.fairOver)),bookmakerCount:items.length,
      disagreement:items.length>1?Math.max(...items.map(q=>q.fairOver))-Math.min(...items.map(q=>q.fairOver)):null}));
    const books=new Set(selected.map(q=>q.bookmaker));
    const maxBooks=Math.max(0,...thresholds.map(t=>t.bookmakerCount));
    const preferred=thresholds.filter(t=>t.bookmakerCount===maxBooks);
    const line=preferred[Math.floor((preferred.length-1)/2)]?.line??null;
    const primary=thresholds.find(t=>t.line===line);
    const model=fit(thresholds,stat);
    return {eventId:sample.eventId,home:sample.home,away:sample.away,kickoff:sample.kickoff,
      player:sample.player,playerId:sample.playerId??null,
      position:sample.position??null,playerStatus:sample.playerStatus??null,
      playerTeam:sample.playerTeam??null,
      marketType:sample.marketType,stat,asOf:new Date(time).toISOString(),
      status:!selected.length?'unavailable':model?'available':'partial',
      consensusLine:line,noVigOverProbability:primary?.fairOver??null,
      marketDisagreement:primary?.disagreement??null,
      lowestLine:thresholds[0]?.line??null,highestLine:thresholds.at(-1)?.line??null,
      bookmakerCount:books.size,thresholds,quotes:selected,
      distribution:model?.distribution??null,expected:model?.expected??null,
      estimationBasis:model?.estimationBasis??null,
      fitMaxResidual:model?.fitMaxResidual??null,
      estimatedUncertainty:model?.estimatedUncertainty??null,
      uncertaintyMeaning:model?model.distribution==='normal'?'modeled standard deviation':'modeled standard deviation':null,
      freshness:selected.length?'current':rows.some(q=>q.sourceType==='bookmaker')?'stale':'unavailable',
      coverage:selected.length?`${books.size} bookmaker${books.size===1?'':'s'}, ${thresholds.length} threshold${thresholds.length===1?'':'s'}`:'No valid paired quotes'};
  }).sort((a,b)=>a.eventId.localeCompare(b.eventId)||a.player.localeCompare(b.player)||a.stat.localeCompare(b.stat));
}

export async function marketConsensusAPI(request,env) {
  if(!env.DB)return Response.json({status:'unavailable',markets:[],reason:'Market database unavailable.'},{status:503});
  const url=new URL(request.url),asOf=url.searchParams.get('asOf')??new Date().toISOString();
  const time=validTime(asOf);
  if(time===null)return Response.json({error:'Invalid asOf timestamp.'},{status:400});
  const eventId=url.searchParams.get('eventId');
  if(eventId!==null&&!/^[a-zA-Z0-9_-]{1,100}$/.test(eventId))
    return Response.json({error:'Invalid event ID.'},{status:400});
  const cutoff=new Date(time).toISOString();
  const propline=await readPropLineCapture(env.DB,{asOf:cutoff,eventId});
  if(propline) {
    const markets=consensus(propline.quotes,{asOf:time}).map(m=>{
      const names=[...new Set(m.quotes.map(q=>q.bookmakerName??q.bookmaker))];
      return {...m,
        source:'PropLine',bookmakerNames:names,
        providerObservedAt:m.quotes.reduce((v,q)=>q.sourceUpdatedAt>v?q.sourceUpdatedAt:v,'')||null,
        bookmakerPublishedAt:m.quotes.reduce((v,q)=>q.bookUpdatedAt&&q.bookUpdatedAt>v?q.bookUpdatedAt:v,'')||null,
        // Raw price ladders remain in private D1 bundles, not the public response.
        quotes:[],thresholds:[]};
    });
    const latest=propline.quotes.reduce((v,q)=>q.sourceUpdatedAt>v?q.sourceUpdatedAt:v,'');
    const feedStatus=!propline.quotes.length?'no-coverage':
      !markets.some(m=>m.freshness==='current')?'stale':
      propline.truncated||propline.capture.status==='partial'?'partial':'current';
    return Response.json({status:propline.truncated?'partial':
      markets.some(m=>m.status!=='unavailable')?'available':'unavailable',
      asOf:cutoff,eventId:eventId??null,truncated:propline.truncated,markets,
      feed:{status:feedStatus,source:'PropLine',timestampKind:'provider-observed',
        latestBookmakerUpdate:latest||null,lastCapture:propline.capture.capturedAt,
        coverage:propline.capture.coverage,bookmakerCount:new Set(
          propline.quotes.map(q=>q.bookmaker)).size,
        originalBookTimestampCount:propline.quotes.filter(q=>q.bookUpdatedAt).length}},
      {headers:{'cache-control':'public, max-age=60'}});
  }
  const sql="SELECT payload FROM forecast_archive WHERE kind='market-quote' AND created<=?"+
    (eventId?' AND json_extract(payload,\'$.eventId\')=?':' AND kickoff>?')+
    ' ORDER BY created DESC,id LIMIT 5001';
  const args=eventId?[cutoff,eventId]:[cutoff,cutoff];
  const {results}=await env.DB.prepare(sql).bind(...args).all();
  const truncated=results.length>5000;
  const quotes=results.slice(0,5000).map(r=>JSON.parse(r.payload));
  const markets=consensus(quotes,{asOf:time});
  const {results:stateRows}=await env.DB.prepare("SELECT payload FROM forecast_archive WHERE kind='market-capture-state' AND created<=? ORDER BY created DESC LIMIT 1").bind(cutoff).all();
  const stateRow=stateRows[0];
  const state=stateRow?JSON.parse(stateRow.payload):null;
  const latestBookmakerUpdate=quotes.reduce((latest,q)=>q.sourceType==='bookmaker'&&
    validTime(q.sourceUpdatedAt)!==null&&(!latest||q.sourceUpdatedAt>latest)?q.sourceUpdatedAt:latest,null);
  const bookmakerCount=new Set(quotes.filter(q=>q.sourceType==='bookmaker').map(q=>q.bookmaker)).size;
  const feedStatus=!env.ODDS_API_KEY?'not-configured':state?.status==='failed'?'provider-unavailable':
    !quotes.length?'no-coverage':!markets.some(m=>m.freshness==='current')?'stale':
    state?.coverage?.partial||truncated||!markets.some(m=>m.status!=='unavailable')?'partial':'current';
  return Response.json({status:truncated?'partial':markets.some(m=>m.status!=='unavailable')?'available':'unavailable',
    asOf:cutoff,eventId:eventId??null,truncated,markets,
    feed:{status:feedStatus,latestBookmakerUpdate,lastCapture:state?.capturedAt??null,
    coverage:state?.coverage??null,bookmakerCount,source:'The Odds API',
    timestampKind:'provider-observed'}},
    {headers:{'cache-control':'public, max-age=60'}});
}
