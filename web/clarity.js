'use strict';
(()=>{
 const enabled=$('clarityOn'),status=$('clarityState'),clear=$('clarityClear');
 const MAX_COUNT=5,MAX_BYTES=16*1024*1024;
 const copies=new Map(),originals=new Set(),failed=new Map(),pending=new Map();
 let kick=null;const visible=()=>!document.hidden&&!window.sunnyIsHostCovered?.();
 let bytes=0,active=false,working="",workingEpoch=-1,generation=0;
 enabled.checked=read('clarityOn',true);
 function report(text){status.textContent=text}
 function state(){
   if(!enabled.checked)return report('Original artwork selected');
   report(active||pending.size?'Enhancing visible artwork… · temporary memory only':
      'Automatic · '+copies.size+' temporary copies · no extra saved wallpaper files');
 }
 function dimensions(w,h){
   const scale=Math.min(3840/w,2160/h);
   return scale>1.01?[Math.round(w*scale),Math.round(h*scale)]:null;
 }
 function put(src,blob){
   if(blob.size>MAX_BYTES)return false;
   while(copies.size>=MAX_COUNT||bytes+blob.size>MAX_BYTES){
     const oldest=copies.keys().next().value,entry=copies.get(oldest);
     copies.delete(oldest);bytes-=entry.size;
     // Existing image elements keep their decoded image. Wait before revoking
     // so a running crossfade can still finish.
     setTimeout(()=>URL.revokeObjectURL(entry.url),15000);
   }
   copies.set(src,{url:URL.createObjectURL(blob),size:blob.size});bytes+=blob.size;
   return true;
 }
 function discard(){
   for(const c of copies.values())setTimeout(()=>URL.revokeObjectURL(c.url),1000);
   clearTimeout(kick);kick=null;copies.clear();bytes=0;originals.clear();failed.clear();pending.clear();generation++;
 }
 async function canvasFallback(img,w,h){
   const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
   try{
     const ctx=canvas.getContext('2d');
     if(!ctx)throw Error('Canvas unavailable');
     ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(img,0,0,w,h);
     return await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Encoding unavailable')),'image/webp',.90));
   }finally{canvas.width=canvas.height=1}
 }
 async function build(src){
   const img=new Image();img.decoding='async';img.src=src;
   let decodeTimer;try{await Promise.race([img.decode(),new Promise((_,bad)=>{decodeTimer=setTimeout(()=>bad(Error('Artwork load timed out')),8000)})])}finally{clearTimeout(decodeTimer)}
   const size=dimensions(img.naturalWidth,img.naturalHeight);
   if(!size)return null;
   const [w,h]=size;
   let worker,bitmap;
   try{
     bitmap=await createImageBitmap(img);
     worker=new Worker('/clarity-worker.js');
     return await new Promise((resolve,reject)=>{
       const timer=setTimeout(()=>reject(Error('Worker timed out')),12000);
       worker.onerror=()=>{clearTimeout(timer);reject(Error('Worker failed'))};
       worker.onmessage=({data})=>{clearTimeout(timer);data.blob?resolve(data.blob):reject(Error(data.error||'Encoding unavailable'))};
       worker.postMessage({bitmap,w,h},[bitmap]);
     });
   }catch(e){if(!visible())throw e;return await canvasFallback(img,w,h)}
   finally{worker?.terminate();try{bitmap?.close()}catch{}}
 }
 function schedulePump(){
   if(active||kick!==null||!enabled.checked||!pending.size||!visible())return;
   kick=setTimeout(()=>{kick=null;void pump()},250);
 }
 async function pump(){
   if(active||!enabled.checked||!visible())return;
   active=true;state();
   try{
     while(enabled.checked&&pending.size&&visible()){
       // The last requested scene takes priority over artwork no longer on screen.
       const src=[...pending.keys()].at(-1),epoch=pending.get(src);pending.delete(src);
       if(copies.has(src)||originals.has(src))continue;
       working=src;workingEpoch=epoch;
       try{
         const blob=await build(src);
         if(epoch!==generation||!enabled.checked)continue;
         if(!blob){originals.add(src);continue}
         if(put(src,blob))dispatchEvent(new CustomEvent('qualitychange',{detail:{src}}));
         else originals.add(src);
       }catch{
         if(epoch===generation)failed.set(src,Date.now());
       }
       state();await new Promise(r=>setTimeout(r,120));
     }
   }finally{working="";active=false;state()}
 }
 window.claritySource=async src=>{
   if(!enabled.checked||!/^\/eva\/[a-z0-9-]+\.(?:jpg|png|webp)$/i.test(src))return src;
   const found=copies.get(src);
   if(found){copies.delete(src);copies.set(src,found);return found.url}
   if(originals.has(src)||(failed.has(src)&&Date.now()-failed.get(src)<60000))return src;
   if((working!==src||workingEpoch!==generation)&&!pending.has(src)){
     if(pending.size>=4)pending.delete(pending.keys().next().value);
     pending.set(src,generation);
     schedulePump();
   }
   return src;
 };
 // Remove only obsolete generated artwork. Custom image uploads and covers
 // are stored under unrelated keys and are deliberately kept.
 clearGeneratedArt(['clarity:v1:']).catch(()=>{});
 enabled.onchange=()=>{save('clarityOn',enabled.checked);discard();state();dispatchEvent(new Event('qualitychange'))};
 clear.onclick=()=>{discard();state();dispatchEvent(new Event('qualitychange'))};
 document.addEventListener('visibilitychange',schedulePump);
 addEventListener('sunnyhostvisibility',schedulePump);
 state();
})();

