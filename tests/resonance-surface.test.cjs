'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
test('music browser controls are collapsed, close on navigation, Escape or controller Back, and forward original actions',()=>{
 const ids=new Map(),events={},calls=[],classes=new Set();
 function el(id){
  if(!ids.has(id))ids.set(id,{hidden:false,style:{},attrs:{},classList:{contains:k=>classes.has(k),toggle(k,on){on?classes.add(k):classes.delete(k)},remove:k=>classes.delete(k)},setAttribute(k,v){this.attrs[k]=v},focus(){this.focused=true},querySelectorAll:()=>[]});
  return ids.get(id)
 }
 const actions=['back','forward','reload','theme','close'].map(tool=>({dataset:{tool}}));
 el('musicTabs').querySelectorAll=()=>actions;
 const window={},ctx={window,$:el,read:(k,f)=>f,save(){},document:{querySelector:()=>null,querySelectorAll:()=>[],body:el('body')},show(){},
  requestAnimationFrame:()=>1,scrollTo(){},addEventListener(k,fn){events[k]=fn},api:async()=>({}),command:(key,data)=>calls.push([key,data.action]),ResizeObserver:class{observe(){}},MutationObserver:class{observe(){}}};
 vm.runInNewContext(read('web/resonance.js'),ctx);
 window.resonance(true);
 assert.equal(el('musicMenuActions').hidden,true);
 el('musicMenuToggle').onclick();assert.equal(el('musicMenuActions').hidden,false);
 assert.equal(el('musicMenuToggle').attrs['aria-expanded'],'true');
 assert.equal(window.sunnyMusicController('back'),true);assert.equal(el('musicMenuActions').hidden,true);
 el('musicMenuToggle').onclick();events.keydown({key:'Escape',preventDefault(){},stopPropagation(){}});assert.equal(el('musicMenuActions').hidden,true);
 el('musicMenuToggle').onclick();actions[0].onclick();assert.deepEqual(calls,[['musicaction','back']]);assert.equal(el('musicMenuActions').hidden,true);
 el('musicMenuToggle').onclick();el('cinema').onclick();assert.equal(el('musicMenuActions').hidden,true);
});
test('embedded theme is scoped to the official music origin and keeps native controls accessible',()=>{
 const cs=read('source/Sunny.cs'),css=read('web/music-surface.css'),html=read('web/index.html'),layout=read('web/refinement.css');
 assert.match(cs,/Path.Combine\(folder,"web","music-surface.css"\)/);
 assert.match(cs,/musicEva&&File.Exists\(themeFile\)/);
 assert.match(cs,/if\(location.origin!=='https:\/\/music.youtube.com'\)return;let s=document.getElementById\('sunny-music-style'\)/);
 assert.match(css,/--sunny-music-bar:color-mix\(in srgb,var\(--sunny-music-base\) 87%/);
 assert.match(css,/scrollbar-width:thin/);
 assert.doesNotMatch(css,/display\s*:\s*none|visibility\s*:\s*hidden|pointer-events\s*:\s*none/);
 assert.match(html,/id="musicMenuToggle"[^>]+aria-expanded="false"/);
 assert.match(html,/id="musicMenuActions"[^>]+hidden/);
 assert.match(layout,/#musicTabs #musicMenuActions\[hidden\]\{display:none!important\}/);
 assert.match(read('web/resonance.css'),/#musicSlot\{[^}]+outline:0;border:0/);
});
