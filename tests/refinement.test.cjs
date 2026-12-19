'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
test('dashboard IDs are unique; game and music art statuses are independent',()=>{
 const html=read('web/index.html'),ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(ids.length,new Set(ids).size);
 assert.ok(ids.includes('coverStatus')&&ids.includes('gameCoverStatus'));
 assert.match(read('web/ui.js'),/\$\('gameCoverStatus'\)/);
 assert.doesNotMatch(read('web/ui.js'),/\$\('coverStatus'\)/);
});
test('settings groups preserve each feature and only expose the selected panels',()=>{
 const groups=['updates','desktop','music','voice','phone'],buttons=groups.map(preference=>({dataset:{preference},setAttribute(n,v){this[n]=v}}));
 const panels=[...groups,'desktop'].map(preferenceGroup=>({dataset:{preferenceGroup},hidden:false}));
 const window={},prefs=new Map();const context={window,read:(k,d)=>prefs.get(k)??d,save:(k,v)=>prefs.set(k,v),$:id=>id==='preferenceNav'?{querySelectorAll:()=>buttons}:{querySelectorAll:()=>panels}};
 vm.runInNewContext(read('web/preferences.js'),context);
 assert.deepEqual(panels.map(p=>p.hidden),[false,true,true,true,true,true]);
 buttons[1].onclick();
 assert.deepEqual(panels.map(p=>p.hidden),[true,false,true,true,true,false]);
 window.selectPreferences('phone');
 assert.equal(buttons[4]['aria-pressed'],'true');
 assert.equal(panels[4].hidden,false);
 assert.equal(prefs.get('lastPreferenceGroup'),'desktop');
 vm.runInNewContext(read('web/preferences.js'),context);
 assert.equal(panels[1].hidden,false);
 window.selectPreferences('unknown');
 assert.equal(panels[0].hidden,false);
});
test('cached covers are rendered before asynchronous custom-art storage read',()=>{
 const js=read('web/music.js'),start=js.indexOf('async function refreshCoverOnce'),end=js.indexOf('function drawMusic',start),body=js.slice(start,end);
 assert.ok(body.indexOf('const warm=coverMemory.get(key)')<body.indexOf('await imageStore(albumKey(t))'));
 assert.ok(body.indexOf('const queued=nextMemory.get(')<body.indexOf('await imageStore(albumKey(t))'));
 assert.ok(body.indexOf("if(shownIdentity!==identity)applyCover('')")<body.indexOf('await imageStore(albumKey(t))'));
});
test('refinement styling and preference script are loaded after earlier UI layers',()=>{
 const html=read('web/index.html');
 assert.ok(html.indexOf('/refinement.css')>html.indexOf('/glass77.css'));
 assert.ok(html.indexOf('/preferences.js')>html.indexOf('/third.js'));
 assert.match(read('web/refinement.css'),/body\.nowStage:not\(\.immersive\) #musicTabs\{position:absolute/);
});
