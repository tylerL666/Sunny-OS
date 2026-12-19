'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const {createPresenter}=require('../web/scene-layer.js');
function fakeHost(){
 const host={children:[],get lastElementChild(){return this.children.at(-1)},append(node){node.host=this;this.children.push(node)},replaceChildren(...nodes){this.children=[];nodes.forEach(n=>this.append(n))}};
 return host;
}
function fakeLayer(name){
 return {name,host:null,animation:null,remove(){this.host.children=this.host.children.filter(n=>n!==this)},animate(){return this.animation={onfinish:null,cancelled:false,cancel(){this.cancelled=true}}}};
}
test('rapid EVA changes never accumulate more than two layers; stale animation is canceled',()=>{
 const host=fakeHost(),p=createPresenter(),a=fakeLayer('a'),b=fakeLayer('b'),c=fakeLayer('c');
 p.present(host,a);p.present(host,b);assert.deepEqual(host.children,[a,b]);
 const stale=b.animation.onfinish;p.present(host,c);assert.equal(b.animation.cancelled,true);assert.deepEqual(host.children,[b,c]);
 stale();assert.deepEqual(host.children,[b,c]);
 c.animation.onfinish();assert.deepEqual(host.children,[c]);
 p.clear(host);assert.deepEqual(host.children,[]);
});
test('quiet mode and clearing art release all outgoing layers',()=>{
 const h=fakeHost(),p=createPresenter(),a=fakeLayer('a'),b=fakeLayer('b'),c=fakeLayer('c');
 p.present(h,a);p.present(h,b);p.present(h,c,{motion:false});assert.equal(b.animation.cancelled,true);assert.deepEqual(h.children,[c]);
 p.present(h,b);p.clear(h);assert.equal(b.animation.cancelled,true);assert.deepEqual(h.children,[]);
});
test('overview portrait has soft edges and no duplicate foreground; original portrait source preserved',()=>{
 const css=read('web/aurora.css'),js=read('web/awakening.js'),html=read('web/index.html');
 assert.match(css,/\.awakePrint\{[\s\S]*?box-shadow:none/);
 assert.match(css,/mask-composite:intersect/);
 assert.match(css,/body:has\(#Overview:not\(\[hidden\]\)\) #evaAmbient \.awakePrint\{display:none\}/);
 assert.match(js,/print=picture\.cloneNode\(\)/);
 assert.match(js,/presenter\.present\(host,layer/);
 assert.ok(html.indexOf('/scene-layer.js')<html.indexOf('/awakening.js'));
 assert.ok(html.indexOf('/aurora.css')>html.indexOf('/atelier.css'));
 assert.doesNotMatch(css,/#Games|gameCard|gameHoverBackdrop/);
});
test('Nexus has a matching icon with accessible label and action; Ruby remains unchanged',()=>{
 assert.match(read('web/ui.js'),/Nexus:'M/);
 assert.match(read('web/impact.js'),/nexus\.prepend\(icon\('Nexus'\)\)/);
 assert.match(read('web/impact.js'),/nexus\.onclick=\(\)=>command\('nexus',theme\(\)\)/);
 assert.match(read('web/index.html'),/id="ruby" title="Pet Ruby"/);
});
test('glass retains saved overrides and performance mode, with matching reset defaults',()=>{
 assert.match(read('web/liquid54.js'),/\['glassOpacity','--glass-opacity',60,'%']/);
 assert.match(read('web/liquid54.js'),/stored===null\?def:stored/);
 assert.match(read('web/liquid54.css'),/--glass-opacity:60%;--glass-blur:18px/);
 assert.match(read('web/aurora.css'),/body\[data-glass=off\]/);
 assert.match(read('web/aurora.css'),/prefers-reduced-motion:reduce/);
});
