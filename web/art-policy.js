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
 function shouldLookup({changed,hasTrack,custom,quality,elapsed,newArtwork}){
   if(changed)return true;
   if(!hasTrack||custom||quality>=1600)return false;
   return (newArtwork&&elapsed>2500)||elapsed>60000;
 }
 const api={createLookupGate,shouldLookup};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 else root.SunnyArtPolicy=api;
})(globalThis);
