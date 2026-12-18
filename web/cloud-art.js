'use strict';
(()=>{
 const files=Object.freeze({"/eva/command.png":{"size":4915715,"sha":"9c2c6d53e9787e79ff920d93b33a9907a97a6578"},"/eva/crimson.png":{"size":3855344,"sha":"5a0cdf444a240f127ab289bd7cf5babb849b050a"},"/eva/glacial.png":{"size":4954604,"sha":"cd218f726ca1f85972adf1175c7b121e91ecba51"},"/eva/matrix.png":{"size":5674209,"sha":"05103bc0c8610dc71de190c1475ad096906e414d"},"/eva/third.png":{"size":3986705,"sha":"08651970d341de801eaf7fd3b34c2820ee0e5f50"},"/eva/violet.png":{"size":4514963,"sha":"9bfbb4289061a3ba12bc1b74e8bb8213e941e5d4"}});
 const base='https://raw.githubusercontent.com/tylerL666/Sunny-OS/e68bbeb040481634b71bf146e843a3e71a418b9e/web';
 const toggle=$('cloudArtwork'),status=$('cloudArtStatus');
 const cache=new Map(),pending=new Map(),failed=new Map();
 const maxBytes=12*1024*1024;
 let generation=0;
 toggle.checked=read('cloudArtwork',true);
 const preview=src=>Object.hasOwn(files,src)?src.replace(/\.png$/,'-thumb.jpg'):null;
 const report=text=>{status.textContent=text};
 function release(entry){setTimeout(()=>URL.revokeObjectURL(entry.url),15000)}
 function put(src,entry){
   while(cache.size>=2||[...cache.values()].reduce((n,v)=>n+v.size,0)+entry.size>maxBytes){
     const key=cache.keys().next().value;if(!key)break;
     release(cache.get(key));cache.delete(key);
   }
   cache.set(src,entry)
 }
 async function digest(bytes){
   const prefix=new TextEncoder().encode('blob '+bytes.byteLength+'\0');
   const all=new Uint8Array(prefix.length+bytes.byteLength);all.set(prefix);all.set(bytes,prefix.length);
   const hash=await crypto.subtle.digest('SHA-1',all);
   return Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')
 }
 async function retrieve(src){
   if(pending.has(src)||pending.size>=2||!toggle.checked||document.hidden||(failed.has(src)&&Date.now()-failed.get(src)<60000))return;
   const spec=files[src],controller=new AbortController(),revision=generation;pending.set(src,controller);
   const timeout=setTimeout(()=>controller.abort(),10000);
   report('Streaming HD background · local preview while loading');
   try{
     const res=await fetch(base+src,{signal:controller.signal,credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',redirect:'error'});
     if(!res.ok)throw Error('Unavailable');
     const reader=res.body.getReader(),parts=[];let total=0;
     try{
       while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>spec.size)throw Error('Too large');parts.push(value)}
     }finally{await reader.cancel().catch(()=>{})}
     if(total!==spec.size)throw Error('Size mismatch');
     const bytes=new Uint8Array(total);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.length}
     if(await digest(bytes)!==spec.sha)throw Error('Artwork integrity mismatch');
     if(revision!==generation||!toggle.checked)return;
     const url=URL.createObjectURL(new Blob([bytes],{type:'image/png'}));put(src,{url,size:total});
     report('HD originals streamed · '+cache.size+' temporary image'+(cache.size===1?'':'s')+' in memory');
     dispatchEvent(new CustomEvent('qualitychange',{detail:{src}}));
   }catch{if(revision===generation){failed.set(src,Date.now());report('Cloud artwork unavailable · using offline preview')}}
   finally{clearTimeout(timeout);if(pending.get(src)===controller)pending.delete(src)}
 }
 window.cloudArtworkPreview=preview;
 window.cloudArtworkSource=src=>{
   const fallback=preview(src);if(!fallback)return null;
   if(toggle.checked){const hit=cache.get(src);if(hit){cache.delete(src);cache.set(src,hit);return hit.url}
     void retrieve(src);
   }
   return fallback;
 };
 toggle.onchange=()=>{
   save('cloudArtwork',toggle.checked);generation++;for(const c of pending.values())c.abort();pending.clear();failed.clear();
   for(const v of cache.values())release(v);cache.clear();
   report(toggle.checked?'Cloud HD enabled · no saved image files':'Cloud HD off · local previews');
   dispatchEvent(new Event('qualitychange'));
 };
 report(toggle.checked?'Six Sunny originals stream on demand · no saved image files':'Cloud HD off · local previews');
})();
