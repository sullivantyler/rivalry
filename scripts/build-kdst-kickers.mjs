import {readFile,writeFile} from 'node:fs/promises';
import {latestKickerDepth} from '../dist/kdst-kickers.js';

const url='https://github.com/nflverse/nflverse-data/releases/download/depth_charts/depth_charts_2026.csv';
const path='dist/data/kdst-kickers.json';
try{
  const response=await fetch(url,{headers:{Range:'bytes=0-524287'},signal:AbortSignal.timeout(30000)});
  if(response.status!==206)throw Error(`Expected bounded HTTP 206; received ${response.status}`);
  const snapshot=latestKickerDepth(await response.text());
  let old=null;try{old=JSON.parse(await readFile(path,'utf8'));}catch(error){if(error.code!=='ENOENT')throw error;}
  const changed=JSON.stringify(snapshot)!==JSON.stringify(old);
  if(changed)await writeFile(path,JSON.stringify(snapshot));
  console.log(JSON.stringify({sourceTime:snapshot.capturedAt,starters:snapshot.starters.length,changed}));
}catch(error){
  // A failed update must not erase the last dated snapshot. The UI marks it stale.
  console.warn(`Kicker depth update unavailable: ${error.message}`);
}
