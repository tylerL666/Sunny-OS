'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm');
function boot(ui,html,policy,compact,inspect=false,initial={}){
 const ids=new Map(),classes=()=>{const values=new Set();return {contains:k=>values.has(k),add:(...ks)=>ks.forEach(k=>values.add(k)),remove:(...ks)=>ks.forEach(k=>values.delete(k)),toggle(k,on){if(on===undefined)on=!values.has(k);on?values.add(k):values.delete(k);return on}}};
 function element(id=''){
  const e={id,dataset:{},events:{},isConnected:true,style:{setProperty(){},getPropertyValue(){return ''}},classList:classes(),hidden:false,children:[],value:'',textContent:'',
   append(...nodes){this.children.push(...nodes)},prepend(...nodes){this.children.unshift(...nodes)},replaceChildren(...nodes){this.children=nodes},
   addEventListener(type,fn){this.events[type]=fn},setAttribute(){},removeAttribute(){},getAttribute(){return null},querySelector(selector){for(const child of this.children){if(child.className?.split(' ').includes(selector.slice(1)))return child;const nested=child.querySelector?.(selector);if(nested)return nested}return null},contains(node){return this===node||this.children.some(c=>c.contains?.(node))},closest(){return null},add(){},
   get firstChild(){return this.children[0]||element()},get lastChild(){return this.children.at(-1)||element()}};
  Object.defineProperty(e,'innerHTML',{set(){e.children=[element()]}});
  return e;
 }
 for(const id of html.matchAll(/\bid="([^"]+)"/g))ids.set(id[1],element(id[1]));
 const sections=Array.from(html.matchAll(/<section id="([^"]+)"/g),m=>ids.get(m[1]));
 const nav=element('nav'),body=element('body'),settings=element('settingsNav');settings.dataset.page='Settings';
 const storage=new Map([['compact',JSON.stringify(compact)],...Object.entries(initial).map(([k,v])=>[k,JSON.stringify(v)])]),events={};
 const context={console,SunnyGamePolicy:policy,document:{body,hidden:false,getElementById:id=>ids.get(id)||null,createElement:()=>element(),
   querySelector:s=>s==='nav'?nav:null,querySelectorAll:s=>s==='section'?sections:s.includes('data-page')?[...nav.children.filter(el=>el.dataset.page),settings]:[],addEventListener(){}},
   localStorage:{getItem:key=>storage.get(key)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
   scrollTo(){},setTimeout:()=>1,clearTimeout(){},setInterval:()=>1,addEventListener(type,fn){events[type]=fn},
   matchMedia:()=>({matches:false,addEventListener(){}}),getComputedStyle:()=>({getPropertyValue:()=>''}),performance:{now:()=>0},
   IntersectionObserver:class{observe(){} unobserve(){} disconnect(){}},
   imageStore:async()=>null,choosePhoto(){},resetPhoto(){},URL,Event:class{}};
 context.window=context;
 // A silent native bridge: attach handlers without requiring Windows or network.
 context.chrome={webview:{addEventListener(){},postMessage(){}}};
 vm.createContext(context);
 vm.runInContext(ui,context,{filename:'web/ui.js'});
 for(const id of ['screen','gameFeaturePlay','rescan','addgame','retry','gameArtworkSource'])assert.equal(typeof ids.get(id).onclick,'function',id+' handler must be attached after boot');
 const startupTitle=()=>ids.get('title').textContent;events.DOMContentLoaded?.();const restored=startupTitle();
 const games=nav.children.find(b=>b.dataset.page==='Games');
 games.onclick();
 assert.equal(ids.get('Games').hidden,false);
 settings.onclick();
 assert.equal(ids.get('Settings').hidden,false);
 assert.equal(ids.get('title').textContent,'Settings');
 return inspect?{context,ids,element,games,settings,restored,storage}:true;
}
module.exports={boot};
