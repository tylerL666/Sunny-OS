'use strict'
let track=null,stamp=0,artKey='',dragging=false,reading=false,serial=0,source='auto',selectedList='',playingTimer
const pauseSvg='<svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor"><rect x="4" y="3" width="4" height="14" rx="1"/><rect x="12" y="3" width="4" height="14" rx="1"/></svg>'
for(const k of ['prev','play','next','down','mute','up']){
 const b=document.querySelector('[data-action='+k+']').cloneNode(true)
 b.onclick=()=>control(k)
 $(['prev','play','next'].includes(k)?'transport':'volume').append(b)
}
for(const eq of document.querySelectorAll('.equalizer')){
 for(let i=0;i<5;i++){const bar=make('i');bar.style.animationDelay=(-i*.127)+'s';bar.style.animationDuration=(.47+i*.076)+'s';eq.append(bar)}
}
function textOf(id,value){if($(id).textContent!==value)$(id).textContent=value}
function pretty(sec){
 const s=Math.floor(sec||0)
 return (s>=3600?Math.floor(s/3600)+':':'')+String(Math.floor(s/60)%60).padStart(s>=3600?2:1,'0')+':'+String(s%60).padStart(2,'0')
}
function positionNow(){const len=track?.length||0;return Math.min(len,Math.max(0,(track?.position||0)+(track?.playing?(performance.now()-stamp)/1000*(track?.rate||1):0)))}
 function progress(){
 const len=track?.length||0
 const pos=dragging?$('seek').value*len/1000:positionNow()
 const fraction=len?pos/len:0
 if(!dragging)$('seek').value=Math.round(1000*fraction)
 $('seek').style.setProperty('--progress',fraction*100+'%')
 document.querySelector('.progress b').style.width=(fraction*100)+'%'
 textOf('elapsed',pretty(pos));textOf('duration',len?pretty(len):'–:––')
}
let rawArt='',customURL='',artVersion=0,lastArtRetry=0
function artNorm(s){return String(s||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')}
function albumKey(t){return 'album/'+JSON.stringify([t.artist,t.album||t.title])}
let shown='',shownIdentity='',pendingClear,featuredImage
const coverMemory=new Map(),nextMemory=new Map()
let nextGeneration=0,nextSignature='',fastPollUntil=0
const lookupGate=SunnyArtPolicy.createLookupGate();
function prepareNext(meta){
 const next=meta?.next,key=SunnyArtPolicy.queueTrackKey(next);
 if(!meta?.playing||!key||key===SunnyArtPolicy.queueTrackKey(meta)||!SunnyArtPolicy.playerArtKey(next.urls)){if(nextSignature){nextSignature='';nextGeneration++}return;}
 const signature=key+'|'+SunnyArtPolicy.playerArtKey(next.urls);
 if(signature===nextSignature)return;
 nextSignature=signature;
 const generation=++nextGeneration;
 setTimeout(async()=>{
  if(generation!==nextGeneration||!$('listen').checked||!track?.playing||track.id!=='embedded')return;
  // Only the next visible queue entry; two image requests, no persistent cache.
  const urls=SunnyArtPolicy.previewCandidates(next.urls).slice(0,2);
  await Promise.allSettled(urls.map(async url=>{
   const probe=new Image();probe.referrerPolicy='no-referrer';probe.src=url;
   let timeout;
   try{await Promise.race([probe.decode(),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('timeout')),3000)})])}catch{return}finally{clearTimeout(timeout)}
   if(generation!==nextGeneration)return;
   const quality=Math.min(probe.naturalWidth,probe.naturalHeight);
   if(!quality||Math.max(probe.naturalWidth,probe.naturalHeight)>2000)return;
   const old=nextMemory.get(key);
   if(!old||quality>Math.min(old.probe.naturalWidth,old.probe.naturalHeight)){
    SunnyArtPolicy.cachePut(nextMemory,key,{next,url,probe,bytes:4*probe.naturalWidth*probe.naturalHeight+2*url.length},2,24*1024*1024);
   }
  }));
 },250)
}
function clearNext(){
 nextGeneration++;nextSignature='';nextMemory.clear();
}
clearGeneratedArt(['hd-v3/']).catch(()=>{});
function applyCover(url,img){
 clearTimeout(pendingClear)
 shownIdentity=coverIdentity
 if(shown===url&&(!url||$('artResolution').textContent))return
 const old=shown
 shown=url;featuredImage=img
 const bg=url?'url("'+url+'")':''
 const big=document.querySelector('.bigArt')
 if(old&&old!==url&&url&&big.offsetWidth&&!document.body.classList.contains('quiet')){
  big.querySelector('.previousCover')?.remove()
  const previous=make('span','previousCover')
  previous.style.cssText='position:absolute;inset:0;pointer-events:none;background:var(--base) center/contain no-repeat'
  previous.style.backgroundImage=big.style.backgroundImage
  big.append(previous)
  previous.animate([{opacity:1},{opacity:0}],{duration:210,easing:'ease-out'}).onfinish=()=>previous.remove()
 }
 $('ambientArt').style.backgroundImage=bg
 for(const el of document.querySelectorAll('.artwork')){
  el.style.backgroundImage=bg;el.classList.toggle('hasArt',!!url)
 }
 $('artResolution').textContent=img?img.naturalWidth+' × '+img.naturalHeight+' / '+(bestKind==='custom'?'CUSTOM ARTWORK':SunnyArtPolicy.catalogReady(Math.min(img.naturalWidth,img.naturalHeight),bestKind)?'VERIFIED HD COVER':'SOURCE ARTWORK'):''
 if(old!==url&&old.startsWith('blob:'))setTimeout(()=>URL.revokeObjectURL(old),600)
}
let bestSource='',bestKind='',seekPending=null;
 const catalogReady=()=>SunnyArtPolicy.catalogReady(bestQuality,bestKind)
let coverIdentity='',bestCover='',bestQuality=0
const coverTrackIdentity=t=>t?JSON.stringify([t.id,t.artist,t.album,t.title]):'';
function refreshCover(force=false,playerChanged=false,resetPlayer=false){
 // Metadata may change before the player publishes the new artwork. Invalidating
 // the old player image lets an equally sized new cover replace it.
 if(resetPlayer&&bestKind!=='catalog'&&!customURL){
  bestQuality=0;bestCover='';bestSource='';bestKind='';shownIdentity='';
 }
 const identity=coverTrackIdentity(track);
 if(force)artVersion++;
 return lookupGate.run(identity,()=>identity===coverTrackIdentity(track)?refreshCoverOnce(playerChanged):undefined,force===true);
}
async function refreshCoverOnce(playerChanged=false){
 lastArtRetry=performance.now();const version=++artVersion,t=track
 const identity=coverTrackIdentity(t)
 clearTimeout(pendingClear)
 customURL=''
 if(identity!==coverIdentity){coverIdentity=identity;bestCover='';bestQuality=0;bestSource='';bestKind=''}
 $('pickAlbum').disabled=!t; $('clearAlbum').hidden=true
 if(shownIdentity!==identity){
  $('artResolution').textContent=''
  $('artInfo').textContent=t?'Loading artwork…':'';if($('coverStatus'))$('coverStatus').textContent=t?'Finding artwork…':''
  // A new song never displays the previous track's image after the cache check.
 }
 if(!t){applyCover('');return}
 const key=SunnyArtPolicy.albumCacheKey(t)
 let origin=bestSource||'No cover', errors=[]
 function report(finished=false){
  if(version!==artVersion)return;
  const status=origin+' · Target 1600 px'+(bestKind!=='catalog'&&errors.length?' · '+[...new Set(errors)].join(' / '):'');
  $('artInfo').textContent=status;
  const label=$('coverStatus');
  if(label){label.textContent=featuredImage&&shownIdentity===identity?featuredImage.naturalWidth+' × '+featuredImage.naturalHeight+' · '+(bestKind==='catalog'?'Catalog cover':bestQuality>=720?'Player source':'Low-resolution player image'):(finished?'No cover found':'Finding artwork…');label.title=status}
 }
 async function consider(url,label='Windows',kind='player',cacheable=false){
  if(!url||version!==artVersion||url===bestCover||(kind==='player'&&catalogReady()))return
  const probe=new Image();probe.referrerPolicy='no-referrer';probe.src=url
  let timeout;try{await Promise.race([probe.decode(),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('timeout')),3500)})])}catch{errors.push(label+' unavailable');return}finally{clearTimeout(timeout)}
  if(version!==artVersion)return
  const quality=Math.min(probe.naturalWidth,probe.naturalHeight)
  if(Math.max(probe.naturalWidth,probe.naturalHeight)>4096)return;
  if(SunnyArtPolicy.preferCover(quality,kind,bestQuality,bestKind)){bestQuality=quality;bestCover=url;bestKind=kind;bestSource=origin=label;applyCover(url,probe);report()
   if(kind==='catalog'&&quality>=1000&&cacheable){
    SunnyArtPolicy.cachePut(coverMemory,key,{url,probe,bytes:4*probe.naturalWidth*probe.naturalHeight+2*url.length})
   }}
 }
 const warm=coverMemory.get(key)
 if(warm){coverMemory.delete(key);coverMemory.set(key,warm)}
 if(warm&&bestKind!=='custom'&&SunnyArtPolicy.preferCover(Math.min(warm.probe.naturalWidth,warm.probe.naturalHeight),'catalog',bestQuality,bestKind)){
  bestQuality=Math.min(warm.probe.naturalWidth,warm.probe.naturalHeight);bestCover=warm.url
  bestKind='catalog';bestSource=origin='Recent verified cover';applyCover(warm.url,warm.probe);report()
 }
 const queued=nextMemory.get(SunnyArtPolicy.queueTrackKey(t));
 if(queued&&bestKind!=='custom'&&SunnyArtPolicy.queueMatch(queued.next,t)&&SunnyArtPolicy.preferCover(Math.min(queued.probe.naturalWidth,queued.probe.naturalHeight),'player',bestQuality,bestKind)){
  bestQuality=Math.min(queued.probe.naturalWidth,queued.probe.naturalHeight);bestCover=queued.url;
  bestKind='player';bestSource=origin='Preloaded player cover';applyCover(queued.url,queued.probe);report();
 }
 // Cached art is synchronous and appears before the custom look-up.
 if(shownIdentity!==identity)applyCover('');
 const file=await imageStore(albumKey(t)).catch(()=>null)
 if(version!==artVersion)return
 if(file){
  const url=URL.createObjectURL(file),img=new Image();img.src=url
  try{await img.decode();if(version!==artVersion){URL.revokeObjectURL(url);return}
   customURL=url;bestQuality=0;bestCover='';bestSource='';bestKind='custom'
   applyCover(url,img);$('artInfo').textContent='Custom artwork';if($('coverStatus'))$('coverStatus').textContent=img.naturalWidth+' × '+img.naturalHeight+' · Custom cover';$('clearAlbum').hidden=false;return
  }catch{URL.revokeObjectURL(url)}
 }
 const thumb=playerChanged&&SunnyArtPolicy.playerArtKey(t.urls)?Promise.resolve():consider(rawArt,'Windows','windows')
 report()
 if(version!==artVersion||catalogReady())return
 const meta=t.id==='embedded'?t:await api('ytart').catch(()=>({}))
 if(version!==artVersion)return
 const urls=artNorm(meta.title)===artNorm(t.title)&&(!meta.artist||!t.artist||artNorm(meta.artist)===artNorm(t.artist))?[...(meta.urls||[])]:[]
 if(/^https:\/\//.test(rawArt))urls.push(rawArt)
 // Show the actual player thumbnail first, with HD variants in parallel.
 const urlsToTry=SunnyArtPolicy.previewCandidates(urls)
 if(!urlsToTry.length)errors.push('No matching player image')
 const player=async()=>{
  for(let i=0;i<urlsToTry.length;i+=4){
   if(version!==artVersion||catalogReady()||bestQuality>=1600)break
   await Promise.all(urlsToTry.slice(i,i+4).map(url=>consider(url,'YouTube Music')))
  }
 }
 const catalog=async()=>{
  if(!t.artist)return
  // Let skip bursts settle before spending a provider request.
  await new Promise(done=>setTimeout(done,350))
  if(version!==artVersion||catalogReady())return
  try{
   const result=await api('music',{cmd:'albumart',title:t.title,artist:t.artist,album:t.album})
   if(result.url)await consider(result.url,(['database','memory'].includes(result.via)?'Recent HD cover':result.via==='album'?'Apple album':result.via==='deezer'?'Deezer':result.via==='archive'?'Cover Art Archive':result.via==='linked-apple'?'Linked Apple album':'Apple track')+(result.match?' · '+result.match:''),'catalog',!t.album||artNorm(t.album)===artNorm(result.release))
   else errors.push(result.reason||'No catalog match')
  }catch(e){errors.push(String(e?.message||'Catalog unavailable').slice(0,130))}
 }
 await Promise.allSettled([thumb,player(),catalog()])
 report(true)
}
$('pickAlbum').onclick=()=>{if(track)choosePhoto(albumKey(track),()=>refreshCover(true))}
$('clearAlbum').onclick=()=>{if(track)resetPhoto(albumKey(track),()=>refreshCover(true))}
$('externalMusic').onclick=()=>command('ytmusic',siteTheme())
function drawMusic(data,problem=''){
 const sources=data.sources||[],t=data.track
 if(JSON.stringify(sources)!==selectedList){
  selectedList=JSON.stringify(sources)
  $('sources').replaceChildren(new Option('Auto · YouTube Music first','auto'))
  for(const s of sources)$('sources').add(new Option(s.name+(s.playing?'   • Playing':''),s.id))
  if(!sources.some(s=>s.id===source))source='auto'
  $('sources').value=source
 }
 const changed=t?.title!==track?.title||t?.artist!==track?.artist||t?.id!==track?.id||t?.album!==track?.album
 const playerChanged=!changed&&SunnyArtPolicy.newPlayerArt(track?.urls,t?.urls);
 const resetPlayer=playerChanged&&!SunnyArtPolicy.samePlayerFamily(track?.urls,t?.urls)
 if(!changed&&t&&!SunnyArtPolicy.playerArtKey(t.urls)&&SunnyArtPolicy.playerArtKey(track?.urls))t.urls=track.urls
 if(changed){
  artVersion++;seekPending=null;dragging=false
  if(!document.body.classList.contains('quiet'))for(const node of document.querySelectorAll('.songMeta,.trackInfo h1'))node.animate([{opacity:.76},{opacity:1}],{duration:360,easing:'ease-out'})
 }
 if(!changed&&t&&seekPending){const position=acceptSeekSample(t);if(position===null)t.position=positionNow()}
 track=t||null;stamp=performance.now()
 window.sunnyScene?.(track)
 if(changed&&t?.id==='embedded'&&t.art===undefined)artKey=''
 const oldRaw=rawArt;
 if(changed||!track||t.art!==undefined){artKey=t?.artKey||'';rawArt=t?.art||''}
 const rawChanged=!!rawArt&&oldRaw!==rawArt
 const retry=SunnyArtPolicy.shouldLookup({changed,hasTrack:!!track,custom:!!customURL,quality:bestQuality,elapsed:performance.now()-lastArtRetry,newArtwork:rawChanged||playerChanged,verified:bestKind==='catalog'});
 if(!changed&&playerChanged&&!customURL&&!catalogReady())refreshCover(resetPlayer,true,resetPlayer);
 else if(!changed&&rawChanged&&!customURL&&!catalogReady())refreshCover(true,false);
 else if(retry)refreshCover();
 const off=!$('listen').checked
 document.body.classList.toggle('playing',!!t?.playing)
 textOf('mediaState',t?(t.playing?'NOW PLAYING':'PAUSED')+'   /   '+String(t.name||'Media').toUpperCase():off?'DETECTION OFF':'STANDBY')
 textOf('songTitle',t?.title||(off?'Music detection off':'Ready to listen?'))
 textOf('shortTitle',t?.title||'Media center')
 textOf('shortArtist',t?.artist||t?.name||'Open player ↗')
 textOf('artist',t?.artist||t?.name||(off?'Turn it on in Settings.':'Open YouTube Music or start a song in another player.'))
 textOf('album',t?.album||'')
 textOf('mediaHint',problem||(t?(t.id==='embedded'?'SUNNY  ·  ':'Windows media session  ·  ')+t.name+(t.seek?'  ·  Drag the timeline to seek.':'  ·  Seeking unavailable for this source.'):off?'Media buttons still control the active Windows player.':'Open YouTube Music or play a song in another player. If it does not appear, use Refresh. Only sessions shared with Windows are visible.'))
 $('seek').disabled=!(t?.length&&t.seek)
 for(const b of document.querySelectorAll('[data-action=play]')){
  const action=t?.playing?'Pause':'Play'
  if(b.title!==action){b.title=action;b.setAttribute('aria-label',action);if(t?.playing)b.innerHTML=pauseSvg;else b.replaceChildren(icon('play'))}
 }
 progress();window.sunnyLyricsWake?.()
}
let lastGeneralSample=-Infinity;
let embeddedEpoch=0,checking=false,embeddedTimer=null,metaRequest=null;
const activity=()=>({enabled:$('listen').checked,hidden:document.hidden,phone:!!window.phoneLinked,
 media:!$('Media').hidden&&!window.sunnyIsHostCovered?.(),playing:!!track?.playing,boost:performance.now()<fastPollUntil,
 started:!!window.musicStarted,source});
// Both music samplers share an in-flight metadata request for the same transport generation.
function readEmbedded(){
 const generation=serial;
 if(metaRequest?.generation===generation)return metaRequest.promise;
 const request={generation,promise:null};metaRequest=request;
 request.promise=api('ytart').finally(()=>{if(metaRequest===request)metaRequest=null});
 return request.promise;
}
function scheduleEmbedded(delay=SunnyActivityPolicy.embeddedDelay(activity())){
 clearTimeout(embeddedTimer);embeddedTimer=null;
 if(SunnyActivityPolicy.canSampleEmbedded(activity()))embeddedTimer=setTimeout(pollEmbedded,delay);
}
window.sunnyMusicWake=()=>{
 if(!checking)scheduleEmbedded(0);
 if(!reading&&(!document.hidden||window.phoneLinked)&&(!$('Media').hidden||window.phoneLinked)&&performance.now()-lastGeneralSample>1500){
  clearTimeout(playingTimer);playingTimer=setTimeout(refreshMusic,0)
 }
};
async function pollEmbedded(){
 if(!SunnyActivityPolicy.canSampleEmbedded(activity())){scheduleEmbedded();return}
 if(checking)return;
 checking=true;const current=serial,started=performance.now();let failed=false;
 try{
  const m=await readEmbedded()
  if(serial!==current||!m.title||(!m.playing&&track?.id!=='embedded'))return
  if(track?.id==='embedded'&&track.title===m.title&&track.artist===m.artist&&track.album===m.album&&track.playing===m.playing){
   if(SunnyArtPolicy.newPlayerArt(track.urls,m.urls)){
    const resetPlayer=!SunnyArtPolicy.samePlayerFamily(track.urls,m.urls);
    track={...track,urls:m.urls};
    if(!customURL&&!catalogReady())refreshCover(resetPlayer,true,resetPlayer)
   }
   // The fast player sample also follows scrubs and external seek commands.
   if(!dragging&&Number.isFinite(m.position)&&m.position>=0&&Number.isFinite(m.length)&&m.length>0){
    const now=performance.now(),estimated=(track.position||0)+(track.playing?(now-stamp)/1000*(track.rate||1):0);
    const seeked=Math.abs(m.position-estimated)>.8;
    if(acceptSeekSample(m)!==null){track={...track,position:m.position,length:m.length,rate:Number.isFinite(m.rate)&&m.rate>0?m.rate:1};stamp=now;
    if(seeked){progress();window.sunnyLyricsWake?.()}}
   }
   prepareNext(m);return
  }
  embeddedEpoch++
  const sources=Array.from($('sources').options).slice(1).filter(o=>o.value!=='embedded').map(o=>({id:o.value,name:o.text.replace(/ +• Playing$/,'')}))
  sources.unshift({id:'embedded',name:'YouTube Music · SUNNY',playing:m.playing})
  drawMusic({sources,track:{...m,id:'embedded',name:'YouTube Music',seek:m.length>0}})
  prepareNext(m)
 }catch{failed=true}finally{checking=false;const budget=SunnyActivityPolicy.embeddedDelay(activity());scheduleEmbedded(failed?Math.max(1000,budget):Math.max(25,budget-(performance.now()-started)))}
}
scheduleEmbedded()
async function refreshMusic(){
 clearTimeout(playingTimer)
 if(!$('listen').checked){drawMusic({});return}
 if(reading)return
 if(document.hidden&&!window.phoneLinked)return
 const request=serial,epoch=embeddedEpoch
 reading=true;lastGeneralSample=performance.now()
 try{
  const [meta,data]=await Promise.all([readEmbedded().catch(()=>({})),api('music',{source:source==='embedded'?'auto':source,artKey}).catch(e=>({error:e.message}))])
  if(meta.title){
   if(!window.musicStarted){window.musicStarted=true;window.sunnyMusicWake()}
   data.sources=[{id:'embedded',name:'YouTube Music · SUNNY',playing:meta.playing},...(data.sources||[])]
   if(source==='embedded'||(source==='auto'&&(meta.playing||!data.track?.playing))){
    const win=data.track
    const match=win&&artNorm(win.title)===artNorm(meta.title)&&artNorm(win.artist)===artNorm(meta.artist)
    data.track={...meta,id:'embedded',name:'YouTube Music',seek:meta.length>0}
    if(match&&win.art){data.track.art=win.art;data.track.artKey=win.artKey}
    delete data.error
   }
  }
  if(request===serial&&epoch===embeddedEpoch){drawMusic(data,data.error);if(data.track?.id==='embedded')prepareNext(meta)}
 }
 catch(e){if(request===serial)drawMusic({},'Media session unavailable. '+e.message+' • Windows media buttons are still available.')}
 finally{reading=false;playingTimer=setTimeout(refreshMusic,request!==serial?50:SunnyActivityPolicy.mediaDelay({...activity(),embedded:track?.id==='embedded',covered:!!window.sunnyIsHostCovered?.()}))}
}
// Ignore old position samples briefly after an explicit seek, until the player catches up.
function acceptSeekSample(sample){
 if(!seekPending)return sample.position;
 if(performance.now()>=seekPending.until||Math.abs(sample.position-positionNow())<1.25){seekPending=null;return sample.position}
 return null
}
window.sunnySeekTo=seconds=>{
 if(!track?.seek||!track.length||!Number.isFinite(seconds))return false;
 const position=Math.min(track.length,Math.max(0,seconds));
 track={...track,position};stamp=performance.now();seekPending={until:stamp+1500};
 progress();window.sunnyLyricsWake?.();control('seek',position/track.length);return true
};
async function control(key,ratio=0){
 const commandSeek=seekPending;
 if(['mute','down','up'].includes(key)){command('media',{key});return}
 serial++;
 if(['next','prev','play','seek'].includes(key))fastPollUntil=performance.now()+1800
 try{
  if(track?.id==='embedded')await api('transport',{action:key,ratio})
  else if(track)await api('music',{source:track.id,cmd:key,ratio})
  else if(key!=='seek')await api('media',{key})
 }catch(e){if(key==='seek'&&seekPending===commandSeek)seekPending=null;toast(e.message)}
 serial++;window.sunnyMusicWake();window.sunnyLyricsWake?.();clearTimeout(playingTimer);playingTimer=setTimeout(refreshMusic,275)
}
$('sources').onchange=()=>{source=$('sources').value;clearNext();serial++;window.sunnyMusicWake();refreshMusic()}
$('seek').oninput=()=>{dragging=true;progress()}
$('seek').onchange=()=>{dragging=false;if(track)window.sunnySeekTo(track.length*Number($('seek').value)/1000)}
$('yt').onclick=$('musicHome').onclick=()=>command('ytmusic',siteTheme())
$('refreshMusic').onclick=()=>{serial++;artKey='';lastArtRetry=-Infinity;if(track)refreshCover(true);refreshMusic()}
$('listen').checked=read('listen',true)
$('listen').onchange=()=>{save('listen',$('listen').checked);clearNext();serial++;source='auto';window.sunnyMusicWake();refreshMusic()}
document.addEventListener('visibilitychange',()=>{window.sunnyMusicWake();if(!document.hidden)refreshMusic()})
setInterval(()=>{if(!document.hidden&&!window.sunnyIsHostCovered?.()&&track?.playing&&(!$('Media').hidden||!$('Overview').hidden))progress()},500)
refreshMusic()



