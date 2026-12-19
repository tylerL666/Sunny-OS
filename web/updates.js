'use strict';
(()=>{
 const u=s=>$('up'+s),status=s=>u('Status').textContent=s;
 let feed='',busy=false,release=null;
 u('Channel').value=read('updateChannel','stable');
 u('Auto').checked=read('updateStartup',true);
 function reset(){
   release=null;
   for(const k of ['Notes','Install','Later'])u(k).hidden=true;
 }
 function enabled(){
   u('Center').querySelectorAll('input,select,button').forEach(el=>el.disabled=busy);
   u('Check').disabled=u('Auto').disabled=busy||!feed;
 }
 async function act(op,startup=false){
   if(busy)return;
   const channel=u('Channel').value;
   if(op==='online'&&(!release||!release.hash))return status('Check for a signed update first.');
   const hash=op==='local'?u('Hash').value.trim():release?.hash;
   if(op==='local'&&!/^[a-f0-9]{64}$/i.test(hash))return status('Enter the full SHA-256 before selecting a ZIP.');
   busy=true;u('Center').setAttribute('aria-busy','true');enabled();
   status(({info:'Reading version…',check:'Checking signed releases…',online:'Downloading, checking and building…',rollback:'Preparing the backup…',local:'Waiting for ZIP selection, verification and build…'})[op]||'Updating publisher…');
   try{
     const r=await api('updates',{op,channel,hash:hash||''});
     if(r.cancelled)return status('Cancelled. No changes made.');
     if(r.restart){status('Restarting SUNNY…');await api('updatequit');return}
     reset();
     if(op==='check'){
       if(!r.newer)return status('You’re up to date on '+channel+'.');
       release=r;
       status('SUNNY OS '+r.version+' is available.');
       u('Notes').textContent=r.notes||'No release notes provided.';
       for(const k of ['Notes','Install','Later'])u(k).hidden=false;
       if(startup)toast('SUNNY '+r.version+' ready · Settings → Update Center');
     }else{
       feed=r.repo;
       u('Version').textContent='SunnyOS '+r.version;
       $('sidebarVersion').textContent='Version '+r.version;
       $('aboutVersion').textContent='SunnyOS '+r.version;
       const badge=$('test689');
       if(badge){
         badge.textContent='✓ Sunny OS · '+r.version+(r.backup?' · Rollback available':'');
         badge.hidden=false;
       }
       u('Source').textContent=feed?'GitHub / '+feed:'Local updates · No publisher connected';
       u('Off').hidden=!feed;u('Roll').hidden=!r.backup;
       status(feed?'Ready to check for releases.':'Open Publisher & local updates to install a ZIP or connect a feed.');
       if(startup&&feed&&u('Auto').checked&&Date.now()>read('updateLater',0))setTimeout(()=>act('check',true),3500);
     }
   }catch(e){status(e.message||'Update failed.');if(op==='info')u('Off').hidden=false}
   finally{busy=false;u('Center').setAttribute('aria-busy','false');enabled()}
 }
 for(const [id,op] of Object.entries({Check:'check',Zip:'local',Install:'online',Roll:'rollback',Connect:'connect',Off:'disconnect'}))u(id).onclick=()=>act(op);
 u('Later').onclick=()=>{save('updateLater',Date.now()+86400000);reset();status('Startup reminders paused for 24 hours.')};
 u('Auto').onchange=()=>save('updateStartup',u('Auto').checked);
 u('Channel').onchange=()=>{save('updateChannel',u('Channel').value);reset();status('Channel changed. Check for updates when ready.')};
 if(bridge)act('info',true);
})();

