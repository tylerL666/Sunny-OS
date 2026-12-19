'use strict';
(()=>{
 const body=document.body,media=$('Media'),player=$('cinematic'),host=$('sceneHost');
 const fade=$('fadePlayer'),react=$('reactPlayer'),light=$('pulseLight');
 let open=false,running=false,idleTimer,peakTimer,sampling=false,level=0,held=false;
 const quiet=()=>body.classList.contains('quiet');
 // A small local sample favors saturated midtones over white scan margins.
 function palette(img){
   let hue=204;
   try{
     const canvas=document.createElement('canvas');canvas.width=24;canvas.height=16;
     const ctx=canvas.getContext('2d',{willReadFrequently:true});
     ctx.drawImage(img,0,0,24,16);
     const pixels=ctx.getImageData(0,0,24,16).data,bins=new Float32Array(36);
     for(let i=0;i<pixels.length;i+=4){
       const r=pixels[i],g=pixels[i+1],b=pixels[i+2],hi=Math.max(r,g,b),lo=Math.min(r,g,b),span=hi-lo;
       if(span<18||hi<40||pixels[i+3]<128)continue;
       const h=hi===r?(g-b)/span:hi===g?2+(b-r)/span:4+(r-g)/span;
       bins[Math.round((h+6)*6)%36]+=span*span;
     }
     const best=Math.max(...bins);if(best>0)hue=bins.indexOf(best)*10;
   }catch{}
   player.style.setProperty('--tint','hsl('+hue+' 86% 74%)');
 }
 let lastPaletteImage=null;
 new MutationObserver(()=>{
   const image=host.lastElementChild?.querySelector('.musicSky');
   if(image===lastPaletteImage)return;lastPaletteImage=image;
   if(image)palette(image);else player.style.removeProperty('--tint');
 }).observe(host,{childList:true});
 function wake(){
   clearTimeout(idleTimer);media.classList.remove('resting');
   if(!open||!running||held||!fade.checked||quiet())return;
   idleTimer=setTimeout(()=>{
     if(!media.querySelector(':focus-visible')&&!dragging&&!held)media.classList.add('resting');
   },4000);
 }
 window.sunnyWakeControls=wake;
 const settings=$('Settings'),meter=$('signalMeter'),status=$('signalStatus'),gain=$('pulseGain');
 let baseline=0,previous=0,unchanged=0,serial=0,silentCount=0,watchdog;
 gain.value=String(Math.min(150,Math.max(25,Number(read('pulseGain',100))||100)));
 function gainLabel(){$('pulsePercent').textContent=gain.value+'%'}
 gainLabel();gain.oninput=gainLabel;gain.onchange=()=>save('pulseGain',Number(gain.value));
 function canSample(){return !document.hidden&&!window.sunnyIsHostCovered?.()&&((open&&running)||(!settings.hidden&&!$('musicPrefs').hidden))&&react.checked&&!quiet()&&!!bridge}
 function resetSignal(){
   baseline=previous=unchanged=level=silentCount=0;
   light.style.opacity='0';meter.value=0;
 }
 function report(msg){if(status.textContent!==msg)status.textContent=msg}
 function signal(peak){
   const p=Math.min(1,peak);
   const changed=Math.abs(p-previous)>.0001;
   unchanged=changed?0:unchanged+1;
   if(!settings.hidden&&!$('musicPrefs').hidden){
     meter.value=p;
     report(p<.001?'No signal on the default output':unchanged>50?'Level unchanged · check the output device':'Live Windows output');
   }
   // Measure short rises against a moving reference, even on compressed music.
   const reference=Math.max(.025,baseline);
   const attack=Math.max(0,(p-previous)/reference);
   const lift=Math.max(0,(p-baseline)/reference);
   const hit=Math.min(1,.95*attack+.65*lift);
   baseline+=.085*(p-baseline);
   previous=p;
   const audible=Math.min(1,p*18);
   level=Math.max(hit*audible,level*.73);
   const target=p<.001?0:Math.min(.74,(.10*p+.47*level)*Number(gain.value)/100);
   light.style.opacity=String(open&&running?target:0);
 }
 async function sample(){
   if(!canSample()||sampling)return;
   sampling=true;
   const token=serial;
   // Watch only the active outstanding request rather than waking every half second.
   clearTimeout(watchdog);watchdog=setTimeout(()=>{if(canSample()&&sampling&&token===serial){resetSignal();report('Waiting for Windows audio')}},1000);
   let peak=-1;
   try{const result=await api('outputpeak');if(Number.isFinite(result.peak))peak=result.peak}catch{}
   sampling=false;clearTimeout(watchdog);
   if(!canSample())return;
   if(token!==serial){peakTimer=setTimeout(sample,0);return}
   if(peak<0){resetSignal();report('Meter unavailable · retrying')}
   else{silentCount=peak<.001?silentCount+1:0;signal(peak)}
   peakTimer=setTimeout(sample,SunnyActivityPolicy.audioDelay(peak,open&&running,silentCount));
 }
 function sync(){
   const active=!media.hidden&&!player.hidden;
   body.classList.toggle('nowStage',active);
   open=active&&!document.hidden&&!window.sunnyIsHostCovered?.();
   running=body.classList.contains('playing');
   clearTimeout(peakTimer);
   if(canSample())sample();
   else{
     serial++;resetSignal();
     report(!react.checked?'Lighting off':quiet()?'Reduced motion is on':!bridge?'Windows bridge unavailable':'Waiting for playback');
   }
   wake();
 }
 for(const pref of [fade,react]){
   pref.checked=read(pref.id,true);
   pref.onchange=()=>{save(pref.id,pref.checked);sync()};
 }
 const change=new MutationObserver(sync);
 for(const el of [media,player,settings,$('musicPrefs')])change.observe(el,{attributes:true,attributeFilter:['hidden']});
 change.observe(body,{attributes:true,attributeFilter:['class']});
 document.addEventListener('visibilitychange',sync);
 window.addEventListener('sunnyhostvisibility',sync);
 for(const event of ['pointermove','keydown','focusin','wheel'])document.addEventListener(event,()=>{if(open)wake()},{passive:true,capture:true});
 document.addEventListener('pointerdown',()=>{if(open){held=true;wake()}},true);
 for(const event of ['pointerup','pointercancel','blur'])window.addEventListener(event,()=>{held=false;if(open)wake()});
 sync();
})();


