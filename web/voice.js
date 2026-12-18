'use strict';
(()=>{
 const mode=$('voiceMode'),letter=$('voiceLetter'),status=$('voiceState'),test=$('voiceTest');
 const sense=$('voiceSense'),check=$('micCheck'),meter=$('micMeter'),pct=$('micPercent');
 const g=k=>$('practice'+k);
 const labels={wake:'Wake phrase',pause:'Pause',resume:'Resume',next:'Next track',prev:'Previous track',restart:'Restart track',up:'Volume up',down:'Volume down',silence:'Mute music',sound:'Unmute music',cancel:'Cancel request',song:'Music search',forward:'Forward 30 seconds',backward:'Back 30 seconds',shuffle:'Shuffle on',ordered:'Shuffle off',now:'Identify music',mix:'My music'};
 const normalize=s=>s.toLowerCase().replace(/[^a-z0-9 ']+/g,' ').trim().replace(/\s+/g,' ');
 let personal=read('spokenAliases',[]);
 if(!Array.isArray(personal))personal=[];
 const commands=()=>Object.fromEntries([...Object.entries(sunnyPhrases).flatMap(([key,list])=>list.map(word=>[word,key])),...personal.filter(([word])=>word!=='play music')]);
 const steps=Object.entries(sunnyPhrases).flatMap(([key,list])=>list.map(word=>[key,word]));
 let pos=0,practicing=false,checking=false,received=false;
 function storePhrases(list){
   if(!save('spokenAliases',list)){g('Note').textContent='Storage unavailable.';return}
   personal=list;render();
   g('Note').textContent='Saved locally. Enable voice to use your changes.';
 }
 function render(){
   const [key,word]=steps[pos];
   g('Group').value=key;
   g('Prompt').textContent='“'+word+'”';
   g('Index').textContent='Phrase '+(pos+1)+' of '+steps.length;
   g('Result').textContent='';g('Note').textContent='';g('Text').value='';
   g('Alias').hidden=key==='song';
   if(key==='song')g('Note').textContent='Use any song and artist in live mode.';
   g('List').replaceChildren();
   for(const [phrase,kind] of personal){
     if(kind!==key)continue;
     const b=document.createElement('button');b.textContent=phrase+' ×';b.title='Remove this phrase';
     b.onclick=()=>storePhrases(personal.filter(([p])=>p!==phrase));b.disabled=mode.value!=='off'||checking;g('List').append(b);
   }
 }
 function locks(){
   const active=mode.value!=='off';
   for(const id of ['Save','Text'])g(id).disabled=active||checking;
   for(const b of g('List').children)b.disabled=active||checking;
   for(const id of ['Next','Back','Group'])g(id).disabled=checking;
   g('Listen').disabled=active||(checking&&!practicing);
   g('Listen').textContent=practicing?'Stop test':'Listen';
   mode.disabled=checking;check.disabled=practicing;
 }
 for(const [key,label] of Object.entries(labels))g('Group').add(new Option(label,key));
 g('Group').onchange=()=>{pos=steps.findIndex(([key])=>key===g('Group').value);render()};
 g('Next').onclick=()=>{pos=(pos+1)%steps.length;render()};
 g('Back').onclick=()=>{pos=(pos+steps.length-1)%steps.length;render()};
 g('Save').onclick=()=>{
   const key=steps[pos][0],str=normalize(g('Text').value);
   if(!/^[a-z0-9][a-z0-9 ']{1,79}$/.test(str)||!str.includes(' ')){g('Note').textContent='Use at least two words.';return}
   if(key==='wake'&&!/^(hey|okay|hello) /.test(str)){g('Note').textContent='Start a wake phrase with Hey, Okay or Hello.';return}
   if(Object.hasOwn(commands(),str)){g('Note').textContent='Already used for '+labels[commands()[str]]+'.';return}
   if(personal.length>=60){g('Note').textContent='Remove a saved phrase first.';return}
   storePhrases([...personal,[str,key]]);
 };
 g('Listen').onclick=()=>{
   if(!practicing){practicing=true;received=false;g('Result').textContent='Listening…';g('Text').value='';}
   request('check');
 };
 function practiceMessage(data){
   if(data?.voiceCommand){
     const key=data.voiceCommand;
     if(!['pause','resume','next','prev','restart','up','down','silence','sound','forward','backward','shuffle','ordered'].includes(key))return;
     (['up','down'].includes(key)?api('media',{key}):api('transport',{action:key,ratio:0})).catch(e=>toast(e.message));
   }
   if(practicing&&data?.practiceHeard){
     received=true;
     const word=normalize(data.practiceHeard),expected=steps[pos][1];
     const result=data.rejected?'Uncertain':word===expected?'Matched':commands()[word]===steps[pos][0]?'Same command':'Different wording';
     g('Result').textContent=result+' · Heard “'+data.practiceHeard+'”'+(data.rejected?'':' · '+data.scorePercent+'% confidence');
     g('Text').value=word===expected?'':word.slice(0,80);
   }
 }
 render();

 let reset;
 letter.value=read('voiceLetter','M');
 sense.value=read('voiceSensitivity','normal');
 function level(n){meter.value=n;pct.textContent=n+'%'}
 function display(data){
   practiceMessage(data);
   if(Number.isFinite(data?.micLevel)){
     level(data.micLevel);clearTimeout(reset);reset=setTimeout(()=>level(0),550);
   }
   if(!data?.voice)return;
   mode.value=data.mode==='check'?'off':data.mode;
   status.textContent=data.status;
   test.disabled=mode.value==='off'||data.checking;
   check.textContent=data.checking?'Stop test':'Test mic';
   letter.disabled=data.mode==='wake'||data.checking;
   sense.disabled=data.checking;
   checking=!!data.checking;
   if(practicing&&!checking){
     if(!received)g('Result').textContent=data.status;
     practicing=false;
   }
   locks();
 }
 bridge?.addEventListener('message',e=>display(e.data));
 async function request(action){
   try{display(await api('voice',{...(globalThis.micPrefs?.()||{}),action,phrases:JSON.stringify(commands()),mode:mode.value,letter:letter.value,sensitive:sense.value==='high'}))}
   catch(e){status.textContent=e.message;practicing=false;g('Result').textContent=e.message;locks()}
 }
 mode.onchange=()=>request('set');
 letter.onchange=()=>{save('voiceLetter',letter.value);if(mode.value==='keys')request('set')};
 sense.onchange=()=>{save('voiceSensitivity',sense.value);if(mode.value==='wake')request('set')};
 test.onclick=()=>request('test');
 check.onclick=()=>request('check');
 $('micSound').onclick=()=>request('sound');
 $('micPrivacy').onclick=()=>request('privacy');
 if(bridge)request('state');
})();
