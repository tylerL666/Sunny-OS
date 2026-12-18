'use strict';
(()=>{
 const $mic=$('micDevice'),gain=$('micGain'),note=$('micFeedback'),sample=$('micSample');
 const params=()=>({micName:$mic.value||'',micDb:Number(gain.value)});
 window.micPrefs=params;
 gain.value=read('micBoost',0);
 function label(){$('boostLabel').textContent='+'+gain.value+' dB'}
 label();gain.oninput=label;
 function changed(){
   save('micDevice',params().micName);save('micBoost',params().micDb);
   note.textContent='Saved. Switch voice off and back on to apply.';
 }
 gain.onchange=changed;$mic.onchange=changed;
 async function scan(){
  try{
   const {names}=await api('micdevices'),saved=read('micDevice','');
   $mic.replaceChildren(new Option('Windows default',''));
   for(const name of names)$mic.add(new Option(name,name));
   if(saved&&!names.includes(saved))$mic.add(new Option('Disconnected · '+saved,saved));
   $mic.value=saved;
   note.textContent=saved&&!names.includes(saved)?'Reconnect your microphone or choose another input.':names.some(n=>/yeti/i.test(n))&&!saved?'Yeti detected. Select it above to use it directly.':'Select a mic. Start at +0 dB and increase only if quiet.';
  }catch(e){note.textContent=e.message}
 }
 $('micScan').onclick=scan;
 sample.onclick=async()=>{
  if($('voiceMode').value!=='off')return note.textContent='Turn voice off to try playback.';
  if(!confirm('Record three seconds and play it through your speakers? The sample stays in memory.'))return;
  sample.disabled=true;note.textContent='Speak now for 3 seconds. Playback follows…';
  try{note.textContent=(await api('micsample',params())).feedback}
  catch(e){note.textContent=e.message}finally{sample.disabled=false}
 };
 if(bridge)scan();
})();
