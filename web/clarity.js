'use strict';
(()=>{
 const enabled=$('clarityOn'),status=$('clarityState'),clear=$('clarityClear');
 const sources=Array.from($('evaGallery').options,o=>o.value)
   .filter(id=>/^(wide|scene|newtype|pilot)-/.test(id)).map(id=>'/eva/'+id+(id.startsWith('wide-')?'.png':'.jpg'));
 for(const name of ['moon','unit13','unit02','crosses','pilots','rei-impact'])sources.push('/eva/'+name+'.jpg');
 const key=src=>'clarity:v1:'+src;
 let current=0,worker=null,job=Promise.resolve();
 const known=new Set(),urls=new Map();
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 enabled.checked=read('clarityOn',true);
 function report(text){status.textContent=text}
 function dimensions(w,h){
   const wide=Math.abs(w/h-16/9)<.005;
   return wide?[3840,2160]:[Math.round(w*2160/h),2160];
 }
 async function build(src){
   const img=new Image();img.decoding='async';img.src=src;await img.decode();
   const [w,h]=dimensions(img.naturalWidth,img.naturalHeight);
   const bitmap=await createImageBitmap(img);
   if(!worker)worker=new Worker('/clarity-worker.js');
   return new Promise((resolve,reject)=>{
     const timeout=setTimeout(()=>fail('Rendering timed out'),30000);
     function fail(reason){clearTimeout(timeout);worker.terminate();worker=null;reject(Error(reason))}
     worker.onerror=()=>fail('Worker failed');
     worker.onmessage=({data})=>{
       if(!data.blob)return fail('Image encoding unavailable');
       clearTimeout(timeout);resolve(data.blob);
     };
     worker.postMessage({bitmap,w,h},[bitmap]);
   });
 }
 async function run(id){
   if(!enabled.checked){report('Original artwork selected');return}
   let misses=0;
   report('Checking local artwork…');
   for(const src of sources){
     if(id!==current)return;
     if(await imageStore(key(src)))known.add(src);
   }
   for(const src of sources){
     if(id!==current)return;
     if(known.has(src))continue;
     report('Upscaling locally · '+known.size+' / '+sources.length);
     try{
       const blob=await build(src);
       if(id!==current)return;
       await imageStore(key(src),blob);known.add(src);
     }catch(e){if(++misses>=3)break}
     await wait(250);
   }
   if(worker){worker.terminate();worker=null}
   if(id===current)report(known.size+' / '+sources.length+' enhanced'+(misses?' · originals used for the rest. Toggle off and on to retry.':' · ready'));
 }
 function queue(purge=false){
   const id=++current;
   job=job.then(async()=>{
     if(worker){worker.terminate();worker=null}
     if(purge){
       report('Clearing enhanced copies…');
       for(const src of sources)await imageStore(key(src),null);
       known.clear();
       for(const url of urls.values())URL.revokeObjectURL(url);
       urls.clear();
     }
     if(id===current)await run(id);
   }).catch(()=>report('Local storage unavailable · using original artwork'));
 }
 window.claritySource=async src=>{
   if(!enabled.checked||!known.has(src))return src;
   if(urls.has(src))return urls.get(src);
   const file=await imageStore(key(src)).catch(()=>null);
   if(!file||!enabled.checked)return src;
   if(urls.has(src))return urls.get(src);
   const url=URL.createObjectURL(file);urls.set(src,url);
   if(urls.size>8){
     const old=urls.keys().next().value,oldUrl=urls.get(old);
     urls.delete(old);setTimeout(()=>URL.revokeObjectURL(oldUrl),60000);
   }
   return url;
 };
 enabled.onchange=()=>{save('clarityOn',enabled.checked);queue();dispatchEvent(new Event('qualitychange'))};
 clear.onclick=()=>{enabled.checked=false;save('clarityOn',false);queue(true);dispatchEvent(new Event('qualitychange'))};
 setTimeout(()=>queue(),2500);
})();
