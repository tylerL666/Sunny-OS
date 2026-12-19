'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const P=require('../web/controller.js'),read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
function pad(buttons=[],axes=[0,0,0,0],mapping='standard'){return {mapping,axes,buttons:Array.from({length:17},(_,i)=>({pressed:buttons.includes(i),value:buttons.includes(i)?1:0}))}}
test('standard Xbox and PlayStation button mapping, deadzone and diagonal selection',()=>{
 assert.deepEqual(P.actionsForPad(pad([0,5,7])),['confirm','tabNext','trackNext']);
 assert.deepEqual(P.actionsForPad(pad([1,2,3])),['back','context','search']);
 assert.deepEqual(P.actionsForPad(pad([],[-.8,.6,0,-.9])),['left']);
 assert.deepEqual(P.actionsForPad(pad([],[.1,.1,0,0])),[]);
 assert.deepEqual(P.actionsForPad(pad([0],[0,0,0,0],'')),[]);
});
test('connection requires release before action and held launch never repeats',()=>{
 const r=P.createRepeater();
 assert.deepEqual(r.tick(['confirm'],0),[]);
 assert.deepEqual(r.tick(['confirm'],1000),[]);
 assert.deepEqual(r.tick([],1010),[]);
 assert.deepEqual(r.tick(['confirm'],1020),['confirm']);
 assert.deepEqual(r.tick(['confirm'],2000),[]);
 r.reset();assert.deepEqual(r.tick([],0),[]);
 assert.deepEqual(r.tick(['right'],10),['right']);
 assert.deepEqual(r.tick(['right'],100),[]);
 assert.deepEqual(r.tick(['right'],350),['right']);
});
test('spatial navigation prefers a control on the same row and never moves backwards',()=>{
 const a={x:120,y:0},b={x:60,y:200},c={x:-1,y:0};
 assert.equal(P.directional([a,b,c],{x:0,y:0},'right'),a);
 assert.equal(P.directional([a,b],{x:0,y:0},'left'),null);
});
test('dashboard controller is loaded and embedded sites only accept fixed navigation actions',()=>{
 const ui=read('web/ui.js'),native=read('source/Sunny.cs'),html=read('web/index.html');
 assert.match(html,/src="\/controller.js"/);
 assert.match(ui,/window.sunnyControllerGame=action=>/);
 assert.match(native,/ControllerSiteNavigation\(key,web,e\)/);
 assert.match(native,/action!="home"&&action!="tabPrev"&&action!="tabNext"/);
 assert.match(native,/source.AbsoluteUri!=current.AbsoluteUri/);
 assert.match(native,/AddScriptToExecuteOnDocumentCreatedAsync/);
 assert.match(native,/!web.ContainsFocus/);
 assert.match(read('web/controller.js'),/doc.hidden\|\|!doc.hasFocus\(\)/);
});

test('right stick is a radial precision pointer, not a directional button',()=>{
 assert.deepEqual(P.pointerVector(pad([],[0,0,.1,.1])),{x:0,y:0});
 assert.deepEqual(P.pointerVector(pad([],[0,0,1,0])),{x:1,y:0});
 const half=P.pointerVector(pad([],[0,0,.5,0]));assert.ok(half.x>0&&half.x<.5);
 const diag=P.pointerVector(pad([],[0,0,1,1]));assert.ok(Math.abs(Math.hypot(diag.x,diag.y)-1)<1e-9);
 assert.deepEqual(P.actionsForPad(pad([12],[.9,0,0,0])),['up']);
});
test('holding a direction during focus handoff cannot repeat until released',()=>{
 const r=P.createRepeater();assert.deepEqual(r.tick(['right'],0),[]);
 assert.deepEqual(r.tick(['right'],700),[]);assert.deepEqual(r.tick([],800),[]);
 assert.deepEqual(r.tick(['right'],900),['right']);
});
test('YouTube Music handoff is origin-restricted and includes player actions and virtual pointer',()=>{
 const js=read('web/controller.js'),cs=read('source/Sunny.cs'),res=read('web/resonance.js');
 assert.match(cs,/key!="Music"\|\|source.Host!="music.youtube.com"/);
 assert.match(cs,/action!="focus"&&action!="search"&&action!="context"/);
 assert.match(cs,/case "musiccontroller":MusicController/);
 assert.match(res,/api\('musiccontroller',\{action\}\)/);
 assert.match(js,/root.location.origin==='https:\/\/music.youtube.com'/);
 for(const action of ['queue','shuffle','repeat','like','seekBack','seekForward','volDown','volUp'])assert.ok(js.includes("'"+action+"'"));
 assert.match(js,/elementFromPoint\(cursorX,cursorY\)/);
 assert.match(js,/pointer-events:none/);
 assert.match(js,/action==='confirm'&&cursorMode/);
});

test('controller polls at 60 Hz during motion and backs off after idle',()=>{
 assert.equal(P.pollDelay(pad([]),1000,0),80);
 assert.equal(P.pollDelay(pad([]),1000,900),16);
 assert.equal(P.pollDelay(pad([],[0,0,.8,0]),1000,0),16);
 assert.equal(P.pollDelay(pad([0]),1000,0),16);
});

test('controller handoff keeps active input and recognizes a replacement at the same index',()=>{
 const a={...pad([]),index:0,id:'Xbox'},b={...pad([]),index:1,id:'DualSense'};
 assert.equal(P.selectPad([a,b],P.padKey(a)),a);
 const moving={...b,axes:[0,0,.8,0]};
 assert.equal(P.selectPad([a,moving],P.padKey(a)),moving);
 const held={...a,...pad([0]),index:0,id:'Xbox'};
 assert.equal(P.selectPad([held,moving],P.padKey(a)),held);
 assert.notEqual(P.padKey(a),P.padKey({...a,id:'Replacement'}));
 assert.equal(P.selectPad([],P.padKey(a)),null);
});
