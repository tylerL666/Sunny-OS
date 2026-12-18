'use strict';
(()=>{
const names={Overview:'Command',Performance:'Telemetry',Storage:'Storage',Frost:'Synchronize',Media:'Resonance',Mirror:'iPhone Mirror',Games:'Game library',Comms:'Comms',Reminders:'Reminders',Settings:'MAGI core'};
const units={magi:'MAGI CORE',rei:'EVA–00',unit01:'EVA–01',unit02:'EVA–02',unit03:'EVA–03',unit05:'EVA–05',unit06:'MARK.06',unit08:'EVA–08',unit09:'MARK.09',unit13:'EVA–13',nerv:'NERV',mass:'MASS PRODUCTION',wille:'WILLE'};
const nav=document.querySelector('nav');
for(const b of nav.querySelectorAll('[data-page]')){const t=[...b.childNodes].find(n=>n.nodeType===3);if(t)t.textContent=names[b.dataset.page]||t.textContent;}
const title=$('title');new MutationObserver(()=>{const n=names[title.textContent];if(n&&n!==title.textContent)title.textContent=n;}).observe(title,{childList:true});title.textContent=names[title.textContent]||title.textContent;
const theme=$('quickTheme');theme.replaceChildren(...Array.from(magiTheme.options,o=>new Option(o.text,o.value)));
function sync(){theme.value=magiTheme.value;$('unitLabel').textContent=units[theme.value]||'MAGI';$('hero').dataset.unit=units[theme.value]||'MAGI';}
theme.onchange=()=>{setMagiTheme(theme.value);sync()};magiTheme.addEventListener('change',sync);sync();
const dlg=$('commandPalette'),q=$('commandQuery'),results=$('commandResults');
const actions=Object.entries(names).map(([page,label])=>({label,run:()=>{if(document.body.classList.contains('compact'))compact(false);show(page)}}));
actions.push({label:'Sunny AI',run:()=>chatButton.click()},{label:'Nexus browser',run:()=>command('nexus',siteTheme())},{label:'Full screen',run:()=>command('fullscreen')},{label:'Pet Ruby',run:()=>$('ruby').click()},{label:'Refresh media',run:()=>$('refreshMusic').click()});
function render(){results.replaceChildren();for(const a of actions.filter(a=>a.label.toLowerCase().includes(q.value.toLowerCase()))){const b=make('button','',a.label);b.onclick=()=>{dlg.close();a.run()};results.append(b)}}
function open(){if(dlg.open)return;q.value='';render();dlg.showModal();q.focus()}
$('openCommand').onclick=open;$('closeCommand').onclick=()=>dlg.close();q.oninput=render;q.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();results.querySelector('button')?.click()}else if(e.key==='ArrowDown'){e.preventDefault();results.querySelector('button')?.focus()}};
results.onkeydown=e=>{if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const b=e.key==='ArrowDown'?document.activeElement.nextElementSibling:document.activeElement.previousElementSibling;(b||q).focus()}};
addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();open()}});
$('immersive').onclick=()=>{const on=document.body.classList.toggle('immersive');$('immersive').textContent=on?'Exit immersive':'Immersive';$('immersive').setAttribute('aria-pressed',String(on))};
addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.classList.contains('immersive'))$('immersive').click()});
new MutationObserver(()=>{if($('Media').hidden&&document.body.classList.contains('immersive'))$('immersive').click()}).observe($('Media'),{attributes:true,attributeFilter:['hidden']});
$('themeLights').onclick=()=>{const selected=checked();if(!selected.length)return toast('Scan and check the zones you want to preview first.');const css=getComputedStyle(document.body);selected.forEach((z,i)=>z.color=css.getPropertyValue(i%2?'--accent':'--ice').trim());renderLights();toast('Theme colors staged. Apply lighting to send them.')};
$('diagRefresh').onclick=()=>{const status=$('diagnostics');status.textContent=['Desktop bridge: '+(bridge?'Available':'Unavailable'),'Telemetry: '+$('connection').textContent,'Media: '+$('mediaState').textContent,'Lighting: '+$('rgbText').textContent,'Interface: '+innerWidth+' × '+innerHeight+' CSS px · DPR '+devicePixelRatio,'Theme: '+magiTheme.value].join('\n')};
$('diagRefresh').click();
})();

(()=>{const pref=$('autoFull');pref.checked=read('autoFull',true);pref.onchange=()=>save('autoFull',pref.checked);$('leaveFull').onclick=()=>command('escape');if(bridge&&pref.checked)api('fullscreen').catch(e=>toast(e.message));})();
