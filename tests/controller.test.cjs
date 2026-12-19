'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const P=require('../web/controller.js'),read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
function pad(buttons=[],axes=[0,0,0,0],mapping='standard'){return {mapping,axes,buttons:Array.from({length:17},(_,i)=>({pressed:buttons.includes(i),value:buttons.includes(i)?1:0}))}}
test('standard Xbox and PlayStation button mapping, deadzone and diagonal selection',()=>{
 assert.deepEqual(P.actionsForPad(pad([0,5,7])),['confirm','tabNext','trackNext']);
 assert.deepEqual(P.actionsForPad(pad([1,2,3])),['back','context','search']);
 assert.deepEqual(P.actionsForPad(pad([],[-.8,.6,0,-.9])),['left','scrollUp']);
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
