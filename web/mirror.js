'use strict';
(()=>{
 const page=$('Mirror'),box=$('mirrorBox'),select=$('mirrorPick'),btn=$('mirrorAttach'),state=$('mirrorState');
 let key='',timer,revision=0;
 function bounds(r,w,h){
   return {left:Math.max(0,r.left/w),top:Math.max(0,r.top/h),right:Math.min(1,r.right/w),bottom:Math.min(1,r.bottom/h)}
 }
 function detach(note){
   revision++;key='';clearTimeout(timer);btn.textContent='Show in SUNNY';state.textContent=note;
   box.classList.remove('attached');if(bridge)api('mirrorplace',{visible:false}).catch(()=>{});
 }
 async function layout(){
   clearTimeout(timer);if(!key)return;
   if(page.hidden)return detach('Viewer detached. AirPlay may still be running.');
   const n=++revision;
   const visible=!document.hidden&&!document.querySelector('dialog[open],.finalIntro,.thirdMiniPanel:not([hidden])')
   try{
     const r=await api('mirrorplace',{key,visible,...bounds(box.getBoundingClientRect(),innerWidth,innerHeight)});
     if(n!==revision)return;
     state.textContent=visible?r.status:'Viewer paused · close other panels to resume';
     timer=setTimeout(layout,750);
   }catch(e){if(n===revision)detach(e.message)}
 }
 async function scan(){
   detach('Looking for UxPlay…');const n=revision;
   btn.disabled=true;select.replaceChildren();
   try{
     const {items}=await api('mirrorscan');if(n!==revision)return;
     for(const item of items)select.add(new Option(item.label,item.key));
     btn.disabled=!items.length;select.hidden=!items.length;
     state.textContent=items.length?'Select the active video window.':'No UxPlay video window found. Start mirroring on your iPhone first.';
   }catch(e){state.textContent=e.message}
 }
 $('mirrorScan').onclick=scan;
 $('mirrorSetup').onclick=()=>command('mirrorsetup');
 $('mirrorRemote').onclick=()=>{show('Settings');window.selectPreferences?.('phone');requestAnimationFrame(()=>$('linkStart').scrollIntoView({block:'center'}))};
 select.onchange=()=>detach('Choose Show in SUNNY to connect.');
 btn.onclick=()=>{
   if(key)return detach('Detached. Use Stop Mirroring on your iPhone to end AirPlay.');
   if(!select.value)return;
   key=select.value;btn.textContent='Detach viewer';box.classList.add('attached');layout();
 };
 new MutationObserver(()=>{if(page.hidden)detach('Viewer off');else scan()}).observe(page,{attributes:true,attributeFilter:['hidden']});
 const watch=new MutationObserver(()=>{if(key)layout()});
 for(const el of document.querySelectorAll('dialog,.thirdMiniPanel'))watch.observe(el,{attributes:true,attributeFilter:['hidden','open']});
 for(const event of ['resize','scroll','focus','visibilitychange'])addEventListener(event,()=>{if(key)layout()});
 new ResizeObserver(()=>{if(key)layout()}).observe(box);
})();
