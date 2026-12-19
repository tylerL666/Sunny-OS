'use strict';
(function(root){
 function createLookupGate(){
   let current=null;
   return {run(identity,job,force=false){
     if(!force&&current?.identity===identity)return current.promise;
     // Different songs supersede an old lookup; its caller's generation guard
     // rejects any stale result. Repeated polls for one song share one lookup.
     const entry={identity,promise:null};
     current=entry;
     entry.promise=Promise.resolve().then(job).finally(()=>{if(current===entry)current=null});
     return entry.promise;
   }};
 }
 function playerArtKey(urls){
   return [...new Set((Array.isArray(urls)?urls:[]).filter(u=>typeof u==='string'&&u.startsWith('https://')&&u.length<1500))].sort().join('\n');
 }
 function newPlayerArt(previous,next){
   const key=playerArtKey(next);
   return !!key&&key!==playerArtKey(previous);
 }
 function catalogReady(quality,kind){return kind==='catalog'&&quality>=1000}
 function preferCover(quality,kind,bestQuality,bestKind){
   if(!quality)return false;
   if(catalogReady(quality,kind)&&bestKind!=='catalog')return true;
   if(catalogReady(bestQuality,bestKind)&&kind!=='catalog')return false;
   return quality>bestQuality||(quality===bestQuality&&kind==='player'&&bestKind==='windows');
 }
 function shouldLookup({changed,hasTrack,custom,quality,elapsed,newArtwork,verified=false}){
   if(changed)return true;
   if(!hasTrack||custom||(verified&&quality>=1000))return false;
   return newArtwork||elapsed>45000;
 }
 function albumCacheKey(t){
   const clean=value=>String(value||'').normalize('NFKC').trim().toLocaleLowerCase().replace(/\s+/g,' ');
   const artist=clean(t?.artist),album=clean(t?.album),title=clean(t?.title);
   return artist&&album?JSON.stringify([artist,'album',album]):JSON.stringify([artist,'track',title]);
 }
 function previewCandidates(urls){
   const direct=new Set(),hd=new Set(),fallback=new Set();
   for(const src of urls||[]){
     let u;try{u=new URL(src)}catch{continue}
     if(!/^https:\/\/(lh[3-6]\.(googleusercontent|ggpht)\.com|i\.ytimg\.com)$/.test(u.origin)||u.username||u.password)continue;
     direct.add(u.href);
     const v=new URL(u.href);
     if(u.hostname.startsWith('lh')){
       const base=u.pathname.replace(/=(?:w\d+|s\d+)[^/]*$/,'');
       v.pathname=base+'=s1600';hd.add(v.href);
       v.pathname=base+'=w1600-h1600-l90-rj';fallback.add(v.href);
     }else if(/\/vi(?:_webp)?\//.test(v.pathname)){
       v.pathname=v.pathname.replace(/[^/]+(\.jpg|\.webp)$/,'maxresdefault$1');hd.add(v.href);
     }
   }
   const d=[...direct],h=[...hd];
   return [...new Set([d[0],h[0],...d.slice(1),...h.slice(1),...fallback].filter(Boolean))].slice(0,8);
 }
 function cachePut(cache,key,value,limit=4,byteLimit=48*1024*1024){
   cache.delete(key);cache.set(key,value);
   const bytes=()=>[...cache.values()].reduce((total,item)=>total+item.bytes,0);
   while(cache.size>limit||bytes()>byteLimit)cache.delete(cache.keys().next().value);
 }
 function queueTrackKey(t){
   const clean=value=>String(value||'').normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
   const artist=clean(t?.artist),title=clean(t?.title);
   return artist&&title?JSON.stringify([artist,title]):'';
 }
 function imageFamily(url){
   try{
     const u=new URL(url);
     if(!previewCandidates([url]).length)return '';
     if(u.hostname.startsWith('lh'))return u.pathname.replace(/=(?:w\d+|s\d+)[^/]*$/,'');
     return u.pathname.replace(/\/[^/]+\.(jpg|webp)$/,'');
   }catch{return ''}
 }
 function samePlayerFamily(a,b){
   const families=(a||[]).map(imageFamily).filter(Boolean);
   return (b||[]).map(imageFamily).some(v=>v&&families.includes(v));
 }
 function queueMatch(queued,now){
   if(!queueTrackKey(now)||queueTrackKey(queued)!==queueTrackKey(now))return false;
   if(queued.album&&now.album&&albumCacheKey(queued)!==albumCacheKey(now))return false;
   const queuedImages=(queued.urls||[]).map(imageFamily).filter(Boolean);
   const nowImages=(now.urls||[]).map(imageFamily).filter(Boolean);
   // Don't substitute another version of an identically named song.
   return queuedImages.length>0&&(nowImages.length?nowImages.some(u=>queuedImages.includes(u)):!!(queued.album&&now.album&&albumCacheKey(queued)===albumCacheKey(now)));
 }
 const api={catalogReady,samePlayerFamily,createLookupGate,shouldLookup,playerArtKey,newPlayerArt,preferCover,albumCacheKey,previewCandidates,cachePut,queueTrackKey,queueMatch};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 else root.SunnyArtPolicy=api;
})(globalThis);

