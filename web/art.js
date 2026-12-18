'use strict'
const artDB=new Promise((ok,bad)=>{
 const r=indexedDB.open('SunnyArt',1)
 r.onupgradeneeded=()=>r.result.createObjectStore('images')
 r.onsuccess=()=>ok(r.result);r.onerror=()=>bad(r.error)
})
async function imageStore(key,file){
 const db=await artDB
 return new Promise((ok,bad)=>{
  const tx=db.transaction('images',file===undefined?'readonly':'readwrite')
  const s=tx.objectStore('images'),r=file===undefined?s.get(key):file?s.put(file,key):s.delete(key)
  tx.oncomplete=()=>ok(r.result);tx.onabort=()=>bad(tx.error)
 })
}
function choosePhoto(key,done){
 const input=document.createElement('input');input.type='file';input.accept='image/jpeg,image/png,image/webp'
 input.onchange=async()=>{
  const file=input.files[0];if(!file)return
  if(file.size>20000000||!['image/png','image/jpeg','image/webp'].includes(file.type))return toast('Choose a PNG, JPG or WebP up to 20 MB.')
  try{const bmp=await createImageBitmap(file);bmp.close();await imageStore(key,file);done()}catch{toast('Could not read or save this image.')}
 };input.click()
}
function resetPhoto(key,done){imageStore(key,null).then(done).catch(()=>toast('Could not remove the custom picture.'))}

// Old automatically generated copies can be reproduced. Delete only matching
// cache prefixes, never the user-selected artwork stored in the same database.
async function clearGeneratedArt(prefixes){
 const db=await artDB;
 return new Promise((ok,bad)=>{
  const tx=db.transaction('images','readwrite'),r=tx.objectStore('images').openCursor();
  r.onsuccess=()=>{const c=r.result;if(!c)return;if(typeof c.key==='string'&&prefixes.some(p=>c.key.startsWith(p)))c.delete();c.continue()};
  tx.oncomplete=()=>ok();tx.onabort=()=>bad(tx.error);
 });
}
