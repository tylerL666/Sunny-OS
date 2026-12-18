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
 function preferCover(quality,kind,bestQuality,bestKind){
   if(!quality)return false;
   if(kind==='catalog'&&quality>=720&&bestKind!=='catalog')return true;
   if(bestKind==='catalog'&&bestQuality>=720&&kind!=='catalog')return false;
   return quality>bestQuality||(quality===bestQuality&&kind==='player'&&bestKind==='windows');
 }
 function shouldLookup({changed,hasTrack,custom,quality,elapsed,newArtwork,verified=false}){
   if(changed)return true;
   if(!hasTrack||custom||(verified&&quality>=720))return false;
   return newArtwork||elapsed>45000;
 }
 const api={createLookupGate,shouldLookup,playerArtKey,newPlayerArt,preferCover};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 else root.SunnyArtPolicy=api;
})(globalThis);
