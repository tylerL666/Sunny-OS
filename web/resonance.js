'use strict';
(()=>{
 const slot=$('musicSlot'), tabs=$('musicTabs'), mini=document.querySelector('.thirdMiniPanel')
 let library=false,preferred=read('musicView','library')!=='cinema',frame=0,last='',mounted=false
 function schedule(){if(!frame)frame=requestAnimationFrame(layout)}
 function layout(){
  frame=0
  let data={visible:false}
  if(library&&!$('Media').hidden&&!document.querySelector('dialog[open],.finalIntro')){
   const r=slot.getBoundingClientRect()
   const bottom=mini&&!mini.hidden?mini.getBoundingClientRect().top-12:innerHeight-16
   slot.style.height=Math.max(80,bottom-r.top)+'px'
   if(bottom>r.top+60&&r.top>=0)data={visible:true,left:r.left/innerWidth,right:r.right/innerWidth,top:r.top/innerHeight,bottom:bottom/innerHeight}
  }
  const token=JSON.stringify(data)
  if(token===last||(!mounted&&!data.visible))return
  last=token;mounted=data.visible;if(mounted)window.musicStarted=true
  api('musiclayout',data).catch(e=>{last='';mounted=false;$('musicStatus').textContent=e.message})
 }
 function mode(on,remember=false){
  if(remember){preferred=!!on;save('musicView',on?'library':'cinema')}
  if(document.body.classList.contains('immersive'))$('immersive').click()
  library=on
  $('cinematic').hidden=on;slot.hidden=!on;$('musicTools').hidden=!on
  $('musicHome').setAttribute('aria-pressed',String(on))
  $('cinema').setAttribute('aria-pressed',String(!on))
  document.body.classList.toggle('inLibrary',on)
  scrollTo(0,0);schedule()
 }
 window.resonance=on=>{if(on){if(document.body.classList.contains('immersive'))$('immersive').click();mode(preferred)}else{library=false;document.body.classList.remove('inLibrary');layout()}}
 $('musicHome').onclick=$('yt').onclick=$('externalMusic').onclick=()=>mode(true,true)
 $('cinema').onclick=()=>mode(false,true)
 window.sunnyOpenNowPlaying=()=>{show('Media');mode(false,true)}
 for(const b of tabs.querySelectorAll('[data-tool]'))b.onclick=()=>{
  if(b.dataset.tool==='reload'&&!mounted){last='';schedule();return}
  if(b.dataset.tool==='close')window.musicStarted=false;command('musicaction',{action:b.dataset.tool})
 }
 const ro=new ResizeObserver(schedule)
 for(const el of [tabs,document.querySelector('header'),$('notice'),mini,document.querySelector('aside')])if(el)ro.observe(el)
 const mo=new MutationObserver(schedule)
 mo.observe(document.body,{childList:true,attributes:true,attributeFilter:['class']})
 for(const d of document.querySelectorAll('dialog'))mo.observe(d,{attributes:true,attributeFilter:['open']})
 if(mini)mo.observe(mini,{attributes:true,attributeFilter:['hidden']})
 addEventListener('resize',schedule);addEventListener('scroll',schedule)
})()

