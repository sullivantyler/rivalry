// Compact player id map (Sleeper id -> [espn_id, jersey number]) so the browser need not download Sleeper's full multi-megabyte player list.
// Sleeper's own directory lacks espn_id for most current players, so the DynastyProcess id table fills the gaps.
const ID_TABLE='https://raw.githubusercontent.com/dynastyprocess/data/master/files/db_playerids.csv';
function csvFields(line) {
  const out=[];let cur='',quoted=false;
  for(let i=0;i<line.length;i++){
    const ch=line[i];
    if(quoted){if(ch==='"'){if(line[i+1]==='"'){cur+='"';i++}else quoted=false}else cur+=ch}
    else if(ch==='"')quoted=true;
    else if(ch===','){out.push(cur);cur=''}
    else cur+=ch;
  }
  out.push(cur);return out;
}
export function espnIdsFromTable(csv) {
  const lines=String(csv).split(/\r?\n/).filter(Boolean),head=csvFields(lines[0]||''),sleeper=head.indexOf('sleeper_id'),espn=head.indexOf('espn_id'),map=new Map();
  if(sleeper<0||espn<0)return map;
  for(const line of lines.slice(1)){
    const fields=csvFields(line),sid=fields[sleeper],eid=fields[espn];
    if(/^\d+$/.test(sid||'')&&/^\d+$/.test(eid||''))map.set(sid,Number(eid));
  }
  return map;
}
export async function playerIdsAPI(request,ctx,fetcher=fetch) {
  const cache=globalThis.caches?.default,key=new Request(new URL(request.url).origin+'/api/player-ids?map=v2');
  const hit=await cache?.match(key);if(hit)return hit;
  const [directory,table]=await Promise.allSettled([
    fetcher('https://api.sleeper.app/v1/players/nfl',{signal:AbortSignal.timeout(25000)}).then(r=>{if(!r.ok)throw Error('Sleeper returned '+r.status);return r.json()}),
    fetcher(ID_TABLE,{signal:AbortSignal.timeout(25000)}).then(r=>{if(!r.ok)throw Error('Id table returned '+r.status);return r.text()}).then(espnIdsFromTable),
  ]);
  if(directory.status!=='fulfilled'&&table.status!=='fulfilled')throw Error('No player id source available');
  const sleeper=directory.status==='fulfilled'?directory.value:{},espn=table.status==='fulfilled'?table.value:new Map(),players={};
  for(const id of new Set([...Object.keys(sleeper),...espn.keys()])){
    const p=sleeper[id]||{},espnId=p.espn_id||espn.get(id)||null,number=p.number??null;
    if(espnId==null&&number==null)continue;
    players[id]=[espnId==null?null:Number(espnId),number];
  }
  const partial=directory.status!=='fulfilled'||table.status!=='fulfilled';
  const result=Response.json({players},{headers:{'Cache-Control':partial?'public, max-age=300':'public, max-age=21600'}});
  if(cache&&ctx?.waitUntil)ctx.waitUntil(cache.put(key,result.clone()));
  return result;
}
