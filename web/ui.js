'use strict'
const $=id=>document.getElementById(id),make=(tag,cls='',text='')=>{const e=document.createElement(tag);e.className=cls;e.textContent=text;return e}
const icons={
 Comms:"M3 4h18v13H8l-5 4zM8 10h.1M12 10h.1M16 10h.1", Link:"M7 2h10v20H7zM10 18h4",
 Nexus:'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M2 12h20M12 2c3 3 4 6 4 10s-1 7-4 10M12 2c-3 3-4 6-4 10s1 7 4 10',
 Chat:'M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-9l-6 4v-4q-2 0-2-2V7q0-3 3-3zM7 10h.1M12 10h.1M17 10h.1',
 Photo:'M3 4h18v16H3zM3 17l6-6 5 5 3-3 4 4M16 8h.1',
 Media:'M9 17V5l12-3v13M9 17a3 3 0 1 1-3-3h3M21 15a3 3 0 1 1-3-3h3',
 Overview:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 Performance:'M2 13h5l3-9 4 16 3-7h5',
 Storage:'M4 5h16l2 10v4H2v-4zM2 14h20M6 16.5h.1M10 16.5h.1',
 Frost:'M12 1v22M3 7l18 10M3 17 21 7M8 3l4 3 4-3M8 21l4-3 4 3M3 11l4-2-1-5M21 13l-4 2 1 5M3 13l4 2-1 5M21 11l-4-2 1-5',
 Games:'M8 6h8q4 0 5 6l1 5q-1 5-6-1H8q-5 6-6 1l1-5q1-6 5-6zM6 11h4M8 9v4M15 12h.1M18 10h.1',
 Reminders:'M5 17h14l-2-4V9a5 5 0 0 0-10 0v4zM10 20q2 3 4 0M12 2v2',
 Settings:'M4 6h8m4 0h4M4 12h3m4 0h9M4 18h9m4 0h3M12 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0M7 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0M13 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
 prev:'M5 5v14M19 5 8 12l11 7z',next:'M19 5v14M5 5l11 7-11 7z',play:'M4 5v14l10-7zM17 6v12M21 6v12',up:'M3 9h4l5-4v14l-5-4H3zM15 12h7M18.5 8.5v7',down:'M3 9h4l5-4v14l-5-4H3zM15 12h7',mute:'M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6'}
function icon(key){const n=make('span');n.innerHTML='<svg aria-hidden="true" focusable="false" style="display:block" width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" fill="none" stroke-width="1.8"><path d="'+icons[key]+'"/></svg>';return n.firstChild}
let tid
function toast(text){clearTimeout(tid);$('toast').textContent=text;$('toast').hidden=false;tid=setTimeout(()=>$('toast').hidden=true,5500)}
function read(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}}
function save(key,val){try{localStorage.setItem(key,JSON.stringify(val));return true}catch{toast('Local storage is full or disabled. Changes may not persist.');return false}}
const bridge=window.chrome?.webview,requests=new Map()
let sequence=0
bridge?.addEventListener('message',e=>{
 const {id,result}=e.data,task=requests.get(id)
 if(!task)return
 clearTimeout(task.timer);requests.delete(id)
 if(result?.error)task.reject(Error(result.error));else task.resolve(result)
})
function api(key,data={}){
 return new Promise((resolve,reject)=>{
  if(!bridge)return reject(Error('Open Sunny.exe to use the desktop controls.'))
  const id=++sequence
  const timer=setTimeout(()=>{requests.delete(id);reject(Error('No response from '+key+'. Try again.'))},key==='updates'?900000:['add','launch','login'].includes(key)?300000:key==='apply'?60000:key==='music'&&data.cmd==='albumart'?24000:14000)
  requests.set(id,{resolve,reject,timer});bridge.postMessage({id,key,data})
 })
}
function command(path,data){api(path,data).catch(e=>toast(e.message))}
for(const page of ['Overview','Performance','Storage','Frost','Media','Games','Comms','Reminders']){
 const b=make('button','',page);b.dataset.page=b.dataset.icon=page;document.querySelector('nav').append(b)
}
const chatButton=make('button','','Sunny')
chatButton.prepend(icon('Chat'))
chatButton.onclick=()=>command('chat',{base:getComputedStyle(document.body).getPropertyValue('--base').trim(),surface:getComputedStyle(document.body).getPropertyValue('--surface').trim(),ice:getComputedStyle(document.body).getPropertyValue('--ice').trim()})
document.querySelector('nav').append(chatButton)
$('browserChat').onclick=()=>chatButton.click()
function siteTheme(){return Object.fromEntries(['base','surface','ice'].map(k=>[k,getComputedStyle(document.body).getPropertyValue('--'+k).trim()]))}
const workspacePages=new Set(['Overview','Performance','Storage','Frost','Media','Games','Reminders','Settings','Comms','Chat','Nexus']);
const restoreWorkspace= $('restoreWorkspace');
restoreWorkspace.checked=read('restoreWorkspace',true)===true;
const startupWorkspace=read('lastWorkspace','Overview');
let workspaceReady=false,hostCovered=false;
let currentWorkspacePage='Overview';
window.sunnyCurrentWorkspace=()=>currentWorkspacePage;
function rememberWorkspace(page){
 if(workspaceReady&&restoreWorkspace.checked&&workspacePages.has(page)&&read('lastWorkspace','Overview')!==page)save('lastWorkspace',page);
}
window.sunnyRememberWorkspace=rememberWorkspace;
restoreWorkspace.onchange=()=>{save('restoreWorkspace',restoreWorkspace.checked);if(restoreWorkspace.checked)rememberWorkspace(currentWorkspacePage)};
window.sunnyHostCovered=covered=>{
 if(hostCovered===covered)return;
 hostCovered=covered;
 if(covered)window.sunnyClearGameHover?.();else if(!$('Games').hidden)window.sunnyRestoreGameScene?.();
 window.refreshTelemetry?.();window.sunnyMusicWake?.();
 dispatchEvent(new Event('sunnyhostvisibility'));
};
window.sunnyIsHostCovered=()=>hostCovered;
let gameScanned=false
function show(page){
 if(!workspacePages.has(page)||page==='Chat'||page==='Nexus')return;
 currentWorkspacePage=page;
 if(page!=='Games'){window.sunnyClearGameHover?.();window.sunnyCloseGameControls?.()}
 document.querySelectorAll('section').forEach(s=>{const hidden=s.id!==page;if(s.hidden!==hidden)s.hidden=hidden})
 document.querySelectorAll('aside [data-page]').forEach(b=>{b.classList.toggle('active',b.dataset.page===page);b.setAttribute('aria-current',b.dataset.page===page?'page':'false')})
 $('title').textContent=page;rememberWorkspace(page);scrollTo(0,0)
 if(window.resonance)window.resonance(page==='Media')
 if(page==='Comms')command('discord',siteTheme());
 if(page==='Settings'){getPrefs()}
 if(window.refreshTelemetry)window.refreshTelemetry()
 window.sunnyMusicWake?.()
 if(page==='Games'){if(!gameScanned)loadGames();else window.sunnyRestoreGameScene?.()}
}
document.querySelectorAll('[data-page]').forEach(b=>{if(b.dataset.icon)b.prepend(icon(b.dataset.icon));b.onclick=()=>show(b.dataset.page)})
function compact(on){document.body.classList.toggle('compact',on);$('compact').hidden=!on;$('compact').textContent='Full view';show('Overview');save('compact',on)}
$('compact').onclick=()=>compact(!document.body.classList.contains('compact'))
compact(read('compact',false))
let purrTimer
$('ruby').onclick=()=>{$('kitty').showModal();$('pet').click()}
$('byeRuby').onclick=()=>$('kitty').close()
$('kitty').onclick=e=>{if(e.target===$('kitty'))$('kitty').close()}
$('pet').onclick=()=>{
 const n=Number(read('rubyPets',0))+1
 save('rubyPets',n);$('pets').textContent='Purrrr  ·  '+n+(n===1?' pet':' pets')+'  ♥'
 $('purr').textContent='Purrrrr ♥';clearTimeout(purrTimer);purrTimer=setTimeout(()=>$('purr').textContent='Desk buddy',2500)
 if(document.body.classList.contains('quiet'))return
 const heart=make('span','heart','♥');$('pet').append(heart)
 heart.animate([{opacity:0,transform:'translateY(0) scale(.6)'},{opacity:1,offset:.25},{opacity:0,transform:'translateY(-60px) scale(1.35)'}],{duration:980}).onfinish=()=>heart.remove()
}
$('name').value=read('name','Tyler')
function greeting(){
 const now=new Date(),hour=now.getHours()
 const values={hello:'Good '+(hour<12?'morning':hour<18?'afternoon':'evening')+($('name').value.trim()?', '+$('name').value.trim():'')+'.',date:now.toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric'}),clock:now.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})};
 for(const [id,value] of Object.entries(values))if($(id).textContent!==value)$(id).textContent=value
}
$('name').oninput=()=>{save('name',$('name').value);greeting()}
function wall(v){$('hero').style.setProperty('--wall',v==='midnight'?'linear-gradient(140deg,#142638,#276c90 60%,#927bc8)':/^data:image\/(jpeg|png|webp);base64,[\w+/=]+$/.test(v)?'url("'+v+'")':'url("/eva/moon.jpg")')}
let bannerURL,wallVersion=0
async function setBanner(v){
 const version=++wallVersion
 if(bannerURL)URL.revokeObjectURL(bannerURL)
 if(v!=='customHD')return wall(v)
 const file=await imageStore('banner').catch(()=>null)
 if(version!==wallVersion||!file)return
 bannerURL=URL.createObjectURL(file)
 $('hero').style.setProperty('--wall','url("'+bannerURL+'")')
}
setBanner(read('wall','rei'))
function setWall(v){if(save('wall',v)){setBanner(v);dispatchEvent(new Event('wallchange'));show('Overview')}}
$('reset').onclick=()=>setWall('rei');$('plain').onclick=()=>setWall('midnight');$('pick').onclick=()=>choosePhoto('banner',()=>setWall('customHD'))
for(const [k,label] of Object.entries({down:'Volume down',prev:'Previous track',play:'Play or pause',next:'Next track',up:'Volume up',mute:'Toggle mute'})){
 const b=make('button',k==='play'?'primary':'');b.title=label;b.setAttribute('aria-label',label);b.append(icon(k));b.dataset.action=k;b.onclick=()=>control(k);$('media').append(b)
}
const histories={CPU:[],GPU:[],RAM:[]}
function chart(vals,existing){
 const box=existing?.classList.contains('spark')?existing:make('div','spark')
 if(!box.firstChild)box.innerHTML='<svg width="100%" height="100%" viewBox="0 0 100 42" preserveAspectRatio="none"><path d="M0 40H100M0 20H100" stroke="#273a50" stroke-dasharray="2 3" fill="none"/><path stroke="var(--ice)" vector-effect="non-scaling-stroke" stroke-width="2" fill="none"/><circle cx="99" r="1.6" fill="var(--ice)"/></svg>';
 const curve=box.querySelector('path:last-of-type'),dot=box.querySelector('circle');
 if(!vals.length){curve.setAttribute('d','');dot.setAttribute('visibility','hidden');return box}
 const pts=vals.map((v,i)=>[100-(vals.length-i-1)*100/29,39-.37*v])
 let path='M'+pts[0]
 for(let i=1;i<pts.length;i++){const [x,y]=pts[i],prev=pts[i-1],m=(x+prev[0])/2;path+=' C'+m+','+prev[1]+' '+m+','+y+' '+x+','+y}
 curve.setAttribute('d',path);dot.setAttribute('cy',39-.37*vals.at(-1));dot.removeAttribute('visibility');return box
}
let latestStats=null;
function stats(data,record=true){
 if(record){latestStats=data;window.linkStats?.(data)}
 const {cpu,gpu,ram}=data,drives=Array.isArray(data.drives)?data.drives:[]
 const v=[['CPU',cpu,(data.name||'CPU unavailable').replace('AMD ','').split(' 12-Core')[0],data.name],['GPU',gpu?.load,gpu?gpu.name.replace('NVIDIA GeForce ','')+' · '+(gpu.temp??'—')+' °C':'No NVIDIA reading',gpu?gpu.name+' · '+(gpu.temp??'—')+' °C · '+(gpu.used??'—')+' / '+(gpu.total??'—')+' GB VRAM':'No NVIDIA reading'],['RAM',ram?.load,ram?ram.used+' / '+ram.total+' GB':'Memory unavailable']]
 if(record)for(const [k,n] of v)if(Number.isFinite(n)){histories[k].push(n);if(histories[k].length>30)histories[k].shift()}
 if(document.hidden||hostCovered)return;
 for(const id of ['stats','detail']){
  const wrap=$(id)
  if(wrap.closest('section')?.hidden)continue;
  if(!wrap.children.length)for(const [key] of v){
   const card=make(id==='stats'?'button':'article','stat');card.append(make('span','kind',key),make('strong'),make('small'),make('div'))
   if(id==='stats')card.onclick=()=>{if(document.body.classList.contains('compact'))compact(false);show('Performance')}
   wrap.append(card)
  }
  v.forEach(([key,n,desc,long],i)=>{const x=wrap.children[i];x.children[1].textContent=Number.isFinite(n)?n+'%':'—';x.children[2].textContent=id==='detail'&&long?long:desc;const next=chart(histories[key],x.lastChild)
   if(next!==x.lastChild)x.lastChild.replaceWith(next)
  })

 }
 for(const id of ['drives','allDrives']){
  const wrap=$(id);if(wrap.closest('section')?.hidden)continue;const signature=JSON.stringify(drives);if(wrap.dataset.drives===signature)continue;wrap.dataset.drives=signature;wrap.replaceChildren()
  if(!drives.length)wrap.append(make('p','','No local drives reported.'))
  for(const d of drives){
   const pct=Number.isFinite(d.free)&&Number.isFinite(d.total)&&d.total>0?Math.max(0,Math.min(100,d.free/d.total*100)):0,b=make('button','drive'),line=make('div','line'),track=make('div','track'),bar=make('span',pct<10?'low':'')
   b.title='Open '+d.drive+' in Explorer';line.append(make('span','',d.drive),make('small','',d.free+' GB free of '+d.total+' GB'));bar.style.width=(100-pct)+'%';track.append(bar);b.append(line,track);b.onclick=()=>command('drive',{drive:d.drive});wrap.append(b)
  }
 }
}
let pending=false,timer,lastTelemetry=0
function telemetryVisible(){return !hostCovered&&(!$('Overview').hidden||!$('Performance').hidden||!$('Storage').hidden)}
function telemetryDelay(){return window.SunnyActivityPolicy?.telemetryDelay({hidden:document.hidden,phone:!!window.phoneLinked,visible:telemetryVisible()})??(window.phoneLinked||!document.hidden&&telemetryVisible()?4000:30000)}
window.refreshTelemetry=()=>{
 if(telemetryVisible()&&!document.hidden&&latestStats)stats(latestStats,false);
 if(pending)return;
 if(window.phoneLinked||!document.hidden&&telemetryVisible()){
  if(performance.now()-lastTelemetry>3000)poll();
  else{clearTimeout(timer);timer=setTimeout(poll,Math.max(0,4000-(performance.now()-lastTelemetry)))}
 }else{clearTimeout(timer);timer=setTimeout(poll,telemetryDelay())}
};
document.addEventListener('visibilitychange',()=>window.refreshTelemetry())
async function poll(){
 if(pending)return
 pending=true;clearTimeout(timer);$('retry').disabled=true;lastTelemetry=performance.now()
 let reason=''
 try{
  const d=await api('stats')
  stats(d)
  reason=(d.issues||[]).join('  /  ')
  $('connection').textContent=d.windows?(reason?'Partial':'Live'):'Windows required'
  $('connection').classList.toggle('ok',d.windows&&!reason)
 }catch(e){
  reason=e.message
  $('connection').textContent='Offline';stats({drives:[]});$('connection').classList.remove('ok')
 }finally{
  $('why').textContent=reason;$('notice').hidden=!reason
  pending=false;$('retry').disabled=false;timer=setTimeout(poll,telemetryDelay())
 }
}
$('retry').onclick=poll
$('manage').onclick=()=>command('storage')
let library=[],added=[],artURLs=[]
const gamePolicy=SunnyGamePolicy,gameCards=new Map()
let selectedGame=read('selectedGame',''),gameFavorites=read('gameFavorites',[]),gameRecent=read('gameRecent',{})
if(!Array.isArray(gameFavorites))gameFavorites=[]
if(!gameRecent||typeof gameRecent!=='object'||Array.isArray(gameRecent))gameRecent={}
let selectedJob=null,favoritesOnly=false,scanningGames=false,lastCinemaKey=''
const pendingCovers=[]
let activeCovers=0
function enqueueCover(job,priority=false){
 if(!job||!job.card.isConnected)return
 if(priority&&job.status==='queued'){
  const index=pendingCovers.indexOf(job);if(index>=0){pendingCovers.splice(index,1);pendingCovers.unshift(job);nextCover()}
  return
 }
 if(job.status!=='idle')return
 job.status='queued'
 if(priority)pendingCovers.unshift(job);else pendingCovers.push(job)
 nextCover()
}
function nextCover(){
 if(document.hidden||hostCovered||$('Games').hidden)return;
 while(activeCovers<3&&pendingCovers.length){
  const job=pendingCovers.shift()
  if(!job.card.isConnected){job.status='done';continue}
  if(job.card.hidden&&job!==selectedJob){job.status='idle';continue}
  activeCovers++;job.status='loading'
  paintGame(job).catch(()=>{}).finally(()=>{job.status='done';activeCovers--;settleGameCover(job);nextCover()})
 }
}
const shelfObserver=new IntersectionObserver(entries=>{
 for(const e of entries)if(e.isIntersecting){
  shelfObserver.unobserve(e.target);enqueueCover(e.target.coverJob)
 }
},{rootMargin:'650px'})
function setFeatureArt(job){
 if(selectedJob!==job||!job.card.isConnected)return
 const image=$('gameFeatureImage'),initial=$('gameFeatureInitial')
 const ready=job.card.classList.contains('loaded')&&job.img.naturalWidth>0
 image.hidden=!ready;initial.hidden=ready
 if(ready){if(image.getAttribute('src')!==job.img.src)image.src=job.img.src;image.classList.toggle('wide',job.img.naturalWidth>job.img.naturalHeight)}
 else image.removeAttribute('src')
 $('gameFeatureReset').hidden=!job.resettable
 const source=$('gameArtworkSource');source.hidden=!job.artSource?.page;source.textContent=job.artSource?.source?'Source: '+job.artSource.source:'Artwork source'
}
async function tryGameImage(job,url){
 const img=job.img;let timer
 if(!job.card.isConnected)return false
 img.src=url
 try{await Promise.race([img.decode(),new Promise((_,bad)=>{timer=setTimeout(()=>bad(Error('Image timed out')),5500)})]);return job.card.isConnected&&img.naturalWidth>0}
 catch{img.removeAttribute('src');return false}
 finally{clearTimeout(timer)}
}
const artCatalogCache=new Map()
const gameArtHosts=new Set(['images.gog-statics.com','images.gog.com','upload.wikimedia.org','bnetproduct-a.akamaihd.net','shared.fastly.steamstatic.com','cdn.akamai.steamstatic.com','shared.steamstatic.com','images.launchbox-app.com','shared.akamai.steamstatic.com','cdn.cloudflare.steamstatic.com'])
function safeGameArt(item){
 if(!item||typeof item.url!=='string'||item.url.length>2048)return false
 try{const url=new URL(item.url);return url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&gameArtHosts.has(url.hostname)}catch{return false}
}
function safeHeroArt(item){if(!item||/screenshot|gameplay/i.test(String(item.source||'')+' '+String(item.url||'').slice(0,2048))||/\/ss_[a-f0-9_]+[.]/i.test(String(item.url||'')))return false;return safeGameArt(item)||item.source==='Steam (local)'&&typeof item.url==='string'&&item.url.length<=6700000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(item.url)}
function steamArtwork(id,file,cdn='shared.fastly'){
 return {url:'https://'+cdn+'.steamstatic.com/'+(cdn==='shared'?'store_item_assets/steam/apps/':'steam/apps/')+id+'/'+file,source:'Steam',page:'https://store.steampowered.com/app/'+id+'/'}
}
function lookupGameArt(title,kind='catalog'){
 const key=kind+':'+String(title||'').trim().slice(0,160).toLowerCase()
 if(!String(title||'').trim())return Promise.resolve({covers:[],heroes:[]})
 if(artCatalogCache.has(key))return artCatalogCache.get(key)
 const promise=api('artfallback',{title:String(title).trim().slice(0,160),kind}).then(result=>{if(!result.covers?.length&&!result.heroes?.length)artCatalogCache.delete(key);return result}).catch(()=>{artCatalogCache.delete(key);return {covers:[],heroes:[]}})
 artCatalogCache.set(key,promise)
 if(artCatalogCache.size>180)artCatalogCache.delete(artCatalogCache.keys().next().value)
 return promise
}
function isPortraitCover(img){
 const ratio=img.naturalWidth/img.naturalHeight
 return img.naturalWidth>=160&&img.naturalHeight>=240&&ratio>=.45&&ratio<=.9
}
async function upgradeSteamPortrait(job,steamId,display){
 if(!/^\d{1,10}$/.test(steamId)||!$('onlineArt').checked||document.hidden||hostCovered||$('Games').hidden||
    !job.card.isConnected||gamePolicy.portraitQuality(job.img.naturalWidth,job.img.naturalHeight)>=.8)return false;
 // Decode independently: the current tile stays visible even if the HD request fails.
 const item=steamArtwork(steamId,'library_600x900.jpg','shared'),probe=new Image();probe.referrerPolicy='no-referrer';probe.decoding='async';probe.src=item.url;
 let timer;try{
  await Promise.race([probe.decode(),new Promise((_,bad)=>{timer=setTimeout(()=>bad(Error('Cover upgrade timed out')),2500)})]);
  if(!job.card.isConnected||document.hidden||hostCovered||$('Games').hidden||job.card.hidden||!$('onlineArt').checked||
     !isPortraitCover(probe)||gamePolicy.portraitQuality(probe.naturalWidth,probe.naturalHeight)<=gamePolicy.portraitQuality(job.img.naturalWidth,job.img.naturalHeight))return false;
  const previous=job.img.src;
  if(!(await tryGameImage(job,item.url))){await tryGameImage(job,previous);return false}
  display(item);return true
 }catch{return false}finally{clearTimeout(timer)}
}
function syncCoverVisibility(job){
 job.card.hidden=job.filterMatch===false||gameLayout==='cinema'&&job.status==='done'&&!job.portraitCover
 job.card.classList.toggle('portrait-ready',!!job.portraitCover)
 job.select.tabIndex=gameLayout==='cinema'&&!job.portraitCover?-1:0
}
function updateGameEmpty(){
 const matching=[...gameCards.values()].filter(job=>job.filterMatch!==false)
 const visible=matching.filter(job=>!job.card.hidden)
 $('totalGames').textContent=visible.length+(visible.length===1?' game':' games')
 $('gameEmpty').hidden=visible.length>0
 $('gameEmpty').textContent=scanningGames?'Scanning installed games…':matching.length&&gameLayout==='cinema'?'No matching portrait covers. Right-click for Grid view.':gameCards.size?'No games match these filters.':'No installations detected. Add a game or refresh the library.'
}
function settleGameCover(job){
 if(!job.card.isConnected)return
 syncCoverVisibility(job);updateGameEmpty()
 if(gameLayout==='cinema'&&!$('Games').hidden){
  if(job.card.hidden&&(selectedJob===job||hoverWanted===job)){
   const ready=[...$('gameList').children].map(card=>card.coverJob).find(j=>j&&j.portraitCover&&!j.card.hidden)
   if(ready)selectGame(ready.g,false);else{clearGameHover();if(selectedJob===job)selectGame(null,false)}
  }else if(job.portraitCover&&!job.card.hidden&&!selectedJob)selectGame(job.g,false)
  scheduleWarmHeroes()
 }
}
const exactSteamCache=new Map()
function lookupExactSteamId(title){
 const key=String(title||'').trim().toLowerCase()
 if(!key)return Promise.resolve(null)
 if(exactSteamCache.has(key))return exactSteamCache.get(key)
 const norm=t=>String(t||'').normalize('NFKD').replace(/[®™]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
 const promise=api('artsearch',{query:title}).then(({items})=>{
  const ids=[...new Set((Array.isArray(items)?items:[]).filter(x=>norm(x.title)===norm(title)&&/^\d{1,10}$/.test(x.steamId)).map(x=>x.steamId))]
  return ids.length===1?ids[0]:null
 }).catch(()=>{exactSteamCache.delete(key);return null})
 exactSteamCache.set(key,promise)
 if(exactSteamCache.size>180)exactSteamCache.delete(exactSteamCache.keys().next().value)
 return promise
}
async function paintGame(job){
 const {card,g,key,img}=job,local=await imageStore(key).catch(()=>null)
 if(!card.isConnected)return
 const match=String(read('coverId/'+key,'')),remote=read('coverRemote/'+key,null)
 job.resettable=!!local||/^\d+$/.test(match)||safeGameArt(remote)
 setFeatureArt(job)
 let wide=null
 function display(item){
  card.classList.add('loaded');img.classList.toggle('wide',img.naturalWidth>img.naturalHeight)
  job.portraitCover=isPortraitCover(img);card.style.setProperty('--tile-ratio',String(img.naturalWidth/img.naturalHeight));syncCoverVisibility(job)
  job.artSource=item;if(!job.heroArt&&!job.warmTask)job.warmTried=false;job.select.title=gameLayout==='grid'&&item.source?'Artwork: '+item.source:''
  setFeatureArt(job);scheduleWarmHeroes()
  if(hoverWanted===job&&!$('gameHoverBackdrop').classList.contains('visible'))previewLoadedCover(job)
 }
 async function attempt(item,manual=false){
  if(!item||!card.isConnected)return false
  const url=item.url
  if(await tryGameImage(job,url)){
   if(isPortraitCover(img)){
    display(item);return true
   }
   if(!wide)wide=item
  }
  return false
 }
 if(local){
  const url=URL.createObjectURL(local);artURLs.push(url)
  if(await attempt({url,source:'Custom image'},true))return
 }
 if(safeGameArt(remote)&&await attempt(remote,true))return
 if(/^\d+$/.test(match)){
  for(const file of ['library_600x900.jpg','library_600x900_2x.jpg'])if(await attempt(steamArtwork(match,file),true))return
 }
 if(!card.isConnected)return
 if(/^\d{1,10}$/.test(g.steamId)){
  try{const {art}=await api('cover',{id:g.id});if(art&&await attempt({url:art,source:'Steam (local)',page:'https://store.steampowered.com/app/'+g.steamId+'/'})){await upgradeSteamPortrait(job,g.steamId,display);return}}catch{}
  if($('onlineArt').checked)for(const cdn of ['shared','shared.fastly','cdn.akamai'])if(await attempt(steamArtwork(g.steamId,'library_600x900.jpg',cdn)))return
 }
 if($('onlineArt').checked&&card.isConnected){
  if(safeGameArt(g.publisherArt?.cover)&&await attempt(g.publisherArt.cover))return
  const alternate=await lookupGameArt(g.title)
  for(const item of Array.isArray(alternate.covers)?alternate.covers:[])if(safeGameArt(item)&&await attempt(item,item.source==='Wikipedia'))return
  if(!/^\d{1,10}$/.test(g.steamId)){const id=await lookupExactSteamId(g.title);if(id)for(const cdn of ['shared','shared.fastly','cdn.akamai'])if(await attempt(steamArtwork(id,'library_600x900.jpg',cdn)))return}
 }
 if(wide&&card.isConnected&&await tryGameImage(job,wide.url))display(wide)
}
let hoverWanted=null,hoverTimer=null,hoverToken=0,hoverBusy=0,hoverRelease=null
const warmHeroes=new Map();let warmPixels=0,warmActive=0,warmQueue=[],warmTimer=null,warmIdleTimer=null,warmBatch=null
const MAX_WARM_PIXELS=52000000,MAX_WARM_HEROES=25
let gameLayout=read('gameLayout','cinema')==='grid'?'grid':'cinema'
function toggleGameControls(open){$('Games').classList.toggle('library-menu-open',!!open)}
window.sunnyCloseGameControls=()=>toggleGameControls(false)
function setGameSearch(open,focus=false){
 $('gameSearchDock').classList.toggle('search-open',!!open)
 $('gameSearchToggle').setAttribute('aria-expanded',String(!!open))
 if(open&&focus)$('search').focus?.()
}
let previousHeroAnimation=null;
function motionAllowed(){return !document.body.classList.contains('quiet')&&!matchMedia('(prefers-reduced-motion: reduce)').matches}
function clearPreviousHero(){
 const old=$('gamePreviousImage');
 const animation=previousHeroAnimation;previousHeroAnimation=null;animation?.cancel();
 if(old){old.hidden=true;old.removeAttribute('src')}
}
function clearGameHover(keepVisual=false){
 hoverWanted?.card.classList.remove('scene-active');hoverWanted=null;$('gameFocusCaption').hidden=true;hoverToken++;clearTimeout(hoverTimer);clearTimeout(hoverRelease)
 clearPreviousHero();
 if(keepVisual)return;
 currentHero=null;
 $('gameHoverBackdrop').classList.remove('visible')
 hoverRelease=setTimeout(()=>{if(!$('gameHoverBackdrop').classList.contains('visible')){$('gameHoverImage').removeAttribute('src');$('gameHoverBackdrop').style.setProperty('--hero-fill','none')}},350)
}
function pauseGameArt(immediate=false){
 warmQueue=[];warmBatch=null;clearTimeout(warmTimer);warmTimer=null;
 if(immediate){clearTimeout(warmIdleTimer);warmIdleTimer=null;flushWarm()}
 else if(warmHeroes.size&&warmIdleTimer===null)warmIdleTimer=setTimeout(()=>{warmIdleTimer=null;flushWarm()},12000)
}
window.sunnyClearGameHover=()=>{clearGameHover();pauseGameArt(document.hidden||hostCovered)}
function previewLoadedCover(job){
 if(gameLayout==='cinema'||hoverWanted!==job||!job.card.classList.contains('loaded')||!job.img.naturalWidth)return false
 const background=$('gameHoverImage');background.src=job.img.src;background.title='Cover preview: '+job.g.title
 $('gameHoverBackdrop').classList.remove('hero-fit');$('gameHoverBackdrop').classList.add('poster-preview','visible');return true
}
function updateHeroSource(){
 const item=selectedJob?.heroArt,button=$('gameHeroSource');button.hidden=!item?.page;button.textContent=item?.page?'Background: '+item.source+(item.artist?' · '+item.artist:''):'Background source'
}
let currentHero=null
function fitGameHero(){
 if(!currentHero)return
 const backdrop=$('gameHoverBackdrop'),ratio=currentHero.width/currentHero.height
 const screenRatio=(window.innerWidth||1920)/(window.innerHeight||1080)
 const fit=Number.isFinite(ratio)&&(ratio>screenRatio*1.21||ratio<screenRatio*.87)
 backdrop.classList.toggle('hero-fit',fit)
 backdrop.classList.toggle('hero-wide',fit&&ratio>screenRatio)
 const edge=fit?Math.max(0,(1-Math.min(ratio/screenRatio,screenRatio/ratio))*50):0
 backdrop.style.setProperty('--hero-edge',edge.toFixed(2)+'%')
 backdrop.style.setProperty('--hero-feather',Math.min(5,(50-edge)*.35).toFixed(2)+'%')
 if(fit&&safeHeroArt(currentHero))backdrop.style.setProperty('--hero-fill','url('+JSON.stringify(currentHero.url)+')')
 else backdrop.style.setProperty('--hero-fill','none')
}
window.addEventListener('resize',fitGameHero)
function showGameHero(item){
 const prior=currentHero,backdrop=$('gameHoverBackdrop'),background=$('gameHoverImage'),old=$('gamePreviousImage');
 const changed=background.src!==item.url,canFade=changed&&motionAllowed()&&prior&&safeHeroArt(prior)&&
  backdrop.classList.contains('visible')&&!backdrop.classList.contains('hero-fit')&&!backdrop.classList.contains('poster-preview')&&old?.animate;
 if(changed){clearPreviousHero();background.getAnimations?.().forEach(a=>a.cancel());background.src=item.url}
 currentHero=item;background.title='Artwork: '+item.source+(item.artist?' · '+item.artist:'');
 fitGameHero();
 backdrop.classList.remove('poster-preview');backdrop.classList.add('visible');updateHeroSource();
 // Only transition two already-known full-frame images. Uncached, missing or
 // differently framed art uses the normal neutral backdrop, never a stale game.
 if(canFade&&!backdrop.classList.contains('hero-fit')){
  old.src=prior.url;old.hidden=false;
  const animation=old.animate([{opacity:1},{opacity:0}],{duration:145,easing:'cubic-bezier(.2,.65,.3,1)'});
  previousHeroAnimation=animation;animation.onfinish=()=>{if(previousHeroAnimation===animation)clearPreviousHero()};
 }else if(changed&&motionAllowed()&&background.animate){
  background.animate([{opacity:.88},{opacity:1}],{duration:140,easing:'ease-out'});
 }
}
function dropWarm(job){const entry=warmHeroes.get(job);if(!entry)return;warmPixels-=entry.pixels;warmHeroes.delete(job);job.warmTried=false;if(job.heroArt?.source==='Steam (local)'){delete job.heroArt;job.warmTried=false;job.localHeroChecked=false;job.heroComplete=false}}
function flushWarm(){for(const job of [...warmHeroes.keys()])dropWarm(job)}
async function localGameHero(job){
 if(!job.g.id||!/^\d{1,10}$/.test(job.g.steamId)||job.localHeroChecked)return null
 job.localHeroChecked=true
 try{const {art}=await api('cover',{id:job.g.id,kind:'hero'});const item={url:art,source:'Steam (local)',page:'https://store.steampowered.com/app/'+job.g.steamId+'/'};return safeHeroArt(item)?item:null}catch{return null}
}
function rememberWarm(job,img){
 if(document.hidden||hostCovered||!job.card.isConnected||$('Games').hidden||!$('onlineArt').checked)return
 const pixels=img.naturalWidth*img.naturalHeight
 if(!pixels||pixels>MAX_WARM_PIXELS)return
 if(warmHeroes.has(job)){warmPixels-=warmHeroes.get(job).pixels;warmHeroes.delete(job)}
 warmHeroes.set(job,{img,pixels});warmPixels+=pixels
 while(warmHeroes.size>MAX_WARM_HEROES||warmPixels>MAX_WARM_PIXELS){const first=warmHeroes.keys().next().value;dropWarm(first)}
}
async function decodeHero(item,timeout=4000){
 if(!safeHeroArt(item))return null
 const img=new Image();img.referrerPolicy='no-referrer';img.decoding='async';img.src=item.url
 let timer
 try{await Promise.race([img.decode(),new Promise((_,bad)=>{timer=setTimeout(()=>bad(Error('Image timed out')),timeout)})])
  return img.naturalWidth>=640&&img.naturalWidth/img.naturalHeight>=1.4?img:null
 }catch{return null}finally{clearTimeout(timer)}
}
function heroScore(item){return safeHeroArt(item)?Math.min(item.width/1920,item.height/1080)||0:0}
function stillNear(job){return !document.hidden&&!hostCovered&&job.card.isConnected&&!job.card.hidden&&!$('Games').hidden&&$('onlineArt').checked&&gameLayout==='cinema'}
function canContinueWarm(job){return stillNear(job)&&(!warmBatch||warmBatch.has(job))}
function warmGameHero(job){
 if(!canContinueWarm(job)||job.warmTask||warmHeroes.has(job)||job.warmTried||job.heroLoading)return
 const cached=artCatalogCache.get('catalog:'+String(job.g.title||'').trim().slice(0,160).toLowerCase())
 if(!cached&&!safeHeroArt(job.heroArt)&&!safeHeroArt(job.g.publisherArt?.hero)&&!/^\d{1,10}$/.test(job.g.steamId))return
 job.warmTried=true;warmActive++
 job.warmTask=(async()=>{
  const local=await localGameHero(job);const candidates=[job.heroArt,local,job.g.publisherArt?.hero]
  if(/^\d{1,10}$/.test(job.g.steamId))candidates.push(steamArtwork(job.g.steamId,'library_hero_2x.jpg','shared'),steamArtwork(job.g.steamId,'library_hero.jpg','shared'))
  // Reuse artwork metadata already fetched for this card; avoid a network catalog sweep.
  if(cached){const art=await cached;candidates.push(...(art.heroes||[]).slice(0,2))}
  for(const item of candidates){
   if(!canContinueWarm(job)||!safeHeroArt(item))continue
   const img=await decodeHero(item,2800)
   if(!img||!canContinueWarm(job))continue
   const candidate={...item,width:img.naturalWidth,height:img.naturalHeight}
   if(heroScore(candidate)>=heroScore(job.heroArt)){job.heroArt=candidate;rememberWarm(job,img);if(hoverWanted===job&&!$('Games').hidden&&!job.card.hidden&&($('gameHoverArt').checked||selectedJob===job))showGameHero(candidate)}
   if(fullHDHero(candidate))break
  }
 })().catch(()=>{}).finally(()=>{if(!canContinueWarm(job)&&!warmHeroes.has(job))job.warmTried=false;job.warmTask=null;warmActive--;pumpWarmHeroes()})
}
function pumpWarmHeroes(){
 while(warmActive<4&&warmQueue.length){const job=warmQueue.shift();warmGameHero(job)}
}
function scheduleWarmHeroes(){
 if(warmTimer!==null)return;warmTimer=setTimeout(()=>{
  warmTimer=null;
  if(document.hidden||hostCovered||$('Games').hidden||gameLayout!=='cinema'||!$('onlineArt').checked)return
  const shelf=$('gameList'),rect=shelf.getBoundingClientRect?.();if(!rect)return
  const center=(rect.left+rect.right)/2
  const nearby=[...gameCards.values()].filter(job=>stillNear(job)&&job.card.getBoundingClientRect)
   .map(job=>({job,rect:job.card.getBoundingClientRect()}))
   .sort((a,b)=>Math.abs((a.rect.left+a.rect.right)/2-center)-Math.abs((b.rect.left+b.rect.right)/2-center))
  const batch=nearby.slice(0,25).map(x=>x.job),batchSet=new Set(batch);warmBatch=batchSet
  // Preload covers and backgrounds in the same 25-game window. Cancel queued work outside it.
  for(let i=pendingCovers.length-1;i>=0;i--)if(!batchSet.has(pendingCovers[i])){pendingCovers[i].status='idle';pendingCovers.splice(i,1)}
  const priority=hoverWanted&&batchSet.has(hoverWanted)?hoverWanted:selectedJob&&batchSet.has(selectedJob)?selectedJob:null;
  if(priority)enqueueCover(priority,true)
  for(const job of batch)enqueueCover(job)
  warmQueue=batch.filter(job=>!job.warmTask&&!warmHeroes.has(job)&&!job.warmTried);
  if(priority&&warmQueue.includes(priority))warmQueue.unshift(warmQueue.splice(warmQueue.indexOf(priority),1)[0]);pumpWarmHeroes()
 },40)
}
function fullHDHero(item){return safeHeroArt(item)&&item.width>=1920&&item.height>=1080}
function queueGameHover(job,selected=false){
 if((!selected&&!$('gameHoverArt').checked)||$('Games').hidden||!job?.card.isConnected||job.card.hidden)return
 if(hoverWanted===job)return
 const ready=$('onlineArt').checked&&safeHeroArt(job.heroArt);
 clearGameHover(!!(ready&&currentHero&&motionAllowed()));hoverWanted=job;job.card.classList.add('scene-active')
 if(gameLayout==='cinema'){if(job.key)lastCinemaKey=job.key;const caption=$('gameFocusCaption');caption.textContent=job.g.title;caption.hidden=false}
 if($('onlineArt').checked&&safeHeroArt(job.heroArt)){showGameHero(job.heroArt);if(fullHDHero(job.heroArt)||job.heroComplete)return}
 if(job.heroComplete){if(!safeHeroArt(job.heroArt))$('gameHoverBackdrop').classList.remove('visible');return}
 if(!safeHeroArt(job.heroArt)||!$('onlineArt').checked)previewLoadedCover(job)
 if($('onlineArt').checked)hoverTimer=setTimeout(runGameHover,0)
}
function restoreGameScene(){
 if(gameLayout==='cinema'&&selectedJob&&!$('Games').hidden)queueGameHover(selectedJob,true)
 else clearGameHover()
}
window.sunnyRestoreGameScene=()=>{
 clearTimeout(warmIdleTimer);warmIdleTimer=null;
 const recent=gameCards.get(lastCinemaKey);
 if(gameLayout==='cinema'&&recent?.portraitCover&&!recent.card.hidden&&$('gameHoverArt').checked){
  queueGameHover(recent);recent.card.scrollIntoView?.({block:'nearest',inline:'nearest',behavior:'instant'})
 }else restoreGameScene();
 nextCover();scheduleWarmHeroes()
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseGameArt(true);else if(!hostCovered&&!$('Games').hidden){nextCover();scheduleWarmHeroes()}})
function setGameLayout(value,remember=true){
 const next=value==='grid'?'grid':'cinema'
 if(next!==gameLayout)clearGameHover()
 gameLayout=next
 $('Games').dataset.layout=gameLayout
 toggleGameControls(false)
 setGameSearch(gameLayout==='grid'||!!$('search').value)
 for(const job of gameCards.values())job.select.title=gameLayout==='grid'&&job.artSource?.source?'Artwork: '+job.artSource.source:''
 $('gameLayout').textContent=gameLayout==='cinema'?'Grid view':'Cinema view'
 $('gameLayout').setAttribute('aria-pressed',String(gameLayout==='grid'))
 $('gamePrev').hidden=$('gameNext').hidden=gameLayout==='grid'
 if(gameCards.size)filterGameCards()
 if(remember){save('gameLayout',gameLayout);if(gameLayout==='cinema')selectedJob?.card.scrollIntoView?.({block:'nearest',inline:'center'})}
 restoreGameScene()
}
function scrollGameShelf(direction){
 const shelf=$('gameList')
 shelf.scrollBy({left:direction*Math.max(180,shelf.clientWidth*.8),behavior:motionAllowed()?'smooth':'auto'})
}
async function runGameHover(){
 if(hoverBusy>=2||!hoverWanted||hoverWanted.heroLoading)return
 if($('onlineArt').checked&&safeHeroArt(hoverWanted.heroArt)){showGameHero(hoverWanted.heroArt);if(fullHDHero(hoverWanted.heroArt)||hoverWanted.heroComplete)return}
 const job=hoverWanted,token=hoverToken,g=job.g
 hoverBusy++;job.heroLoading=true
 let bestHeroScore=safeHeroArt(job.heroArt)?Math.min(job.heroArt.width/1920,job.heroArt.height/1080)||0:0
 const valid=()=>token===hoverToken&&hoverWanted===job&&job.card.isConnected&&!job.card.hidden&&!document.hidden&&!hostCovered&&!$('Games').hidden&&$('onlineArt').checked&&($('gameHoverArt').checked||gameLayout==='cinema'&&selectedJob===job)
 async function hero(item){
  if(!valid()||!safeHeroArt(item))return false
  try{
   const img=await decodeHero(item)
   if(!valid()||!img)return false
   // Prefer enough native pixels to fill the 1080p secondary display without stretching.
   const score=Math.min(img.naturalWidth/1920,img.naturalHeight/1080)
   if(score>bestHeroScore){bestHeroScore=score;job.heroArt={...item,width:img.naturalWidth,height:img.naturalHeight};rememberWarm(job,img);showGameHero(job.heroArt)}
   return score>=1
  }catch{return false}
 }
 try{
  if(job.warmTask){await job.warmTask;if(!valid())return;if(fullHDHero(job.heroArt))return;bestHeroScore=heroScore(job.heroArt)}
  if(await hero(await localGameHero(job)))return
  if(await hero(g.publisherArt?.hero))return
  if(/^\d{1,10}$/.test(g.steamId))for(const file of ['library_hero_2x.jpg','library_hero.jpg'])for(const cdn of ['shared','shared.fastly'])if(await hero(steamArtwork(g.steamId,file,cdn)))return
  if(!valid())return
  const alternate=await lookupGameArt(g.title)
  for(const item of (Array.isArray(alternate.heroes)?alternate.heroes:[]))if(await hero(item))return
  if(valid()&&!/^\d{1,10}$/.test(g.steamId)){
   try{
    const id=await lookupExactSteamId(g.title)
    if(id)for(const file of ['library_hero_2x.jpg','library_hero.jpg'])for(const cdn of ['shared','shared.fastly'])if(await hero(steamArtwork(id,file,cdn)))return
   }catch{}
  }
  if(valid()){
   const concepts=await lookupGameArt(g.title,'concept')
   for(const item of Array.isArray(concepts.heroes)?concepts.heroes:[])if(await hero(item))return
  }
  if(valid()){job.heroComplete=true;if(!safeHeroArt(job.heroArt)){if(!previewLoadedCover(job))$('gameHoverBackdrop').classList.remove('visible')}}
 }finally{
  hoverBusy--;job.heroLoading=false
  if(hoverWanted&&hoverToken!==token&&$('onlineArt').checked){clearTimeout(hoverTimer);hoverTimer=setTimeout(runGameHover,0)}
 }
}
function updateFavorite(){
 const liked=!!selectedJob&&gameFavorites.includes(selectedJob.key),b=$('gameFavorite')
 b.textContent=liked?'★':'☆';b.setAttribute('aria-pressed',String(liked));b.setAttribute('aria-label',liked?'Remove selected game from favorites':'Add selected game to favorites');b.title=b.getAttribute('aria-label')
}
function selectGame(g,remember=true){
 const feature=$('gameFeature'),previous=selectedJob
 selectedJob=g?gameCards.get(gamePolicy.key(g)):null
 feature.hidden=!selectedJob
 if(previous!==selectedJob){
  if(previous){previous.card.classList.remove('selected');previous.select.setAttribute('aria-pressed','false')}
  if(selectedJob){selectedJob.card.classList.add('selected');selectedJob.select.setAttribute('aria-pressed','true')}
 }
 if(!selectedJob){$('gameFeatureImage').removeAttribute('src');clearGameHover();return}
 const {key,card}=selectedJob
 if(remember&&selectedGame!==key){selectedGame=key;save('selectedGame',key)}
 $('gameFeatureTitle').textContent=g.title;$('gameFeaturePlatform').textContent=gameLabel(g)
 $('gameFeatureInitial').textContent=g.title.slice(0,2).toUpperCase()
 feature.style.setProperty('--game-tone',card.querySelector('.poster').style.getPropertyValue('--tone'))
 if(previous!==selectedJob)$('gameArtworkActions').open=false
 updateFavorite();updateHeroSource();setFeatureArt(selectedJob);enqueueCover(selectedJob,true)
 if(gameLayout==='cinema'){restoreGameScene();if(previous!==selectedJob)card.scrollIntoView?.({block:'nearest',inline:'nearest',behavior:'instant'})}
}
const launchingGames=new Set()
async function launchGame(g,explicitGesture=false){
 if(!g||launchingGames.has(g.id))return
 if(!g.path&&!explicitGesture&&!confirm('Launch '+g.title+'?\n'+g.source))return
 launchingGames.add(g.id)
 if(g.source==='Battle.net')toast('Starting '+g.title+' through Battle.net…')
 try{
  const result=await api('launch',{id:g.id});if(result.cancelled||result.ok===false)return
  if(result.requested)toast('Launch requested. Complete any sign-in or update in Battle.net.')
  gameRecent=gamePolicy.markRecent(gameRecent,gamePolicy.key(g),Date.now());save('gameRecent',gameRecent)
  if($('gameSort').value==='recent')filterGameCards()
 }catch(e){toast(e.message)}finally{launchingGames.delete(g.id)}
}
$('gameFeaturePlay').onclick=()=>launchGame(selectedJob?.g)
$('gameFavorite').onclick=()=>{
 if(!selectedJob)return
 const key=selectedJob.key
 gameFavorites=gameFavorites.includes(key)?gameFavorites.filter(k=>k!==key):[key,...gameFavorites].slice(0,2000)
 save('gameFavorites',gameFavorites);updateFavorite();if(favoritesOnly)filterGameCards()
}
$('gameFeatureChoose').onclick=()=>{if(selectedJob){$('gameArtworkActions').open=false;choosePhoto(selectedJob.key,renderGames)}}
$('gameFeatureFind').onclick=()=>{if(selectedJob){$('gameArtworkActions').open=false;findCover(selectedJob.key,selectedJob.g)}}
$('gameFeatureReset').onclick=()=>{if(selectedJob){const key=selectedJob.key;$('gameArtworkActions').open=false;localStorage.removeItem('coverId/'+key);localStorage.removeItem('coverRemote/'+key);resetPhoto(key,renderGames)}}
$('gameArtworkSource').onclick=()=>{const url=selectedJob?.artSource?.page;if(url)command('gameartsource',{url})}
$('gameHeroSource').onclick=()=>{const url=selectedJob?.heroArt?.page;if(url)command('gameartsource',{url})}
function filterGameCards(){
 const w=$('gameList'),games=gamePolicy.filter([...added,...library],{query:$('search').value,platform:$('gamePlatform').value,favoritesOnly,favorites:gameFavorites,sort:$('gameSort').value,recent:gameRecent})
 const shown=new Set(games.map(gamePolicy.key))
 for(const job of gameCards.values()){job.card.querySelector('.gameLauncher').textContent=gameLabel(job.g);job.filterMatch=shown.has(job.key);syncCoverVisibility(job);if(!job.card.hidden&&job.status==='idle')shelfObserver.observe(job.card)}
 const ordered=games.map(g=>gameCards.get(gamePolicy.key(g))?.card).filter(Boolean),orderedSet=new Set(ordered);
 const existing=[...w.children].filter(card=>orderedSet.has(card));
 if(ordered.length!==existing.length||ordered.some((card,i)=>existing[i]!==card))for(const card of ordered)w.append(card)
 updateGameEmpty()
 const visible=games.filter(g=>{const job=gameCards.get(gamePolicy.key(g));return job&&!job.card.hidden&&(gameLayout!=='cinema'||job.portraitCover)})
 selectGame(gamePolicy.select(visible,selectedGame),false);scheduleWarmHeroes()
}
function gameLabel(g){
 const time=gamePolicy.playtimeLabel(g)
 return g.source+(time?' · '+time:$('gameSort').value==='playtime'?' · Hours unavailable':'')
}
function renderGames(){
 clearGameHover()
 const w=$('gameList');shelfObserver.disconnect();pendingCovers.length=0;warmQueue=[];warmBatch=null;flushWarm()
 $('gameFeatureImage').removeAttribute('src');selectedJob=null
 w.replaceChildren();gameCards.clear();artURLs.forEach(url=>URL.revokeObjectURL(url));artURLs=[]
 for(const g of gamePolicy.filter([...added,...library])){
  const key=gamePolicy.key(g),card=make('div','gameCard'),cover=make('div','poster'),img=make('img'),select=make('button','posterSelect')
  const name=make('strong','',g.title),play=make('button','launch',''),label=make('small','gameLauncher',gameLabel(g)),title=make('div','gameTitle')
  img.alt='';img.referrerPolicy='no-referrer';img.decoding='async'
  select.type=play.type='button';select.setAttribute('aria-label','Select '+g.title+'; Enter or double-click to play; right-click for options');select.setAttribute('aria-pressed','false')
  select.onclick=()=>{toggleGameControls(false);selectGame(g)}
  select.addEventListener('dblclick',e=>{if(gameLayout==='cinema'){e.preventDefault();selectGame(g);launchGame(g,true)}})
  select.addEventListener('keydown',e=>{
   if(gameLayout!=='cinema')return
   if(e.key==='Enter'){e.preventDefault();if(!e.repeat){selectGame(g);launchGame(g,true)}}
   else if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){
    const ready=[...w.children].filter(c=>!c.hidden&&c.coverJob?.portraitCover),i=ready.indexOf(card)
    if(i<0)return
    e.preventDefault();const next=ready[e.key==='Home'?0:e.key==='End'?ready.length-1:Math.max(0,Math.min(ready.length-1,i+(e.key==='ArrowLeft'?-1:1)))].coverJob
    selectGame(next.g);next.select.focus?.({preventScroll:true})
   }
  })
  card.addEventListener('contextmenu',e=>{if(gameLayout==='cinema'){e.preventDefault();e.stopPropagation();selectGame(g);toggleGameControls(true)}})
  play.title='Play '+g.title;play.setAttribute('aria-label',play.title);play.textContent='▶';play.onclick=()=>{selectGame(g);launchGame(g)}
  name.title=g.title
  cover.style.setProperty('--tone',185+[...g.title].reduce((n,c)=>n+c.charCodeAt(0),0)%105)
  cover.append(make('span','initial',g.title.slice(0,2).toUpperCase()),img,select)
  title.append(name,label);const foot=make('div','gameFoot');foot.append(title,play);card.append(cover,foot);w.append(card)
  const job={card,g,key,img,select,resettable:false,status:'idle'};card.coverJob=job;gameCards.set(key,job);shelfObserver.observe(card)
  card.addEventListener('pointerenter',()=>queueGameHover(job));card.addEventListener('pointerleave',()=>{if(gameLayout!=='cinema'&&hoverWanted===job)restoreGameScene()})
  card.addEventListener('focusin',()=>queueGameHover(job));card.addEventListener('focusout',e=>{if(gameLayout!=='cinema'&&!card.contains(e.relatedTarget)&&hoverWanted===job)restoreGameScene()})
 }
 filterGameCards()
}
$('onlineArt').checked=read('onlineArt',true)
$('onlineArt').onchange=()=>{save('onlineArt',$('onlineArt').checked);artCatalogCache.clear();exactSteamCache.clear();renderGames()}
$('gameHoverArt').checked=read('gameHoverArt',true)
$('gameHoverArt').onchange=()=>{save('gameHoverArt',$('gameHoverArt').checked);clearGameHover();restoreGameScene()}
$('gameLayout').onclick=()=>setGameLayout(gameLayout==='cinema'?'grid':'cinema')
$('gamePrev').onclick=()=>scrollGameShelf(-1)
$('gameNext').onclick=()=>scrollGameShelf(1)
$('gameSearchToggle').onclick=()=>setGameSearch(!$('gameSearchDock').classList.contains('search-open'),true)
$('gameMenuClose').onclick=()=>toggleGameControls(false)
$('Games').addEventListener('contextmenu',e=>{if(gameLayout==='cinema'&&!$('gameControlPanel').contains(e.target)){e.preventDefault();toggleGameControls(true)}})
$('Games').addEventListener('keydown',e=>{if(gameLayout==='cinema'&&e.key==='Escape'){toggleGameControls(false);if($('gameSearchDock').classList.contains('search-open')){setGameSearch(false);if($('search').value){$('search').value='';filterGameCards()}}}})
let shelfPointer=null,shelfFramePending=false;
function scheduleShelfScene(){
 if(shelfFramePending)return;
 if(typeof requestAnimationFrame!=='function'){syncShelfScene();return}
 shelfFramePending=true;requestAnimationFrame(()=>{shelfFramePending=false;syncShelfScene()});
}
function syncShelfScene(){
 if(window.SunnyController?.active())return
 if(gameLayout!=='cinema'||$('Games').hidden||!$('gameHoverArt').checked||$('Games').classList.contains('library-menu-open'))return
 const shelf=$('gameList'),r=shelf.getBoundingClientRect?.();if(!r)return
 let job=null
 if(shelfPointer&&shelfPointer.x>=r.left&&shelfPointer.x<=r.right&&shelfPointer.y>=r.top&&shelfPointer.y<=r.bottom){job=document.elementFromPoint?.(shelfPointer.x,shelfPointer.y)?.closest('.gameCard')?.coverJob}
 if(!job){
  const center=(r.left+r.right)/2;let best=Infinity;
  for(const candidate of gameCards.values()){
   if(candidate.card.hidden||!candidate.portraitCover||!candidate.card.getBoundingClientRect)continue;
   const bounds=candidate.card.getBoundingClientRect();if(bounds.right<=r.left||bounds.left>=r.right)continue;
   const distance=Math.abs((bounds.left+bounds.right)/2-center);if(distance<best){best=distance;job=candidate}
  }
 }
 if(job?.portraitCover)queueGameHover(job)
}
window.sunnyControllerGame=action=>{
 if($('Games').hidden||gameLayout!=='cinema')return false
 const page=$('Games'),menu=page.classList.contains('library-menu-open'),search=$('gameSearchDock').classList.contains('search-open')
 if(action==='back'&&(menu||search)){toggleGameControls(false);if(search){setGameSearch(false);if($('search').value){$('search').value='';filterGameCards()}}selectedJob?.select.focus?.();return true}
 if(menu||search&&document.activeElement===$('search'))return false
 if(action==='search'){setGameSearch(true,true);return true}
 const jobs=[...$('gameList').children].filter(card=>!card.hidden&&card.coverJob?.portraitCover).map(card=>card.coverJob)
 if(!jobs.length)return false
 let job=hoverWanted&&jobs.includes(hoverWanted)?hoverWanted:selectedJob&&jobs.includes(selectedJob)?selectedJob:jobs[0]
 if(action==='left'||action==='right'){const i=jobs.indexOf(job);job=jobs[Math.max(0,Math.min(jobs.length-1,i+(action==='left'?-1:1)))]}
 if(!['focus','left','right','confirm','context'].includes(action))return false
 selectGame(job.g,true);job.select.focus?.({preventScroll:true})
 if(action==='confirm')launchGame(job.g,true)
 if(action==='context'){toggleGameControls(true);$('gameMenuClose').focus?.()}
 return true
}
function handleGameWheel(e){
 const page=$('Games'),shelf=$('gameList')
 if(page.hidden||gameLayout!=='cinema'||e.ctrlKey||e.defaultPrevented||page.classList.contains('library-menu-open')&&$('gameControlPanel').contains(e.target)||$('gameSearchDock').contains(e.target)||e.target?.closest?.('dialog, aside, input, select, textarea'))return
 const delta=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY
 if(!Number.isFinite(delta)||!delta)return
 e.preventDefault()
 // Pixel, line and page wheel events all drive the same horizontal shelf.
 const unit=e.deltaMode===1?40:e.deltaMode===2?shelf.clientWidth:1
 const limit=Math.max(0,shelf.scrollWidth-shelf.clientWidth)
 if(Number.isFinite(e.clientX)&&Number.isFinite(e.clientY))shelfPointer={x:e.clientX,y:e.clientY}
 shelf.scrollLeft=Math.max(0,Math.min(limit,(shelf.scrollLeft||0)+delta*unit));scheduleShelfScene();scheduleWarmHeroes()
}
document.addEventListener('wheel',handleGameWheel,{passive:false})
$('gameList').addEventListener('scroll',()=>{scheduleShelfScene();scheduleWarmHeroes()},{passive:true})
$('Games').addEventListener('pointermove',e=>{shelfPointer={x:e.clientX,y:e.clientY}},{passive:true})
setGameLayout(gameLayout,false)
$('gameSort').value=read('gameSort','name');if(!$('gameSort').value)$('gameSort').value='name'
$('gameSort').onchange=()=>{save('gameSort',$('gameSort').value);filterGameCards()}
$('gamePlatform').onchange=filterGameCards
$('gameFavorites').onclick=()=>{favoritesOnly=!favoritesOnly;$('gameFavorites').setAttribute('aria-pressed',String(favoritesOnly));filterGameCards()}
$('search').oninput=filterGameCards
async function loadGames(){
 if(scanningGames)return
 scanningGames=true;$('rescan').disabled=true
 if(!gameCards.size)filterGameCards()
 try{artCatalogCache.clear();exactSteamCache.clear();const [discovered,local]=await Promise.all([api('games'),api('localgames')]);library=discovered.games;added=local.games||[];gameScanned=true;renderGames()}catch(e){toast(e.message)}finally{scanningGames=false;$('rescan').disabled=false;filterGameCards()}
}
$('rescan').onclick=loadGames
$('addgame').onclick=async()=>{const b=$('addgame');b.disabled=true;try{const g=await api('add');if(g.id){added=added.filter(item=>item.path!==g.path);added.push(g);selectedGame=gamePolicy.key(g);$('search').value='';$('gamePlatform').value='all';favoritesOnly=false;$('gameFavorites').setAttribute('aria-pressed','false');renderGames()}}catch(e){toast(e.message)}finally{b.disabled=false}}
let reminders=read('reminders',[])
function drawReminders(){
 $('list').replaceChildren();$('next').replaceChildren()
 if(!reminders.length){$('next').append(make('p','','You’re all caught up.'));$('list').append(make('p','','No upcoming reminders.'))}
 reminders.forEach((r,i)=>{
  const row=make('div','row'),title=make('div','grow',r.text),done=make('button','text','Done')
  const due=r.at<=Date.now()
  title.append(make('small',due?'due':'',(due?'Due · ':'')+new Date(r.at).toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})))
  done.onclick=()=>{reminders.splice(i,1);save('reminders',reminders);drawReminders()}
  row.append(title,done);$('list').append(row)
  if(!i){const a=row.cloneNode(true);a.lastChild.onclick=done.onclick;$('next').append(a)}
 })
}
$('alerts').onclick=async()=>{if(!('Notification'in window))return toast('Notifications unavailable on this PC.');toast('Desktop alerts: '+await Notification.requestPermission())}
$('add').onsubmit=e=>{e.preventDefault();const at=Date.parse($('when').value),text=$('what').value.trim()
 if(!text||!Number.isFinite(at)||at<=Date.now())return toast('Enter a reminder and a future time.')
 reminders.push({at,text});reminders.sort((a,b)=>a.at-b.at);save('reminders',reminders);drawReminders();$('add').reset()}
let lastClockMinute=-1;
function tick(){const minute=Math.floor(Date.now()/60000);if(minute!==lastClockMinute){lastClockMinute=minute;greeting()}for(const r of reminders)if(!r.sent&&r.at<=Date.now()){
 r.sent=true;save('reminders',reminders);drawReminders();toast(r.text)
 try{if(Notification.permission==='granted')new Notification('Sunny reminder',{body:r.text})}catch{}
}}
drawReminders();tick();setInterval(tick,1000)
let zones=[],busy=false
const pickColors=['#83d8ff','#f0faff','#a6e4ff','#000000']
function rei(z){return /^(CPU|Case Rear|ARGB Header 2)$/.test(z.zone)||z.kind==='COOLER'?pickColors[1]:pickColors[0]}
function checked(){return zones.filter(z=>z.enabled&&z.on)}
function rgbState(){ $('apply').disabled=busy||!checked().length;$('scan').disabled=busy;$('percent').textContent=$('level').value+'%'}
function renderLights(){
 $('zones').replaceChildren()
 zones.forEach((z,i)=>{
 const row=make('div','row'),check=make('input'),color=make('input'),label=make('div','grow',z.kind+'  /  '+(z.zone==='???'?'Unidentified '+(i+1):z.zone==='Unknown'?z.name:z.zone)),hex=make('code','',z.color.toUpperCase())
 label.append(make('small','',z.name+' · '+z.mode))
 check.type='checkbox';check.checked=z.on;check.onchange=()=>{z.on=check.checked;rgbState()}
 check.setAttribute('aria-label','Include '+label.firstChild.textContent);color.setAttribute('aria-label','Color '+label.firstChild.textContent)
 color.type='color';color.value=z.color;color.oninput=()=>{z.color=color.value;hex.textContent=z.color.toUpperCase()}
 color.disabled=check.disabled=!z.enabled
 row.append(check,label,color,hex);$('zones').append(row)
 });rgbState()
}
$('level').value=read('level',60);$('level').oninput=rgbState;rgbState()
$('paint').onclick=()=>{if(!checked().length)return toast('Check a zone first.');checked().forEach(z=>z.color=pickColors[$('pal').selectedIndex-1]||rei(z));renderLights()}
$('scan').onclick=async()=>{
 busy=true;rgbState();$('rgbText').textContent='Scanning…'
 try{const saved=read('colors',{});zones=(await api('scan')).rows.map(z=>({...z,on:false,color:saved[z.key]||rei(z)}));$('rgbText').textContent=zones.length+' zones found. No changes sent.'}
 catch(e){zones=[];$('rgbText').textContent=e.message}
 finally{busy=false;renderLights()}
}
$('apply').onclick=async()=>{
 const v=Number($('level').value),body=Object.fromEntries(checked().map(z=>[z.key,z.color.slice(1).match(/../g).map(h=>Math.round(parseInt(h,16)*v/100).toString(16).padStart(2,'0')).join('')]))
 busy=true;rgbState()
 try{const result=await api('apply',body);$('rgbText').textContent='Sent to '+result.sent+' zone(s). Check your lights.';save('level',v);save('colors',Object.fromEntries(zones.map(z=>[z.key,z.color])))}
 catch(e){$('rgbText').textContent=e.message+' Check the lights and rescan.'}
 finally{busy=false;rgbState()}
}
poll()

async function getPrefs(key='preferences',data={}){
 try{
 const info=await api(key,data)
 $('login').checked=info.login
 const d=$('display')
 d.replaceChildren(new Option('Second monitor','secondary'),new Option('Primary monitor','primary'))
 info.monitors.forEach(m=>d.add(new Option(m.name,m.id)))
 d.value=info.display;if(!d.value)d.value='secondary'
 d.disabled=$('login').disabled=false
 if(key==='login')toast(info.login?'Sunny will start at sign-in.':'Start at sign-in is off.')
 if(key==='display')toast('Display preference saved.')
 }catch(e){toast(e.message);if(key==='login')$('login').checked=!$('login').checked}
}
$('login').onchange=()=>getPrefs('login',{on:$('login').checked})
$('move').onclick=()=>getPrefs('display',{target:$('display').value})
$('screen').onclick=()=>command('fullscreen')
addEventListener('keydown',e=>{if(e.key==='F11'){e.preventDefault();command('fullscreen')}else if(e.key==='Escape')command('escape')})
$('motion').value=read('motion','system')
function motion(){
 const m=$('motion').value
 document.body.classList.toggle('quiet',m==='quiet'||(m==='system'&&matchMedia('(prefers-reduced-motion: reduce)').matches))
 if(!motionAllowed()){clearPreviousHero();$('gameHoverImage').getAnimations?.().forEach(a=>a.cancel())}
}
$('motion').onchange=()=>{save('motion',$('motion').value);motion()};motion()
matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',motion)
document.addEventListener('visibilitychange',()=>document.body.classList.toggle('sleep',document.hidden))
let coverRequest=0
function findCover(key,g){
 const dialog=$('chooseCover')
 $('coverQuery').value=g.title
 $('matches').replaceChildren()
 $('gameCoverStatus').textContent='Searches public game catalogs. It only changes the picture.'
 $('searchCover').onsubmit=async e=>{
  e.preventDefault()
  const token=++coverRequest,query=$('coverQuery').value.trim()
  $('matches').replaceChildren()
  $('gameCoverStatus').textContent='Searching storefronts and community artwork…'
  const results=await Promise.allSettled([api('artsearch',{query}),lookupGameArt(query)])
  if(token!==coverRequest)return
  const steam=results[0].status==='fulfilled'?results[0].value.items:[]
  const other=results[1].status==='fulfilled'?[...(results[1].value.covers||[]),...(results[1].value.heroes||[])]:[]
  const items=[...(Array.isArray(other)?other:[]).filter(safeGameArt),...(Array.isArray(steam)?steam:[]).filter(i=>/^\d+$/.test(i.steamId)).map(i=>({...steamArtwork(i.steamId,'library_600x900.jpg'),title:i.title,steamId:i.steamId}))]
  if(String(query).toLowerCase()===String(g.title).toLowerCase()&&safeGameArt(g.publisherArt?.cover))items.unshift(g.publisherArt.cover)
  const sources=[...new Set(items.map(i=>i.source))].join(', ')
  $('gameCoverStatus').textContent=items.length?'Pick a cover · Results: '+sources:'No matching artwork from supported catalogs. Try the exact title or a local picture.'
  for(const item of items){
   const b=make('button'),img=make('img')
   img.alt='';img.referrerPolicy='no-referrer';img.src=item.url
   img.onerror=()=>{if(item.steamId&&!img.src.endsWith('header.jpg'))img.src=img.src.replace('library_600x900.jpg','header.jpg');else{b.remove();if(!$('matches').childElementCount)$('gameCoverStatus').textContent='No artwork available. Try a local picture.'}}
   b.append(img,make('span','',item.title+' · '+item.source))
   b.onclick=()=>{
    if(!img.naturalWidth)return
    if(item.steamId){if(!save('coverId/'+key,item.steamId))return;localStorage.removeItem('coverRemote/'+key)}
    else{if(!save('coverRemote/'+key,item))return;localStorage.removeItem('coverId/'+key)}
    resetPhoto(key,renderGames);dialog.close()
   }
   $('matches').append(b)
  }
 }
 dialog.showModal()
 $('searchCover').requestSubmit()
}
$('cancelCover').onclick=()=>$('chooseCover').close()
$('chooseCover').onclose=()=>{coverRequest++;$('matches').replaceChildren()}

const magiTheme=$('magiTheme');
function setMagiTheme(value){if(!['magi','rei','unit01','unit02','unit03','unit05','unit06','unit08','unit09','unit13','nerv','mass','wille'].includes(value))value='magi';document.body.dataset.magi=value;magiTheme.value=value;save('magiTheme',value);command('browsertheme',{base:getComputedStyle(document.body).getPropertyValue('--base').trim(),surface:getComputedStyle(document.body).getPropertyValue('--surface').trim(),ice:getComputedStyle(document.body).getPropertyValue('--ice').trim()})}
magiTheme.onchange=()=>setMagiTheme(magiTheme.value);setMagiTheme(read('magiTheme','magi'));




// Restore only after the deferred music, game and settings handlers have registered.
window.addEventListener('DOMContentLoaded',()=>{
 workspaceReady=true;
 if(!restoreWorkspace.checked||document.body.classList.contains('compact')||!workspacePages.has(startupWorkspace))return;
 if(startupWorkspace==='Chat'||startupWorkspace==='Nexus')command(startupWorkspace==='Chat'?'chat':'nexus',siteTheme());
 else if(startupWorkspace!=='Overview')show(startupWorkspace);
},{once:true});


