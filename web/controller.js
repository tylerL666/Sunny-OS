'use strict';
((root)=>{
 const repeatable=new Set(['left','right','up','down','scrollUp','scrollDown']);
 function actionsForPad(p){
  if(!p||p.mapping!=='standard')return [];
  const b=i=>p.buttons[i]?.pressed||p.buttons[i]?.value>.65,a=i=>Number(p.axes[i])||0;
  const actions=[];
  const x=a(0),y=a(1);
  if(b(14))actions.push('left');
  else if(b(15))actions.push('right');
  else if(b(12))actions.push('up');
  else if(b(13))actions.push('down');
  else if(Math.abs(x)>=Math.abs(y)&&Math.abs(x)>.55)actions.push(x<0?'left':'right');
  else if(Math.abs(y)>.55)actions.push(y<0?'up':'down');
  for(const [i,action] of [[0,'confirm'],[1,'back'],[2,'context'],[3,'search'],[4,'tabPrev'],[5,'tabNext'],[6,'trackPrev'],[7,'trackNext'],[9,'playPause'],[8,'home']])if(b(i))actions.push(action);
  return actions;
 }
 function pointerVector(p,deadzone=.23){
  const x=Number(p?.axes?.[2])||0,y=Number(p?.axes?.[3])||0,m=Math.hypot(x,y);
  if(m<=deadzone)return {x:0,y:0};
  const speed=Math.pow(Math.min(1,(m-deadzone)/(1-deadzone)),1.65);
  return {x:x/m*speed,y:y/m*speed};
 }
 function createRepeater(){
  let held=new Map(),blocked=new Set(),primed=false;
  return {reset(){held.clear();blocked.clear();primed=false},tick(actions,now){
   const next=new Map(),out=[];
   for(const action of actions){
    const previous=held.get(action);
    if(!primed){next.set(action,now+330);blocked.add(action)}
    else if(blocked.has(action))next.set(action,now+330);
    else if(previous===undefined){out.push(action);next.set(action,now+330)}
    else if(repeatable.has(action)&&now>=previous){out.push(action);next.set(action,now+95)}
    else next.set(action,previous);
   }
   for(const action of blocked)if(!next.has(action))blocked.delete(action);held=next;primed=true;return out;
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
 // Poll fast only during active input. Keep disconnected/idle overhead low.
 function pollDelay(p,now,lastInput){
  const v=pointerVector(p);
  return actionsForPad(p).length||v.x||v.y||now-lastInput<800?16:80;
 }
 function padKey(p){return p?String(p.index)+'|'+String(p.id||''):null}
 function padInput(p){const v=pointerVector(p);return !!(actionsForPad(p).length||v.x||v.y)}
 function selectPad(pads,key){const current=pads.find(p=>padKey(p)===key);return current&&padInput(current)?current:pads.find(p=>p!==current&&padInput(p))||current||pads[0]||null}
 const policy={actionsForPad,createRepeater,directional,pointerVector,pollDelay,padKey,selectPad};
 if(typeof module!=='undefined'&&module.exports){module.exports=policy;return}
 if(!root.document||root.top!==root||root.SunnyController)return;
 const doc=root.document,embedded=!!root.__sunnyControllerEmbedded,music=embedded&&root.location.origin==='https://music.youtube.com';
 const repeater=createRepeater();
 let focused=null,active=false,padIndex=null,activePadKey=null,pollTimer=null,pointerPrimed=false,originalOutline=null,cursor=null,cursorMode=false,cursorX=0,cursorY=0,lastMotion=0,lastInput=-Infinity,menu=null;
 const tabs=['Overview','Performance','Storage','Frost','Media','Games','Comms','Reminders','Chat','Nexus','Settings'];
 const selector='button,a[href],input:not([type=hidden]),textarea,select,summary,[role=button],[role=link],[role=menuitem],[role=tab],[role=option],[role=slider],[contenteditable=true],[tabindex]:not([tabindex="-1"])';
 function currentSection(){return doc.querySelector('main section:not([hidden])')}
 function parentOf(el){return el?.parentElement||el?.getRootNode?.().host||null}
 function visible(el){
  if(!el||!el.isConnected||el.disabled||el.getAttribute('aria-disabled')==='true'||el.closest('[hidden],[inert],[aria-hidden=true]'))return false;
  for(let p=parentOf(el);p;p=parentOf(p))if(p.hidden||p.inert||p.getAttribute?.('aria-hidden')==='true')return false;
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
  hideCursor();
  if(focused!==el){
   clearFocus();focused=el;originalOutline={outline:el.style.outline,offset:el.style.outlineOffset};
   el.style.outline='2px solid rgba(240,248,255,.9)';el.style.outlineOffset='-3px';
  }
  try{el.focus({preventScroll:true});el.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})}catch{}
  return true;
 }
 function hideCursor(){cursorMode=false;if(cursor)cursor.hidden=true}
 function cursorTarget(){
  let el=doc.elementFromPoint(cursorX,cursorY);
  while(el?.shadowRoot){const next=el.shadowRoot.elementFromPoint?.(cursorX,cursorY);if(!next||next===el)break;el=next}
  for(let p=el;p;p=parentOf(p))if(p.matches?.(selector)&&visible(p))return p;
  return el&&visible(el)?el:null;
 }
 function cursorClick(){
  const target=cursorTarget();if(!target)return;
  if(menu&&!menu.contains(target))return;
  if(textField(target)){target.focus();return}
  if(target.matches?.('input[type=range]')){
   const r=target.getBoundingClientRect(),min=Number(target.min||0),max=Number(target.max||100);
   if(r.width>0&&max>min){target.value=String(min+(max-min)*Math.max(0,Math.min(1,(cursorX-r.left)/r.width)));target.dispatchEvent(new Event('input',{bubbles:true}));target.dispatchEvent(new Event('change',{bubbles:true}));return}
  }
  target.focus?.({preventScroll:true});target.click?.();
 }
 function moveCursor(p,now){
  const v=pointerVector(p),dt=Math.min(55,Math.max(1,now-(lastMotion||now-16)));lastMotion=now;
  if(!v.x&&!v.y)return;
  if(!cursorMode){
   clearFocus();const el=deepActive(),r=el?.getBoundingClientRect();
   cursorX=r&&r.width>0&&r.left>=0&&r.right<=root.innerWidth?(r.left+r.right)/2:root.innerWidth/2;
   cursorY=r&&r.height>0&&r.top>=0&&r.bottom<=root.innerHeight?(r.top+r.bottom)/2:root.innerHeight/2;
  }
  if(!cursor){cursor=doc.createElement('div');cursor.setAttribute('aria-hidden','true');cursor.style.cssText='position:fixed;z-index:2147483647;width:17px;height:17px;border:2px solid white;border-radius:50%;background:rgba(30,60,90,.42);box-shadow:0 0 0 2px #111,0 0 12px #8cdcff;pointer-events:none;transform:translate(-50%,-50%);box-sizing:border-box';doc.documentElement.append(cursor)}
  cursorMode=true;active=true;cursor.hidden=false;
  cursorX=Math.max(3,Math.min(root.innerWidth-3,cursorX+v.x*dt*.92));
  cursorY=Math.max(3,Math.min(root.innerHeight-3,cursorY+v.y*dt*.92));
  cursor.style.left=cursorX+'px';cursor.style.top=cursorY+'px';
  // Holding the pointer against a viewport edge scrolls the surface underneath.
  if(!menu&&((cursorY<14&&v.y<0)||(cursorY>root.innerHeight-14&&v.y>0)))scrollBy(Math.round(v.y*dt*1.1),cursorTarget());
 }
 function textField(el){return !!el&&(el.matches('textarea,[contenteditable=true],input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=button]):not([type=submit]):not([type=color]):not([type=file])'))}
 function deepActive(){let el=doc.activeElement;while(el?.shadowRoot?.activeElement)el=el.shadowRoot.activeElement;return el}
 function host(action){
  if(embedded&&(['home','tabPrev','tabNext'].includes(action)||music&&action==='musicReturn'))root.chrome?.webview?.postMessage({type:'sunny-controller-navigation',action});
 }
 function switchTab(direction){
  if(embedded){host(direction<0?'tabPrev':'tabNext');return}
  const current=currentSection()?.id,idx=Math.max(0,tabs.indexOf(current)),next=tabs[(idx+direction+tabs.length)%tabs.length];
  clearFocus();
  if(next==='Chat'||next==='Nexus'){command(next==='Chat'?'chat':'nexus',siteTheme());return}
  show(next);if(next==='Games')root.sunnyControllerGame?.('focus');if(next==='Media')root.sunnyMusicController?.('focus');
 }
 function scrollBy(n,target){const el=target||deepActive();let parent=parentOf(el);while(parent&&parent!==doc.body){if(parent.scrollHeight>parent.clientHeight+8&&/auto|scroll/.test(root.getComputedStyle(parent).overflowY)){parent.scrollBy({top:n,behavior:'instant'});return}parent=parentOf(parent)}root.scrollBy(0,n)}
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
  const scope=menu||dialog||(section?.id==='Games'&&section.classList.contains('library-menu-open')?doc.getElementById('gameControlPanel'):section)||doc;let items=collect(scope);
  if(!items.length&&scope!==doc&&!menu&&!dialog)items=collect(doc);
  const el=visible(focused)?focused:deepActive();
  if(el&&dir==='left'&&adjust(el,-1)||el&&dir==='right'&&adjust(el,1))return;
  if(!items.length){scrollBy(dir==='up'?-140:140);return}
  if(!visible(el)||!items.includes(el)){focus(items[0]);return}
  const rect=el.getBoundingClientRect(),origin={x:(rect.left+rect.right)/2,y:(rect.top+rect.bottom)/2};
  const points=items.filter(e=>e!==el).map(e=>{const r=e.getBoundingClientRect();return {el:e,x:(r.left+r.right)/2,y:(r.top+r.bottom)/2}});
  const target=directional(points,origin,dir);
  if(target)focus(target.el);else if(dir==='up'||dir==='down')scrollBy(dir==='up'?-160:160);
 }
 function searchMusic(){
  const find=()=>collect(doc).find(e=>e.matches('ytmusic-search-box input,input[placeholder*=search i],input[aria-label*=search i]'));
  let field=find();if(field){focus(field);return}
  const toggle=Array.from(doc.querySelectorAll('ytmusic-search-box button,ytmusic-search-box [role=button],ytmusic-search-box [aria-label*=search i]')).find(visible);
  if(toggle){toggle.click();root.setTimeout(()=>{field=find();if(field)focus(field)},180)}
 }
 function musicAction(action){
  const video=doc.querySelector('video,audio');
  const click=(q)=>{const el=Array.from(doc.querySelectorAll(q)).find(visible);if(!el)return false;el.click();return true};
  if(action==='return'){host('musicReturn');return true}
  if(action==='search'){searchMusic();return true}
  if(action==='queue')return click('ytmusic-player-bar .expand-button,ytmusic-player-bar [aria-label*="queue" i],ytmusic-player-bar [aria-label="Open player" i],ytmusic-player-bar [aria-label="Close player" i]');
  if(action==='shuffle')return click('ytmusic-player-bar .shuffle,ytmusic-player-bar [aria-label*="shuffle" i]');
  if(action==='repeat')return click('ytmusic-player-bar .repeat,ytmusic-player-bar [aria-label*="repeat" i]');
  if(action==='like')return click('ytmusic-player-bar ytmusic-like-button-renderer #like-button,ytmusic-player-bar [aria-label^="Like" i],ytmusic-player-bar [aria-label^="Unlike" i]');
  if(action==='prev'||action==='next')return click(action==='prev'?'ytmusic-player-bar .previous-button,ytmusic-player-bar [aria-label^="Previous" i]':'ytmusic-player-bar .next-button,ytmusic-player-bar [aria-label^="Next" i]');
  if(!video)return false;
  if(action==='play'){if(video.paused)video.play().catch(()=>{});else video.pause();return true}
  if(action==='volDown'||action==='volUp'){video.volume=Math.max(0,Math.min(1,video.volume+(action==='volUp'?.1:-.1)));return true}
  if(action==='mute'){video.muted=!video.muted;return true}
  if((action==='seekBack'||action==='seekForward')&&Number.isFinite(video.duration)){video.currentTime=Math.max(0,Math.min(video.duration,video.currentTime+(action==='seekForward'?15:-15)));return true}
  return false;
 }
 function closeMenu(){if(menu){menu.remove();menu=null;clearFocus();hideCursor()}}
 function openMenu(){
  if(menu){closeMenu();return}
  hideCursor();clearFocus();
  const panel=doc.createElement('div');menu=panel;panel.setAttribute('role','dialog');panel.setAttribute('aria-label','Sunny playback controls');
  panel.style.cssText='position:fixed;z-index:2147483646;bottom:24px;right:24px;width:min(360px,calc(100vw - 48px));max-height:85vh;overflow-y:auto;background:#111a28f5;color:#f4f7ff;border:1px solid #91b2d477;border-radius:18px;padding:16px;box-shadow:0 16px 56px #0009;font:14px Segoe UI,sans-serif;box-sizing:border-box';
  const heading=doc.createElement('strong');heading.textContent='Sunny music controls';heading.style.cssText='display:block;font-size:18px;margin-bottom:10px';panel.append(heading);
  const grid=doc.createElement('div');grid.style.cssText='display:grid;grid-template-columns:1fr 1fr;gap:8px';panel.append(grid);
  const message=doc.createElement('div');message.setAttribute('role','status');message.style.cssText='font-size:12px;min-height:18px;margin-top:10px;color:#b9d3ec';
  const rows=[['play','Play / pause'],['queue','Queue / player'],['prev','Previous track'],['next','Next track'],['seekBack','Back 15 sec'],['seekForward','Forward 15 sec'],['volDown','Volume −'],['volUp','Volume +'],['mute','Mute / unmute'],['shuffle','Shuffle'],['repeat','Repeat'],['like','Like / unlike'],['search','Search music'],['return','Now Playing']];
  for(const [action,label] of rows){const b=doc.createElement('button');b.type='button';b.textContent=label;b.style.cssText='border:1px solid #9db9db44;background:#ffffff0d;color:#f4f7ff;border-radius:10px;padding:11px 7px;font:inherit;cursor:pointer';b.onclick=()=>{
   if(['queue','search','return'].includes(action)){closeMenu();if(!musicAction(action)){if(action==='queue'){openMenu();menu.lastElementChild.textContent='Queue control not available on this page.'}}return}
   message.textContent=musicAction(action)?'Command sent: '+label:'Control is not available on this page.';
  };grid.append(b)}
  panel.append(message);doc.body.append(panel);focus(grid.firstElementChild);
 }
 function handle(action){
  active=true;
  if(!embedded)root.sunnyWakeControls?.();
  if(action==='confirm'&&cursorMode){cursorClick();return}
  if(action==='back'&&cursorMode){hideCursor();return}
  if(['left','right','up','down'].includes(action))hideCursor();
  const el=visible(focused)?focused:deepActive(),dialog=doc.querySelector('dialog[open]');
  if(action==='tabPrev'||action==='tabNext'){closeMenu();switchTab(action==='tabPrev'?-1:1);return}
  if(action==='home'){closeMenu();hideCursor();clearFocus();if(embedded)host('home');else show('Overview');return}
  if(action==='trackPrev'||action==='trackNext'||action==='playPause'){
   if(music){musicAction(action==='trackPrev'?'prev':action==='trackNext'?'next':'play');return}
   if(!embedded){if(typeof control==='function')control(action==='trackPrev'?'prev':action==='trackNext'?'next':'play');return}
   if(action==='playPause'){const media=doc.querySelector('video,audio');if(media){if(media.paused)media.play().catch(()=>{});else media.pause()}}
   else {const target=doc.querySelector(action==='trackPrev'?'ytmusic-player-bar .previous-button':'ytmusic-player-bar .next-button');if(visible(target))target.click()}
   return;
  }
  if(action==='scrollUp'||action==='scrollDown'){scrollBy(action==='scrollUp'?-110:110);return}
  if(action==='back'&&textField(el)){el.blur();clearFocus();return}
  if(action==='back'&&menu){closeMenu();return}
  if(action==='context'&&music){openMenu();return}
  if(action==='search'&&music){closeMenu();searchMusic();return}
  if(!embedded&&!dialog&&currentSection()?.id==='Media'&&root.sunnyMusicController?.(action))return;
  if(action==='back'&&dialog){dialog.close();clearFocus();return}
  if(!embedded&&!dialog&&currentSection()?.id==='Games'&&root.sunnyControllerGame?.(action)){clearFocus();return}
  if(['left','right','up','down'].includes(action)){if(!textField(el))move(action);return}
  if(action==='confirm'){if(!visible(el)){move('down');return}if(textField(el)){el.focus();return}el.click();return}
  if(action==='search'){const search=collect(doc).find(e=>e.matches('input[type=search],input[placeholder*=search i],input[aria-label*=search i],textarea[placeholder*=search i]'));if(search)focus(search);return}
  if(action==='context'&&embedded){root.history.back();return}
  if(action==='back'){clearFocus();if(music)host('musicReturn');else if(embedded)host('home');else show('Overview')}
 }
 root.SunnyController={handle,active:()=>active};
 doc.addEventListener('pointerdown',()=>{active=false;hideCursor();clearFocus()},true);
 doc.addEventListener('pointermove',e=>{if(e.movementX||e.movementY){active=false;hideCursor();clearFocus()}},true);
 doc.addEventListener('keydown',()=>{active=false;hideCursor();clearFocus()},true);
 function status(text){if(!embedded){const el=doc.getElementById('controllerStatus');if(el&&el.textContent!==text)el.textContent=text}}
 function schedulePoll(delay){root.clearTimeout(pollTimer);pollTimer=root.setTimeout(poll,delay)}
 function resetPad(){padIndex=null;activePadKey=null;pointerPrimed=false;lastMotion=0;lastInput=-Infinity;repeater.reset();active=false;hideCursor();closeMenu();clearFocus()}
 function poll(){
  try{
   if(doc.hidden||!doc.hasFocus()){resetPad();schedulePoll(150);return}
   const pads=Array.from(root.navigator.getGamepads?.()||[]).filter(p=>p?.connected&&p.mapping==='standard');
   const pad=selectPad(pads,activePadKey);
   if(!pad){status('Press a controller button while Sunny is focused.');if(padIndex!==null)resetPad();schedulePoll(150);return}
   if(activePadKey!==padKey(pad)){resetPad();padIndex=pad.index;activePadKey=padKey(pad)}
   status('Controller connected · standard mapping')
   const now=root.performance.now(),actions=actionsForPad(pad),v=pointerVector(pad);
   if(actions.length||v.x||v.y)lastInput=now;
   if(!v.x&&!v.y)pointerPrimed=true;if(pointerPrimed)moveCursor(pad,now);for(const action of repeater.tick(actions,now))handle(action);
   schedulePoll(pollDelay(pad,now,lastInput));
  }catch{schedulePoll(250)}
 }
 for(const event of ['gamepadconnected','gamepaddisconnected'])root.addEventListener(event,e=>{if(e.gamepad?.index===padIndex)resetPad();schedulePoll(0)});
 root.addEventListener('focus',()=>schedulePoll(0));doc.addEventListener('visibilitychange',()=>schedulePoll(0));
 schedulePoll(120);
})(globalThis);
