'use strict';
(()=>{
 const P=SunnyLyricsPolicy,button=$('lyricsToggle'),panel=$('lyricsPanel'),media=$('Media'),cinema=$('cinematic'),list=$('lyricsLines'),status=$('lyricsStatus'),source=$('lyricsSource'),online=$('onlineLyrics');
 const info='Online lookup sends current song details to LRCLIB. Use only lyrics you have permission to use.';
 const memory=new Map(),imports=new Map(),offsets=new Map();
 let manualUntil=0,manualWasActive=false,trackSnapshot=null,offset=0;
 let enabled=read('lyricsEnabled',false)===true,timer,trackKey=null,generation=0,active=-2,lines=[],timed=false,request=null,blockedUntil=0,importKey='';
 const options=$('lyricsOptions');
 online.checked=read('onlineLyrics',false);
 const visible=()=>enabled&&!media.hidden&&!cinema.hidden&&!document.hidden&&!window.sunnyIsHostCovered?.();
 const message=text=>{if(status.textContent!==text)status.textContent=text};
 function cachePut(map,key,value){map.delete(key);map.set(key,value);while(map.size>6)map.delete(map.keys().next().value)}
 function updateTiming(){ $('lyricsTiming').hidden=!timed||!lines.length; $('lyricsOffset').textContent=(offset>0?'+':'')+offset.toFixed(2)+' s'}
 function setOffset(delta,reset=false){offset=reset?0:P.adjustOffset(offset,delta);if(trackKey)cachePut(offsets,trackKey,offset);active=-2;updateTiming();schedule()}
 $('lyricsEarlier').onclick=()=>setOffset(.25);$('lyricsLater').onclick=()=>setOffset(-.25);$('lyricsOffset').onclick=()=>setOffset(0,true);
 function draw(item){
   lines=item?.lines||[];timed=!!item?.timed;active=-2;manualUntil=0;manualWasActive=false;list.replaceChildren();
   const fragment=document.createDocumentFragment();
   for(const line of lines){const el=document.createElement('div');el.className='lyricLine';el.textContent=line.text||'·';if(timed&&track?.seek){el.classList.add('seekable');el.title='Click to seek here';el.onclick=e=>{if(e.detail>1||!visible()||!P.sameSong(trackSnapshot,track))return;manualUntil=0;window.sunnySeekTo?.(line.time-offset)}}fragment.append(el)}
   list.append(fragment);list.scrollTop=0;
   panel.classList.toggle('has-lyrics',lines.length>0);panel.classList.toggle('is-timed',timed);
   if(lines.length)options.open=false;else if(!online.checked)options.open=true;
   updateEdge();updateTiming();
   message(item?.message||(!lines.length?'No lyrics available':timed?'Synced lyrics':'Plain lyrics · no timing available'));
   source.textContent=item?.source||info;
 }
 function updateEdge(){const edge=Math.max(0,Math.floor(list.clientHeight*.5-14));list.style.setProperty('--lyrics-edge',edge+'px')}
 const resize=new ResizeObserver(()=>{updateEdge();if(timed&&lines.length)active=-2});resize.observe(list);
 function update(){
   if(!visible())return;
   const current=P.identity(track);
   if(trackKey===null||!P.sameSong(trackSnapshot,track)){trackSnapshot=track?{...track}:null;trackKey=current;offset=offsets.get(current)||0;start(track);}
   if(timed&&lines.length&&track){
     const position=Math.min(track.length||Infinity,Math.max(0,(track.position||0)+(track.playing?(performance.now()-stamp)/1000*(track.rate||1):0)));
     const i=P.currentLine(lines,position+offset),manual=performance.now()<manualUntil;
     if(manualWasActive&&!manual)active=-2;
     manualWasActive=manual;
     if(i!==active){
       for(const el of list.querySelectorAll('.active,.near')){el.classList.remove('active','near');el.removeAttribute('aria-current')}
       active=i;
       for(const idx of [i-2,i-1,i+1,i+2])if(idx>=0&&idx<lines.length)list.children[idx].classList.add('near');
       if(i>=0){const el=list.children[i];el.classList.add('active');el.setAttribute('aria-current','true');
         const top=el.offsetTop-list.clientHeight*.5+el.offsetHeight/2;
         if(!manual)list.scrollTo({top:Math.max(0,top),behavior:document.body.classList.contains('quiet')?'instant':'smooth'});
       }else if(!manual)list.scrollTo({top:0,behavior:'instant'});
     }
   }
 }
 // Reading ahead should not be interrupted by each new synced line.
 const browse=()=>{manualUntil=performance.now()+5000;manualWasActive=true};
 list.addEventListener('wheel',browse,{passive:true});list.addEventListener('touchstart',browse,{passive:true});
 list.addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown','PageUp','PageDown','Home','End'].includes(e.key))browse()});
 function schedule(){
   clearTimeout(timer);
   if(!visible())return;
   update();timer=setTimeout(schedule,SunnyActivityPolicy.lyricsDelay(!!track?.playing,timed,lines.length>0));
 }
 window.sunnyLyricsWake=()=>{if(visible())schedule()};
 function stop(){generation++;request?.abort();request=null;clearTimeout(timer)}
 async function start(t){
   stop();const gen=generation,key=trackKey||P.identity(t);
   draw(null);if(!key){message('Play a song to see lyrics.');return}
   const local=imports.get(key),cached=memory.get(key);
   if(local)return draw(local);
   if(online.checked&&cached)return draw(cached);
   if(!online.checked){message('Enable online lyrics or import an LRC file.');return}
   if(!Number.isFinite(t.length)||t.length<1||t.length>3600){message('Track duration unavailable. Import LRC to sync manually.');return}
   if(Date.now()<blockedUntil){message('Provider cooling down · try again later.');return}
   message('Finding timed lyrics…');
   await new Promise(done=>setTimeout(done,450));
   if(gen!==generation||!visible()||!online.checked)return;
   const controller=new AbortController();request=controller;
   const timeout=setTimeout(()=>controller.abort(),9000);
   try{
     const query=new URLSearchParams({track_name:t.title.slice(0,180),artist_name:t.artist.slice(0,180),duration:String(Math.round(t.length))});
     if(t.album)query.set('album_name',t.album.slice(0,180));
     const response=await fetch('https://lrclib.net/api/get?'+query,{signal:controller.signal,credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',headers:{'X-User-Agent':'SunnyOS/8.2 (https://github.com/tylerL666/Sunny-OS)'}});
     if(response.status===429||response.status===503){
       const header=response.headers.get('Retry-After'),delay=Number(header);
       const seconds=header&&Number.isFinite(delay)?delay:header&&Number.isFinite(Date.parse(header))?Math.max(1,(Date.parse(header)-Date.now())/1000):60;
       blockedUntil=Date.now()+Math.max(60,seconds)*1000+Math.random()*3000;
       throw Error('Lyrics provider is busy · try again later.');
     }
     if(response.status===404)throw Error('No matching lyrics · import LRC if you have one.');
     if(!response.ok)throw Error('Lyrics provider unavailable.');
     const reader=response.body.getReader(),chunks=[];let size=0;
     try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>600000)throw Error('Lyrics response too large.');chunks.push(value)}}finally{await reader.cancel().catch(()=>{})}
     const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length}
     const data=JSON.parse(new TextDecoder().decode(bytes));
     if(gen!==generation||!visible()||!P.sameSong(t,track))return;
     if(!P.matches(t,data))throw Error('No verified match for this version of the song.');
     let item={lines:[],timed:false,source:'LRCLIB · online, temporary memory only'};
     if(data.instrumental)item.message='Instrumental track';
     else{
       item.lines=P.parseLrc(data.syncedLyrics);item.timed=item.lines.length>0;
       if(!item.timed&&typeof data.plainLyrics==='string'&&data.plainLyrics.length<=200000)item.lines=data.plainLyrics.split(/\r?\n/).slice(0,2000).map(text=>({text:text.slice(0,1000)}));
     }
     cachePut(memory,key,item);draw(item);
   }catch(e){if(gen===generation&&visible())message(e.name==='AbortError'?'Lyrics lookup timed out.':String(e.message||'Lyrics unavailable.').slice(0,160))}
   finally{clearTimeout(timeout);if(request===controller)request=null}
 }
 function refresh(){trackKey=null;trackSnapshot=null;if(visible())schedule()}
 function sync(){
   const now=!media.hidden&&!cinema.hidden;
   button.hidden=media.hidden;panel.hidden=!now||!enabled;button.setAttribute('aria-pressed',String(now&&enabled));
   cinema.classList.toggle('lyrics-open',now&&enabled);
   if(visible())refresh();else{stop();trackKey=null}
 }
 button.onclick=()=>{if(!media.hidden&&cinema.hidden){enabled=true;$('cinema').click()}else enabled=!enabled;save('lyricsEnabled',enabled);sync()};
 addEventListener('keydown',e=>{if(e.ctrlKey&&e.shiftKey&&e.code==='KeyL'&&!media.hidden&&!cinema.hidden&&!e.target.closest?.('input,textarea,select,[contenteditable]')){e.preventDefault();button.click()}});
 $('lyricsClose').onclick=()=>{enabled=false;save('lyricsEnabled',false);sync()};
 online.onchange=()=>{save('onlineLyrics',online.checked);if(!online.checked)memory.clear();stop();refresh()};
 $('lyricsRetry').onclick=()=>{if(trackKey)memory.delete(trackKey);stop();refresh()};
 $('lyricsImport').onclick=()=>{importKey=trackKey||P.identity(track);if(!importKey)return message('Play a track before importing lyrics.');$('lyricsFile').click()};
 $('lyricsFile').onchange=async()=>{
   const input=$('lyricsFile'),file=input.files[0],key=importKey;input.value='';importKey='';
   if(!file||!key)return;
   if(key!==trackKey)return message('The song changed. Import lyrics again for the current track.');
   if(file.size>200000)return message('LRC file must be under 200 KB.');
   try{const parsed=P.parseLrc(await file.text());if(!parsed.length)throw Error('No valid timestamps in this LRC file.');
     const item={lines:parsed,timed:true,source:'Imported LRC · temporary memory only'};
     cachePut(imports,key,item);if(trackKey===key){stop();refresh()}
   }catch(e){message(e.message||'Could not read LRC.')}
 };
 const observer=new MutationObserver(sync);for(const el of [media,cinema])observer.observe(el,{attributes:true,attributeFilter:['hidden']});
 document.addEventListener('visibilitychange',sync);window.addEventListener('sunnyhostvisibility',sync);sync();
})();


