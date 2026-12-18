'use strict';
(()=>{
 const el=k=>$('libArt'+k),msg=s=>el('Msg').textContent=s;
 const call=(op,data={})=>api('music',{cmd:'albumart',op,...data});
 let generation=0,selection=null,target='',previewNo=0;
 function clear(){
  generation++;previewNo++;selection=null;el('Preview').hidden=true;
  el('Results').replaceChildren();el('Match').textContent='';
 }
 function current(){
  clear();el('Artist').value=track?.artist||'';el('Album').value=track?.album||'';
  el('From').value=track?.artist||'';el('To').value='';
  msg(track?'Search this album or clear the album field to see other releases.':'Enter an artist to browse covers.');
 }
 function draw(info){
  el('Count').textContent=info.count+' temporary covers · '+info.mbUsed+' MB in memory · '+info.names.length+' saved aliases';
  el('Mb').checked=info.mb;el('Aliases').replaceChildren();
  for(const [artist,to] of info.names){
   const b=document.createElement('button');b.textContent=artist+' → '+to+' ×';b.title='Remove alias';
   b.onclick=()=>change('remove',{artist});
   el('Aliases').append(b);
  }
 }
 async function change(op,data){
  try{
   draw(await call(op,data));
   if(op==='info')return;
   if(op==='pref'){msg('MusicBrainz preference saved.');return}
   clear();
   if(op==='save'){el('Artist').value=data.target;el('To').value=''}
   msg(op==='save'?'Alias saved. Search to see matching releases.':'Alias removed.');
   coverMemory.clear();
   if(track&&!customURL){bestCover='';bestQuality=0;bestSource='';refreshCover(true)}
  }catch(e){msg(e.message)}
 }
 async function preview(row,id){
  const n=++previewNo;selection=null;el('Preview').hidden=true;
  msg('Loading full cover…');
  try{
   const data=await call('pick',{token:row.token});
   const img=new Image();img.src=data.url;await img.decode();
   if(n!==previewNo||id!==generation)return;
   const bytes=Uint8Array.from(atob(data.url.split(',')[1]),c=>c.charCodeAt(0));
   selection=new Blob([bytes],{type:'image/jpeg'});
   el('Image').src=img.src;el('Preview').hidden=false;
   el('Label').textContent=row.artist+' · '+row.album+' · '+img.naturalWidth+' × '+img.naturalHeight;
   el('Apply').disabled=!target||!track||albumKey(track)!==target;
   el('Apply').textContent=el('Apply').disabled?'Search again during playback':'Use for '+(track.album||track.title);
   msg('Preview ready. Applying replaces the custom cover for the named album or track.');
  }catch(e){if(n===previewNo)msg(e.message)}
 }
 async function browse(){
  clear();const id=generation;
  const artist=el('Artist').value.trim(),album=el('Album').value.trim();
  if(!artist)return msg('Enter an artist name.');
  target=track?albumKey(track):'';
  msg('Checking names and releases…');
  try{
   const data=await call('browse',{artist,album});
   if(id!==generation)return;
   el('Match').textContent='Artist names · '+data.names.slice(0,8).join(' / ');
   msg(data.items.length?'Select a cover to check its resolution.':'No releases found. Try a different spelling or leave album blank.');
   for(const row of data.items){
    const b=document.createElement('button'),img=new Image(),caption=document.createElement('span');
    img.loading='lazy';img.referrerPolicy='no-referrer';img.alt='';img.src=row.url;
    caption.textContent=row.album+' · '+row.artist;b.title=caption.textContent;
    b.append(img,caption);b.onclick=()=>preview(row,id);el('Results').append(b);
   }
  }catch(e){if(id===generation)msg(e.message)}
 }
 el('Apply').onclick=async()=>{
  if(!selection||!track||albumKey(track)!==target)return msg('Playback changed. Use Current track and search again.');
  const key=target;el('Apply').disabled=true;
  try{
   await imageStore(key,selection);
   if(track&&albumKey(track)===key)await refreshCover(true);
   msg('Saved on this PC. Use Reset artwork to return to automatic matching.');
  }catch(e){msg('Could not save this cover. Check free storage.');el('Apply').disabled=false}
 };
 el('Panel').ontoggle=()=>{
  if(el('Panel').open){if(!el('Artist').value)current();change('info',{})}
  else {clear();el('Image').removeAttribute('src');msg('')}
 };
 el('Now').onclick=current;el('Search').onclick=browse;
 for(const input of [el('Artist'),el('Album')])input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();browse()}};
 el('Save').onclick=()=>change('save',{artist:el('From').value.trim(),target:el('To').value.trim()});
 el('Mb').onchange=()=>change('pref',{enabled:el('Mb').checked});
})();
