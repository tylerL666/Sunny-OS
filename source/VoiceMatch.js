((query,kind='song',page='')=>{
 if(location.origin!=='https://music.youtube.com')return null;
 const words=s=>String(s||'').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').match(/[\p{L}\p{N}]+/gu)||[];
 const safe=a=>{try{const u=new URL(a.href,location.href);return u.origin===location.origin?u:null}catch{return null}};
 const watch=a=>{
   const u=safe(a);if(!u||u.pathname!=='/watch')return null;
   const v=u.searchParams.get('v'),l=u.searchParams.get('list');
   return /^[\w-]{11}$/.test(v||'')?v+(/^[\w-]{2,180}$/.test(l||'')?'&list='+l:''):null;
 };
 if(page){
   if(!['/playlist','/browse/','/channel/'].some(path=>location.pathname.startsWith(path)))return null;
   const songs=document.querySelectorAll('ytmusic-playlist-shelf-renderer a[href*="watch?v="],ytmusic-shelf-renderer ytmusic-responsive-list-item-renderer a[href*="watch?v="]');
   const entries=Array.from(songs);
   if(kind==='mix'&&entries.length>1){
      const start=Math.floor(Math.random()*entries.length);
      entries.push(...entries.splice(0,start));
   }
   for(const a of entries){
     const id=watch(a);if(!id)continue;
     const l=new URL(location.href).searchParams.get('list');
     return !id.includes('&')&&/^[\w-]{2,180}$/.test(l||'')?id+'&list='+l:id;
   }
   return null;
 }
 if(kind==='mix'){
   if(!['/','/home'].includes(location.pathname))return null;
   const mixes=new Set(),again=new Set();
   for(const item of document.querySelectorAll('ytmusic-two-row-item-renderer,ytmusic-responsive-list-item-renderer,ytmusic-card-shelf-renderer')){
     const shelf=item.closest('ytmusic-carousel-shelf-renderer,ytmusic-shelf-renderer');
     const header=words(shelf?.querySelector('h2,ytmusic-carousel-shelf-basic-header-renderer .title,#title')?.textContent).join(' ');
     const label=words(item.querySelector('.title,yt-formatted-string.title')?.textContent||item.textContent).join(' ');
     const isMix=/^(my supermix|my super mix|my mix( \d+)?|my favorites mix|my favourite mix|my likes mix|your mix)( |$)/.test(label)||/^(your mixes|mixed for you|my mixes)$/.test(header);
     const familiar=/^(listen again|recently played|your favorites|your favourites)$/.test(header);
     if(!isMix&&!familiar)continue;
     for(const a of item.querySelectorAll('a[href]')){
       const u=safe(a);if(!u)continue;
       const id=watch(a),list=u.searchParams.get('list');
       if(isMix&&u.pathname==='/playlist'&&/^[\w-]{2,180}$/.test(list||''))mixes.add('/playlist?list='+list);
       else if(isMix&&id&&id.includes('&list='))mixes.add(id);
       else if(familiar&&id)again.add(id.includes('&list=')?id:id+'&list=RDAMVM'+id);
     }
   }
   const options=Array.from(mixes.size?mixes:again);
   if(!options.length){window.scrollBy(0,500);return null}
   return options[Math.floor(Math.random()*options.length)];
 }
 if(location.pathname!=='/search')return null;
 const parts=query.split(/\s+by\s+/i),title=words(parts[0]),artist=words(parts.slice(1).join(' '));
 if(!title.length)return null;
 const coverage=(wanted,got)=>wanted.filter(w=>got.includes(w)).length/wanted.length;
 let best=null,score=0;
 for(const row of document.querySelectorAll('ytmusic-responsive-list-item-renderer,ytmusic-card-shelf-renderer,ytmusic-two-row-item-renderer')){
   const text=words(row.textContent);
   const ar=artist.length?coverage(artist,text):1;
   if(ar<.7)continue;
   for(const a of row.querySelectorAll('a[href]')){
    const u=safe(a);if(!u)continue;
    const name=words(a.textContent?.trim()||row.querySelector('.title')?.textContent);
    const t=coverage(title,name),exact=name.join(' ')===title.join(' ');
    let result=watch(a),points=0;
    if(kind==='album'||kind==='playlist'){
     const l=u.searchParams.get('list');
     if(kind==='playlist'&&u.pathname==='/playlist'&&/^[\w-]{2,180}$/.test(l||''))result='/playlist?list='+l;
     else if(kind==='album'&&/^\/browse\/MPRE[\w-]+$/.test(u.pathname))result=u.pathname;
     else if(kind==='album'&&u.pathname==='/playlist'&&/^OLAK5uy[\w-]+$/.test(l||''))result='/playlist?list='+l;
     else continue;
     if(t<.8)continue;
     points=t*3+ar+(exact?2:0);
    }else if(kind==='artist'){
     if(/^\/(?:browse|channel)\/UC[\w-]+$/.test(u.pathname)&&exact){result=u.pathname;points=5;}
     else if(result&&coverage(title,text)===1&&text.includes('song'))points=2;
     else continue;
    }else{
     if(!result)continue;
     if(t>=.6&&(artist.length||coverage(title,text)>=.75))points=t*3+ar+(exact?1:0)+(text.includes('song')?.2:0);
     else if(!artist.length&&coverage(title,text)===1)points=1.5;
    }
    if(points>score){best=result;score=points}
   }
 }
 return best;
})
