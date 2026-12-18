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
function progress(){
 const len=track?.length||0
 const pos=dragging?$('seek').value*len/1000:Math.min(len,Math.max(0,(track?.position||0)+(track?.playing?(performance.now()-stamp)/1000*(track?.rate||1):0)))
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
const coverMemory=new Map()
const lookupGate=SunnyArtPolicy.createLookupGate();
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
 $('artResolution').textContent=img?img.naturalWidth+' × '+img.naturalHeight+' / '+(bestKind==='custom'?'CUSTOM ARTWORK':bestKind==='catalog'&&Math.min(img.naturalWidth,img.naturalHeight)>=720?'VERIFIED HD COVER':'SOURCE ARTWORK'):''
 if(old!==url&&old.startsWith('blob:'))setTimeout(()=>URL.revokeObjectURL(old),600)
}
let bestSource='',bestKind=''
let coverIdentity='',bestCover='',bestQuality=0
const coverTrackIdentity=t=>t?JSON.stringify([t.id,t.artist,t.album,t.title]):'';
function refreshCover(force=false,playerChanged=false){
 // Metadata may change before the player publishes the new artwork. Invalidating
 // the old player image lets an equally sized new cover replace it.
 if(playerChanged&&bestKind!=='catalog'&&!customURL){
  bestQuality=0;bestCover='';bestSource='';bestKind='';shownIdentity='';
 }
 return lookupGate.run(coverTrackIdentity(track),()=>refreshCoverOnce(playerChanged),force===true);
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
  pendingClear=setTimeout(()=>{if(version===artVersion&&shownIdentity!==identity)applyCover('')},650)
 }
 if(!t){applyCover('');return}
 const key='hd-v3/'+identity
 const file=await imageStore(albumKey(t)).catch(()=>null)
 if(version!==artVersion)return
 if(file){
  const url=URL.createObjectURL(file),img=new Image();img.src=url
  try{await img.decode();if(version!==artVersion){URL.revokeObjectURL(url);return}
   customURL=url;bestQuality=0;bestCover='';bestSource='';bestKind='custom'
   applyCover(url,img);$('artInfo').textContent='Custom artwork';if($('coverStatus'))$('coverStatus').textContent=img.naturalWidth+' × '+img.naturalHeight+' · Custom cover';$('clearAlbum').hidden=false;return
  }catch{URL.revokeObjectURL(url)}
 }
 let origin=bestSource||'No cover', errors=[]
 function report(finished=false){
  if(version!==artVersion)return;
  const status=origin+' · Target 1600 px'+(bestKind!=='catalog'&&errors.length?' · '+[...new Set(errors)].join(' / '):'');
  $('artInfo').textContent=status;
  const label=$('coverStatus');
  if(label){label.textContent=featuredImage&&shownIdentity===identity?featuredImage.naturalWidth+' × '+featuredImage.naturalHeight+' · '+(bestKind==='catalog'?'Catalog cover':bestQuality>=720?'Player source':'Low-resolution player image'):(finished?'No cover found':'Finding artwork…');label.title=status}
 }
 async function consider(url,label='Windows',kind='player'){
  if(!url||version!==artVersion||url===bestCover||(kind==='player'&&bestKind==='catalog'&&bestQuality>=720))return
  const probe=new Image();probe.referrerPolicy='no-referrer';probe.src=url
  try{await Promise.race([probe.decode(),new Promise((_,reject)=>setTimeout(()=>reject(Error('timeout')),3500))])}catch{errors.push(label+' unavailable');return}
  if(version!==artVersion)return
  const quality=Math.min(probe.naturalWidth,probe.naturalHeight)
  if(SunnyArtPolicy.preferCover(quality,kind,bestQuality,bestKind)){bestQuality=quality;bestCover=url;bestKind=kind;bestSource=origin=label;applyCover(url,probe);report()
   if(kind==='catalog'&&quality>=720){
    coverMemory.delete(key);coverMemory.set(key,{url,probe})
    if(coverMemory.size>3)coverMemory.delete(coverMemory.keys().next().value)
   }}
 }
 const warm=coverMemory.get(key)
 if(warm&&Math.min(warm.probe.naturalWidth,warm.probe.naturalHeight)>bestQuality){
  bestQuality=Math.min(warm.probe.naturalWidth,warm.probe.naturalHeight);bestCover=warm.url
  bestKind='catalog';bestSource=origin='Recent verified cover';applyCover(warm.url,warm.probe);report()
 }
 const thumb=playerChanged&&SunnyArtPolicy.playerArtKey(t.urls)?Promise.resolve():consider(rawArt,'Windows','windows')
 report()
 if(version!==artVersion||(bestKind==='catalog'&&bestQuality>=720))return
 const meta=t.id==='embedded'?t:await api('ytart').catch(()=>({}))
 if(version!==artVersion)return
 const urls=artNorm(meta.title)===artNorm(t.title)&&(!meta.artist||!t.artist||artNorm(meta.artist)===artNorm(t.artist))?[...(meta.urls||[])]:[]
 if(/^https:\/\//.test(rawArt))urls.push(rawArt)
 const choices=new Set()
 for(const src of urls){
  let u;try{u=new URL(src)}catch{continue}
  if(!/^https:\/\/(lh[3-6]\.(googleusercontent|ggpht)\.com|i\.ytimg\.com)$/.test(u.origin)||u.username||u.password)continue
  const hd=new URL(src)
  if(u.hostname.startsWith('lh')){
   const base=u.pathname.replace(/=(?:w\d+|s\d+)[^/]*$/,'')
   hd.pathname=base+'=s0';choices.add(hd.href)
   hd.pathname=base+'=s1600';choices.add(hd.href)
   for(const size of [1600,1000]){hd.pathname=base+'=w'+size+'-h'+size+'-l90-rj';choices.add(hd.href)}
  }else if(/\/vi(?:_webp)?\//.test(hd.pathname)){
   hd.pathname=hd.pathname.replace(/[^/]+(\.jpg|\.webp)$/,'maxresdefault$1');choices.add(hd.href)
  }
  choices.add(u.href)
 }
 if(!choices.size)errors.push('No matching player image')
 const urlsToTry=[...choices].slice(0,8)
 const player=async()=>{
  for(let i=0;i<urlsToTry.length;i+=3){
   if(version!==artVersion||(bestKind==='catalog'&&bestQuality>=720))break
   await Promise.all(urlsToTry.slice(i,i+3).map(url=>consider(url,'YouTube Music')))
  }
 }
 const catalog=async()=>{
  if(!t.artist)return
  // Let skip bursts settle before spending a provider request.
  await new Promise(done=>setTimeout(done,1000))
  if(version!==artVersion||(bestKind==='catalog'&&bestQuality>=720))return
  try{
   const result=await api('music',{cmd:'albumart',title:t.title,artist:t.artist,album:t.album})
   if(result.url)await consider(result.url,(['database','memory'].includes(result.via)?'Recent HD cover':result.via==='album'?'Apple album':'Apple track')+(result.match?' · '+result.match:''),'catalog')
   else errors.push(result.reason||'No catalog match')
  }catch{errors.push('Catalog unavailable')}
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
 const playerChanged=!changed&&SunnyArtPolicy.newPlayerArt(track?.urls,t?.urls)
 if(!changed&&t&&!SunnyArtPolicy.playerArtKey(t.urls)&&SunnyArtPolicy.playerArtKey(track?.urls))t.urls=track.urls
 if(changed){
  dragging=false
  if(!document.body.classList.contains('quiet'))for(const node of document.querySelectorAll('.songMeta,.trackInfo h1'))node.animate([{opacity:.76},{opacity:1}],{duration:360,easing:'ease-out'})
 }
 track=t||null;stamp=performance.now()
 window.sunnyScene?.(track)
 if(changed&&t?.id==='embedded'&&t.art===undefined)artKey=''
 const oldRaw=rawArt;
 if(changed||!track||t.art!==undefined){artKey=t?.artKey||'';rawArt=t?.art||''}
 const rawChanged=!!rawArt&&oldRaw!==rawArt
 const retry=SunnyArtPolicy.shouldLookup({changed,hasTrack:!!track,custom:!!customURL,quality:bestQuality,elapsed:performance.now()-lastArtRetry,newArtwork:rawChanged||playerChanged,verified:bestKind==='catalog'});
 if(!changed&&playerChanged&&!customURL&&bestKind!=='catalog')refreshCover(true,true);
 else if(!changed&&rawChanged&&!customURL&&bestKind!=='catalog')refreshCover(true,false);
 else if(retry)refreshCover();
 const off=!$('listen').checked
 document.body.classList.toggle('playing',!!t?.playing)
 textOf('mediaState',t?(t.playing?'NOW PLAYING':'PAUSED')+'   /   '+t.name.toUpperCase():off?'DETECTION OFF':'STANDBY')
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
 progress()
}
let embeddedEpoch=0,checking=false
// Poll only embedded metadata between slower Windows session scans.
setInterval(async()=>{
 if(checking||(document.hidden&&!window.phoneLinked)||!$('listen').checked||!['auto','embedded'].includes(source)||!window.musicStarted)return
 checking=true
 const current=serial
 try{
  const m=await api('ytart')
  if(serial!==current||!m.title||(!m.playing&&track?.id!=='embedded'))return
  if(track?.id==='embedded'&&track.title===m.title&&track.artist===m.artist&&track.album===m.album&&track.playing===m.playing){
   if(SunnyArtPolicy.newPlayerArt(track.urls,m.urls)){
    track={...track,urls:m.urls};
    if(!customURL&&bestKind!=='catalog')refreshCover(true,true)
   }
   return
  }
  embeddedEpoch++
  const sources=Array.from($('sources').options).slice(1).filter(o=>o.value!=='embedded').map(o=>({id:o.value,name:o.text.replace(/ +• Playing$/,'')}))
  sources.unshift({id:'embedded',name:'YouTube Music · SUNNY',playing:m.playing})
  drawMusic({sources,track:{...m,id:'embedded',name:'YouTube Music',seek:m.length>0}})
 }catch{}finally{checking=false}
},450)
async function refreshMusic(){
 clearTimeout(playingTimer)
 if(!$('listen').checked){drawMusic({});return}
 if(reading)return
 if(document.hidden&&!window.phoneLinked){playingTimer=setTimeout(refreshMusic,4500);return}
 const request=serial,epoch=embeddedEpoch
 reading=true
 try{
  const [meta,data]=await Promise.all([api('ytart').catch(()=>({})),api('music',{source:source==='embedded'?'auto':source,artKey}).catch(e=>({error:e.message}))])
  if(meta.title){
   window.musicStarted=true
   data.sources=[{id:'embedded',name:'YouTube Music · SUNNY',playing:meta.playing},...(data.sources||[])]
   if(source==='embedded'||(source==='auto'&&(meta.playing||!data.track?.playing))){
    const win=data.track
    const match=win&&artNorm(win.title)===artNorm(meta.title)&&artNorm(win.artist)===artNorm(meta.artist)
    data.track={...meta,id:'embedded',name:'YouTube Music',seek:meta.length>0}
    if(match&&win.art){data.track.art=win.art;data.track.artKey=win.artKey}
    delete data.error
   }
  }
  if(request===serial&&epoch===embeddedEpoch)drawMusic(data,data.error)
 }
 catch(e){if(request===serial)drawMusic({},'Media session unavailable. '+e.message+' • Windows media buttons are still available.')}
 finally{reading=false;playingTimer=setTimeout(refreshMusic,request!==serial?50:track?.playing?2200:3800)}
}
async function control(key,ratio=0){
 if(['mute','down','up'].includes(key)){command('media',{key});return}
 try{
  if(track?.id==='embedded')await api('transport',{action:key,ratio})
  else if(track)await api('music',{source:track.id,cmd:key,ratio})
  else if(key!=='seek')await api('media',{key})
 }catch(e){toast(e.message)}
 serial++;clearTimeout(playingTimer);playingTimer=setTimeout(refreshMusic,275)
}
$('sources').onchange=()=>{source=$('sources').value;serial++;refreshMusic()}
$('seek').oninput=()=>{dragging=true;progress()}
$('seek').onchange=()=>{dragging=false;const ratio=$('seek').value/1000;if(track){track.position=track.length*ratio;stamp=performance.now();control('seek',ratio)}}
$('yt').onclick=$('musicHome').onclick=()=>command('ytmusic',siteTheme())
$('refreshMusic').onclick=()=>{serial++;artKey='';lastArtRetry=-Infinity;if(track)refreshCover(true);refreshMusic()}
$('listen').checked=read('listen',true)
$('listen').onchange=()=>{save('listen',$('listen').checked);serial++;source='auto';refreshMusic()}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshMusic()})
setInterval(()=>{if(!document.hidden&&track?.playing)progress()},500)
refreshMusic()
