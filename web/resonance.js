'use strict';
(()=>{
 const slot=$('musicSlot'), tabs=$('musicTabs'), mini=document.querySelector('.thirdMiniPanel')
 let controllerEpoch=0;
 let library=false,preferred=read('musicView','library')!=='cinema',frame=0,last='',mounted=false
 function schedule(){if(!frame)frame=requestAnimationFrame(layout)}
 function layout(){
  frame=0
  let data={visible:false}
  if(library&&!$('Media').hidden&&!document.querySelector('dialog[open],.finalIntro')){
   const r=slot.getBoundingClientRect()
   const bottom=mini&&!mini.hidden?mini.getBoundingClientRect().top-12:innerHeight-16
   const height=Math.max(80,Math.round(bottom-r.top))+'px';if(slot.style.height!==height)slot.style.height=height
   // Native placement resolves to physical pixels; remove subpixel layout jitter.
   if(bottom>r.top+60&&r.top>=0)data={visible:true,left:Math.round(r.left)/innerWidth,right:Math.round(r.right)/innerWidth,top:Math.round(r.top)/innerHeight,bottom:Math.round(bottom)/innerHeight}
  }
  const token=JSON.stringify(data)
  if(token===last||(!mounted&&!data.visible))return
  last=token;mounted=data.visible;if(mounted&&!window.musicStarted){window.musicStarted=true;window.sunnyMusicWake?.()}
  api('musiclayout',data).catch(e=>{if(last===token){last='';mounted=false;$('musicStatus').textContent=e.message}})
 }
 function mode(on,remember=false){
  if(remember){preferred=!!on;save('musicView',on?'library':'cinema')}
  if(document.body.classList.contains('immersive'))$('immersive').click()
  const changed=library!==on||$('cinematic').hidden!==on||slot.hidden===on;
  library=on
  if($('cinematic').hidden!==on)$('cinematic').hidden=on;if(slot.hidden===on)slot.hidden=!on;if($('musicTools').hidden===on)$('musicTools').hidden=!on
  $('musicHome').setAttribute('aria-pressed',String(on))
  $('cinema').setAttribute('aria-pressed',String(!on))
  document.body.classList.toggle('inLibrary',on)
  if(changed)scrollTo(0,0);schedule()
 }
 window.resonance=on=>{if(on){if(document.body.classList.contains('immersive'))$('immersive').click();mode(preferred)}else{controllerEpoch++;library=false;document.body.classList.remove('inLibrary');layout()}}
 $('musicHome').onclick=$('yt').onclick=$('externalMusic').onclick=()=>mode(true,true)
 $('cinema').onclick=()=>mode(false,true)
 window.sunnyOpenNowPlaying=()=>{controllerEpoch++;show('Media');mode(false,true)}
 async function focusMusic(action){
  const epoch=++controllerEpoch;
  for(let i=0;i<12;i++){
   if(epoch!==controllerEpoch||!library||$('Media').hidden)return;
   await new Promise(resolve=>setTimeout(resolve,i===0?120:350));
   if(epoch!==controllerEpoch||!library||$('Media').hidden)return;
   try{await api('musiccontroller',{action});return}catch{}
  }
  if(epoch===controllerEpoch&&library&&!$('Media').hidden)toast('YouTube Music is not ready. Try again or click inside the player.');
 }
 window.sunnyMusicController=action=>{
  if($('Media').hidden)return false;
  if(action==='search'||action==='context'){mode(true,true);focusMusic(action);return true}
  if(library&&(action==='focus'||action==='down'&&$('musicTabs').contains(document.activeElement)||action==='confirm'&&document.activeElement===$('musicHome'))){focusMusic('focus');return true}
  return false
 }

 for(const b of tabs.querySelectorAll('[data-tool]'))b.onclick=()=>{
  if(b.dataset.tool==='reload'&&!mounted){last='';schedule();return}
  if(b.dataset.tool==='close'){window.musicStarted=false;window.sunnyMusicWake?.()}command('musicaction',{action:b.dataset.tool})
 }
 const ro=new ResizeObserver(schedule)
 for(const el of [tabs,document.querySelector('header'),$('notice'),mini,document.querySelector('aside')])if(el)ro.observe(el)
 const mo=new MutationObserver(schedule)
 mo.observe(document.body,{childList:true,attributes:true,attributeFilter:['class']})
 for(const d of document.querySelectorAll('dialog'))mo.observe(d,{attributes:true,attributeFilter:['open']})
 if(mini)mo.observe(mini,{attributes:true,attributeFilter:['hidden']})
 addEventListener('resize',schedule);addEventListener('scroll',schedule)
})()

