'use strict';
((root)=>{
 const repeatable=new Set(['left','right','up','down','scrollUp','scrollDown']);
 function actionsForPad(p){
  if(!p||p.mapping!=='standard')return [];
  const b=i=>p.buttons[i]?.pressed||p.buttons[i]?.value>.65,a=i=>Number(p.axes[i])||0;
  const actions=[];
  const x=a(0),y=a(1);
  if(b(14)||(!b(12)&&!b(13)&&x<-.55&&Math.abs(x)>=Math.abs(y)))actions.push('left');
  else if(b(15)||(!b(12)&&!b(13)&&x>.55&&Math.abs(x)>=Math.abs(y)))actions.push('right');
  else if(b(12)||y<-.55)actions.push('up');
  else if(b(13)||y>.55)actions.push('down');
  if(a(3)<-.65)actions.push('scrollUp');else if(a(3)>.65)actions.push('scrollDown');
  for(const [i,action] of [[0,'confirm'],[1,'back'],[2,'context'],[3,'search'],[4,'tabPrev'],[5,'tabNext'],[6,'trackPrev'],[7,'trackNext'],[9,'playPause'],[8,'home']])if(b(i))actions.push(action);
  return actions;
 }
 function createRepeater(){
  let held=new Map(),primed=false;
  return {reset(){held.clear();primed=false},tick(actions,now){
   const next=new Map(),out=[];
   for(const action of actions){
    const previous=held.get(action);
    if(!primed)next.set(action,now+330);
    else if(previous===undefined){out.push(action);next.set(action,now+330)}
    else if(repeatable.has(action)&&now>=previous){out.push(action);next.set(action,now+95)}
    else next.set(action,previous);
   }
   held=next;primed=true;return out;
  }};
 }
 function directional(items,origin,direction){
  const axis=direction==='left'||direction==='right'?'x':'y',sign=direction==='left'||direction==='up'?-1:1;
  const other=axis==='x'?'y':'x';
  return items.map(item=>{
   const primary=(item[axis]-origin[axis])*sign,cross=Math.abs(item[other]-origin[other]);
   return {item,score:primary>2?primary+cross*2.5+cross*cross/Math.max(primary,30):Infinity};
  }).filter(x=>Number.isFinite(x.score)).sort((a,b)=>a.score-b.score)[0]?.item||null;
 }
 const policy={actionsForPad,createRepeater,directional};
 if(typeof module!=='undefined'&&module.exports){module.exports=policy;return}
 if(!root.document||root.top!==root||root.SunnyController)return;
 const doc=root.document,embedded=!!root.__sunnyControllerEmbedded;
 const repeater=createRepeater();
 let focused=null,active=false,padIndex=null,originalOutline=null;
 const tabs=['Overview','Performance','Storage','Frost','Media','Games','Comms','Reminders','Chat','Nexus','Settings'];
 const selector='button,a[href],input:not([type=hidden]),textarea,select,summary,[role=button],[role=link],[role=menuitem],[role=tab],[role=option],[contenteditable=true],[tabindex]:not([tabindex="-1"])';
 function currentSection(){return doc.querySelector('main section:not([hidden])')}
 function visible(el){
  if(!el||!el.isConnected||el.disabled||el.getAttribute('aria-disabled')==='true'||el.closest('[hidden],[inert],[aria-hidden=true]'))return false;
  const r=el.getBoundingClientRect(),style=root.getComputedStyle(el);
  return r.width>2&&r.height>2&&style.visibility!=='hidden'&&style.display!=='none';
 }
 function collect(scope){
  const items=[],seen=new Set(),roots=[scope];let count=0;
  while(roots.length&&count++<35){const r=roots.shift();
   for(const el of r.querySelectorAll(selector))if(!seen.has(el)&&visible(el)){items.push(el);seen.add(el)}
   if(embedded)for(const el of r.querySelectorAll('*'))if(el.shadowRoot)roots.push(el.shadowRoot);
  }
  return items;
 }
 function clearFocus(){
  if(focused&&originalOutline){focused.style.outline=originalOutline.outline;focused.style.outlineOffset=originalOutline.offset}
  focused=null;originalOutline=null;
 }
 function focus(el){
  if(!visible(el))return false;
  if(focused!==el){
   clearFocus();focused=el;originalOutline={outline:el.style.outline,offset:el.style.outlineOffset};
   el.style.outline='2px solid rgba(240,248,255,.9)';el.style.outlineOffset='-3px';
  }
  try{el.focus({preventScroll:true});el.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})}catch{}
  return true;
 }
 function textField(el){return !!el&&(el.matches('textarea,[contenteditable=true],input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=button]):not([type=submit]):not([type=color]):not([type=file])'))}
 function deepActive(){let el=doc.activeElement;while(el?.shadowRoot?.activeElement)el=el.shadowRoot.activeElement;return el}
 function host(action){
  if(embedded&&['home','tabPrev','tabNext'].includes(action))root.chrome?.webview?.postMessage({type:'sunny-controller-navigation',action});
 }
 function switchTab(direction){
  if(embedded){host(direction<0?'tabPrev':'tabNext');return}
  const current=currentSection()?.id,idx=Math.max(0,tabs.indexOf(current)),next=tabs[(idx+direction+tabs.length)%tabs.length];
  clearFocus();
  if(next==='Chat'||next==='Nexus'){command(next==='Chat'?'chat':'nexus',siteTheme());return}
  show(next);if(next==='Games')root.sunnyControllerGame?.('focus');
 }
 function scrollBy(n){const el=deepActive();let parent=el?.parentElement;while(parent&&parent!==doc.body){if(parent.scrollHeight>parent.clientHeight+8&&/auto|scroll/.test(root.getComputedStyle(parent).overflowY)){parent.scrollBy({top:n,behavior:'instant'});return}parent=parent.parentElement}root.scrollBy(0,n)}
 function adjust(el,dir){
  if(el.matches('select')){
   let index=el.selectedIndex+dir;while(index>=0&&index<el.options.length&&el.options[index].disabled)index+=dir;
   if(index>=0&&index<el.options.length){el.selectedIndex=index;el.dispatchEvent(new Event('change',{bubbles:true}))}return true;
  }
  if(el.matches('input[type=range]')){try{dir>0?el.stepUp():el.stepDown();el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))}catch{}return true}
  return false;
 }
 function move(dir){
  const dialog=doc.querySelector('dialog[open]'),section=!embedded&&currentSection();
  const scope=dialog||(section?.id==='Games'&&section.classList.contains('library-menu-open')?doc.getElementById('gameControlPanel'):section)||doc;let items=collect(scope);
  if(!items.length&&scope!==doc)items=collect(doc);
  const el=visible(focused)?focused:deepActive();
  if(el&&dir==='left'&&adjust(el,-1)||el&&dir==='right'&&adjust(el,1))return;
  if(!items.length){scrollBy(dir==='up'?-140:140);return}
  if(!visible(el)||!items.includes(el)){focus(items[0]);return}
  const rect=el.getBoundingClientRect(),origin={x:(rect.left+rect.right)/2,y:(rect.top+rect.bottom)/2};
  const points=items.filter(e=>e!==el).map(e=>{const r=e.getBoundingClientRect();return {el:e,x:(r.left+r.right)/2,y:(r.top+r.bottom)/2}});
  const target=directional(points,origin,dir);
  if(target)focus(target.el);else if(dir==='up'||dir==='down')scrollBy(dir==='up'?-160:160);
 }
 function handle(action){
  active=true;
  if(!embedded)root.sunnyWakeControls?.();
  const el=visible(focused)?focused:deepActive(),dialog=doc.querySelector('dialog[open]');
  if(action==='tabPrev'||action==='tabNext'){switchTab(action==='tabPrev'?-1:1);return}
  if(action==='home'){clearFocus();if(embedded)host('home');else show('Overview');return}
  if(action==='trackPrev'||action==='trackNext'||action==='playPause'){
   if(!embedded){if(typeof control==='function')control(action==='trackPrev'?'prev':action==='trackNext'?'next':'play');return}
   if(action==='playPause'){const media=doc.querySelector('video,audio');if(media){if(media.paused)media.play().catch(()=>{});else media.pause()}}
   else {const target=doc.querySelector(action==='trackPrev'?'ytmusic-player-bar .previous-button':'ytmusic-player-bar .next-button');if(visible(target))target.click()}
   return;
  }
  if(action==='scrollUp'||action==='scrollDown'){scrollBy(action==='scrollUp'?-110:110);return}
  if(action==='back'&&textField(el)){el.blur();clearFocus();return}
  if(action==='back'&&dialog){dialog.close();clearFocus();return}
  if(!embedded&&!dialog&&currentSection()?.id==='Games'&&root.sunnyControllerGame?.(action))return;
  if(['left','right','up','down'].includes(action)){if(!textField(el))move(action);return}
  if(action==='confirm'){if(!visible(el)){move('down');return}if(textField(el)){el.focus();return}el.click();return}
  if(action==='search'){const search=collect(doc).find(e=>e.matches('input[type=search],input[placeholder*=search i],input[aria-label*=search i],textarea[placeholder*=search i]'));if(search)focus(search);return}
  if(action==='context'&&embedded){root.history.back();return}
  if(action==='back'){clearFocus();if(embedded)host('home');else show('Overview')}
 }
 root.SunnyController={handle,active:()=>active};
 doc.addEventListener('pointerdown',()=>{active=false;clearFocus()},true);
 doc.addEventListener('pointermove',e=>{if(e.movementX||e.movementY){active=false;clearFocus()}},true);
 doc.addEventListener('keydown',()=>{active=false;clearFocus()},true);
 function status(text){if(!embedded){const el=doc.getElementById('controllerStatus');if(el&&el.textContent!==text)el.textContent=text}}
 function poll(){
  try{
   if(doc.hidden||!doc.hasFocus()){padIndex=null;repeater.reset();active=false;clearFocus();root.setTimeout(poll,150);return}
   const pads=Array.from(root.navigator.getGamepads?.()||[]).filter(p=>p?.connected&&p.mapping==='standard');
   const pad=pads.find(p=>p.index===padIndex)||pads.find(p=>actionsForPad(p).length)||pads[0];
   if(!pad){status('Press a controller button while Sunny is focused.');if(padIndex!==null){repeater.reset();padIndex=null;active=false;clearFocus()}root.setTimeout(poll,150);return}
   if(padIndex!==pad.index){padIndex=pad.index;repeater.reset()}
   status('Controller connected · standard mapping')
   for(const action of repeater.tick(actionsForPad(pad),root.performance.now()))handle(action);
   root.setTimeout(poll,32);
  }catch{root.setTimeout(poll,250)}
 }
 root.setTimeout(poll,120);
})(globalThis);
