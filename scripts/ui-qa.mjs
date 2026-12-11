import {spawn} from 'node:child_process';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';

const profile=resolve('.ui-browser-'+Date.now()),shots=resolve('ui-screenshots');
await mkdir(profile,{recursive:true});await mkdir(shots,{recursive:true});
const server=spawn(process.execPath,['server.mjs'],{windowsHide:true,stdio:'ignore'});
const browser=spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',['--headless=new','--disable-gpu','--no-sandbox','--disable-extensions',`--user-data-dir=${profile}`,'--remote-debugging-port=0','about:blank'],{windowsHide:true,stdio:'ignore'});
let ws;
try{
 let port;for(let i=0;i<100;i++){try{port=Number((await readFile(resolve(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]);if(port)break}catch{}await new Promise(r=>setTimeout(r,100))}
 if(!port)throw Error('Browser debugging port unavailable');
 const target=(await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(tab=>tab.type==='page');
 ws=new WebSocket(target.webSocketDebuggerUrl);const pending=new Map(),errors=[];let serial=1;
 ws.onmessage=e=>{const message=JSON.parse(e.data);if(message.method==='Runtime.exceptionThrown')errors.push(message.params.exceptionDetails.exception?.description||message.params.exceptionDetails.text);const request=pending.get(message.id);if(request){pending.delete(message.id);message.error?request.reject(Error(message.error.message)):request.resolve(message.result)}};
 await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject});
 const call=(method,params={})=>new Promise((resolve,reject)=>{const id=serial++;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}))});
 const evalJs=async expression=>{const result=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text);return result.result.value};
 const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const snap=async name=>writeFile(resolve(shots,name),Buffer.from((await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64'));
 await call('Page.enable');await call('Runtime.enable');
 await call('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
 await call('Page.navigate',{url:'http://127.0.0.1:4173/'});
 for(let i=0;i<70;i++){if(await evalJs('!!document.querySelector("[data-action=sample-league]")'))break;await pause(100)}
 if(!await evalJs('!!document.querySelector("[data-action=sample-league]")'))throw Error('Onboarding did not render');
 await snap('onboarding-desktop.png');
 await evalJs('document.querySelector("[data-action=sample-league]").click()');
 for(let i=0;i<70;i++){if(await evalJs('!!document.querySelector(".rv-home")'))break;await pause(100)}
 if(!await evalJs('!!document.querySelector(".rv-home")'))throw Error('Sample league did not load');
 await pause(350);
 const latest=Number(await evalJs('document.querySelector("#asof option:last-child")?.value||0'));
 if(latest>0){await evalJs('document.querySelector("[data-action=week-previous]").click()');await pause(150);if(!await evalJs(`document.querySelector('.rv-matchup')?.textContent.includes('Week ${latest}')`))throw Error('Previous week control did not show completed results');await evalJs('document.querySelector("[data-action=week-next]").click()');await pause(150);if(!await evalJs('document.querySelector("#asof").value==="current"'))throw Error('Next week control did not return to current week')}
 if(latest>0){await evalJs(`{const selector=document.querySelector('#asof');selector.value='${latest}';selector.dispatchEvent(new Event('change',{bubbles:true}))}`);await pause(180);if(!await evalJs(`document.querySelector('.rv-matchup')?.textContent.includes('Week ${latest}')`))throw Error('Latest completed week did not appear on Home');await snap('last-completed-week-desktop.png');await evalJs(`{const selector=document.querySelector('#asof');selector.value='current';selector.dispatchEvent(new Event('change',{bubbles:true}))}`);await pause(180)}
 const routes=['overview','matchups','standings','managers','roster','players','trades','boom','lab','market','history','rivalries'];
 const audit=async size=>{
   const rows=[];
   for(const route of routes){
     const clicked=await evalJs(`!!document.querySelector('[data-page="${route}"]')`);
     if(!clicked){rows.push({route,missingControl:true});continue}
     await evalJs(`document.querySelector('[data-page="${route}"]').click()`);await pause(230);
     const state=JSON.parse(await evalJs(`JSON.stringify({route:document.querySelector('#main')?.className,content:document.querySelector('#main')?.textContent?.trim().length||0,viewport:innerWidth,scroll:document.documentElement.scrollWidth,nav:!!document.querySelector('.premium-sidebar'),dock:!!document.querySelector('.mobile-dock')})`));
     rows.push({route,...state});
     if(['overview','matchups','standings','players','market','history'].includes(route))await snap(`${route}-${size}.png`);
   }
   return rows;
 };
 const desktop=await audit('desktop');
 console.log('desktop audit',JSON.stringify(desktop));
 await evalJs('document.querySelector("[data-page=overview]").click()');await pause(200);
 if(!await evalJs('document.querySelectorAll("[data-scroll-row=players]").length===2&&document.querySelectorAll("[data-scroll-row=slate]").length===2'))throw Error('Home carousel arrows missing');
 if(!await evalJs('Number(document.querySelector(".rv-lineup .rv-section-count")?.textContent.match(/\\d+/)?.[0])===document.querySelectorAll("[data-scroll-target=players] .rv-player-card").length'))throw Error('Lineup count does not match displayed starters');
 if(!await evalJs('Number(document.querySelector(".rv-lineup .rv-section-count")?.textContent.match(/· (\\d+) bench/)?.[1])===document.querySelectorAll("[data-scroll-target=bench] .rv-player-card").length'))throw Error('Bench count does not match displayed bench');
 if(!await evalJs('!document.querySelector(".rv-carousel .rv-scroll-controls button:not(:disabled)")||Math.abs((()=>{const a=document.querySelector(".rv-carousel .rv-scroll-controls button:not(:disabled)").getBoundingClientRect(),b=document.querySelector(".rv-carousel").getBoundingClientRect();return (a.top+a.bottom-b.top-b.bottom)/2})())<2'))throw Error('Carousel arrow is not vertically centered');
 if(!await evalJs('Number(document.querySelector(".rv-slate .rv-section-count")?.textContent.match(/\\d+ games/)?.[0].split(" ")[0])===document.querySelectorAll(".rv-market-card").length'))throw Error('NFL slate count does not match game cards');
 await evalJs('document.querySelectorAll("[data-scroll-row=players]")[1].click()');await pause(350);
 if(await evalJs('document.querySelector(".rv-player-scroller").scrollWidth>document.querySelector(".rv-player-scroller").clientWidth')&&!await evalJs('document.querySelector(".rv-player-scroller").scrollLeft>0'))throw Error('Player carousel arrow did not scroll');
 await evalJs('document.querySelector(".rv-slate")?.scrollIntoView({block:"center"})');await pause(150);await snap('overview-markets-desktop.png');
 await evalJs('document.querySelector(".rv-bench-group")?.scrollIntoView({block:"center"})');await pause(100);await snap('overview-bench-desktop.png');
 await evalJs('document.querySelector("[data-feed-filter=nfl]")?.click()');await pause(80);
 if(await evalJs('document.querySelectorAll(".rv-slate .rv-market-card").length>0')&&!await evalJs('document.querySelector("[data-feed-filter=nfl]")?.getAttribute("aria-pressed")==="true"'))throw Error('NFL slate feed filter did not activate');
 await evalJs('document.querySelector("[data-page=market]").click()');await pause(250);
 const game=await evalJs('!!document.querySelector(".market-game summary")');
 if(game){await evalJs('document.querySelector(".market-game summary").click()');if(!await evalJs('document.querySelector(".market-game").open'))throw Error('Market matchup did not expand')}
 await evalJs('document.querySelector("[data-page=standings]").click()');await pause(200);
 const chart=await evalJs('!!document.querySelector("svg.rv-spark")');
 if(chart){await evalJs('document.querySelector("svg.rv-spark").focus()');await call('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowRight',code:'ArrowRight'});if(!await evalJs('!!document.querySelector(".rv-chart-tooltip")'))throw Error('Chart keyboard tooltip missing')}
 await evalJs('document.querySelector("[data-page=overview]").click()');await pause(200);
 const starter=await evalJs('document.querySelector(".rv-player-card")?.dataset.player||null');
 if(starter){await evalJs('document.querySelector(".rv-player-card").click()');await pause(400);await snap('player-desktop.png');const opened=await evalJs('document.querySelector("#dialog").open');console.log('player desktop',await evalJs('JSON.stringify({open:document.querySelector("#dialog").open,logo:!!document.querySelector(".premium-player-logo"),portrait:!!document.querySelector(".premium-player-photo img:not(.premium-player-logo)"),tabs:document.querySelectorAll("[data-profile-tab]").length})'));if(opened){if(!await evalJs('document.querySelector(".rv-player-dialog").getBoundingClientRect().right>=document.documentElement.clientWidth-2'))throw Error('Desktop player profile is not anchored as a drawer');await evalJs('document.querySelector("svg.rv-spark")?.focus()');await call('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowRight',code:'ArrowRight'});if(await evalJs('!!document.querySelector("svg.rv-spark")')&&!await evalJs('!!document.querySelector(".rv-chart-tooltip")'))throw Error('Player chart keyboard tooltip missing');await evalJs('document.querySelector("#dialog [data-profile-tab=logs]")?.click()');console.log('player log tab',await evalJs('!document.querySelector("[data-profile-panel=logs]")?.hidden'));await evalJs('document.querySelector("#dialog [data-action=close]")?.click()')}else console.log('player exceptions',errors)}
 await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await pause(350);
 if(!await evalJs('getComputedStyle(document.querySelector(".premium-sync")).display!=="none"&&document.querySelector(".premium-sync").getBoundingClientRect().right<=innerWidth'))throw Error('Mobile Sync is hidden or outside the viewport');
 const mobile=await audit('mobile');
 await evalJs('document.querySelector(".mobile-dock [data-page=market]").click()');await pause(160);
 if(!await evalJs('document.querySelector(".screen-market")&&document.querySelector(".mobile-dock [data-page=market]").getAttribute("aria-current")==="page"'))throw Error('Mobile Markets dock route or active state failed');
 await evalJs('document.querySelector(".premium-menu")?.click()');
 if(!await evalJs('document.querySelector(".premium-app.sidebar-open")'))throw Error('Mobile sidebar did not open');
 await evalJs('document.querySelector(".premium-sidebar [data-page=lab]")?.click()');await pause(160);
 if(!await evalJs('document.querySelector(".screen-lab")'))throw Error('Playoff route was inaccessible after mobile dock update');
 await evalJs('document.querySelector("[data-page=overview]").click()');await pause(250);
 console.log('live matchup',await evalJs('JSON.stringify({week:document.querySelector(".rv-matchup header")?.textContent,scores:document.querySelector(".rv-matchup-body")?.textContent,projection:document.querySelector(".rv-projected-meta")?.textContent,notice:document.querySelector(".rv-matchup-projection")?.textContent,snapshot:document.querySelector("#main footer")?.textContent})'));
 await evalJs('document.querySelector(".rv-slate")?.scrollIntoView({block:"center"})');await pause(150);await snap('overview-markets-mobile.png');
 await evalJs('document.querySelector(".rv-bench-group")?.scrollIntoView({block:"center"})');await pause(100);await snap('overview-bench-mobile.png');
 if(await evalJs('!!document.querySelector(".rv-bench-card")')){await evalJs('document.querySelector(".rv-bench-card").click()');await pause(180);if(!await evalJs('document.querySelector(".rv-player-dialog")?.open'))throw Error('Bench player profile did not open');await evalJs('document.querySelector("#dialog [data-action=close]")?.click()')}
 if(await evalJs('!!document.querySelector(".rv-market-card")')&&!await evalJs('getComputedStyle(document.querySelector(".rv-market-teams")).display!=="none"&&document.querySelector(".rv-market-implied").getBoundingClientRect().width>0'))throw Error('Mobile scoring card hides its teams or implied scores');
 await evalJs('window.scrollTo(0,0)');await pause(100);
 await evalJs('document.querySelector(".rv-player-card")?.click()');await pause(200);
 if(!await evalJs('document.querySelector(".rv-player-dialog")?.open'))throw Error('Mobile player profile did not open');
 await snap('player-mobile.png');
 await evalJs('document.querySelector(".rv-player-dialog [data-profile-tab=markets]")?.click()');await pause(150);
 if(await evalJs('document.querySelector("[data-profile-panel=markets]")?.hidden'))throw Error('Mobile market profile tab stayed hidden');
 await evalJs('document.querySelector("#dialog [data-action=close]")?.click()');await pause(150);
 const dock=JSON.parse(await evalJs('JSON.stringify({buttons:document.querySelectorAll(".mobile-dock button").length,bottom:Math.round(innerHeight-document.querySelector(".mobile-dock").getBoundingClientRect().bottom),logos:[...document.querySelectorAll(".rv-player-card .rv-team-mark")].filter(img=>img.complete&&img.naturalWidth>0).length})'));
 const narrow=[];for(const width of [375,430]){await call('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:true});await pause(180);narrow.push(JSON.parse(await evalJs(`JSON.stringify({width:innerWidth,scroll:document.documentElement.scrollWidth,dockBottom:Math.round(innerHeight-document.querySelector('.mobile-dock').getBoundingClientRect().bottom)})`)))}
 console.log('narrow screens',JSON.stringify(narrow));
 console.log(JSON.stringify({desktop,mobile,dock,errors},null,2));
 if(errors.length||desktop.some(row=>row.missingControl||row.content<100||row.scroll>row.viewport+2)||mobile.some(row=>row.missingControl||row.content<100||row.scroll>row.viewport+2)||narrow.some(row=>row.scroll>row.width+2||row.dockBottom<0||row.dockBottom>30))process.exitCode=1;
}finally{ws?.close();browser.kill();server.kill()}
