'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const P=require('../web/activity-policy.js');
const base={enabled:true,started:true,source:'auto',hidden:false,phone:false,media:true,playing:true,boost:false};
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
test('visible and transport-boosted embedded player keeps fast metadata updates',()=>{
 assert.equal(P.embeddedDelay(base),175);
 assert.equal(P.embeddedDelay({...base,media:false,boost:true}),175);
 assert.equal(P.embeddedDelay({...base,media:false}),450);
 assert.equal(P.embeddedDelay({...base,playing:false}),1000);
});
test('hidden or disabled music performs no embedded sampling unless phone is paired',()=>{
 for(const state of [{...base,hidden:true},{...base,enabled:false},{...base,started:false},{...base,source:'other'}]){
  assert.equal(P.canSampleEmbedded(state),false);
  assert.equal(P.embeddedDelay(state),2000);
 }
 assert.equal(P.canSampleEmbedded({...base,hidden:true,phone:true}),true);
 assert.equal(P.embeddedDelay({...base,hidden:true,phone:true}),450);
});
test('active lyrics lighting and phone telemetry retain responsiveness',()=>{
 assert.equal(P.lyricsDelay(true,true,true),180);
 assert.equal(P.lyricsDelay(false,true,true),650);
 assert.equal(P.audioDelay(.2,true,0),50);
 assert.equal(P.audioDelay(0,true,24),150);
 assert.equal(P.audioDelay(.2,false,0),150);
 assert.equal(P.telemetryDelay({hidden:true,phone:true,visible:false}),4000);
 assert.equal(P.telemetryDelay({hidden:false,phone:false,visible:false}),30000);
 assert.equal(P.telemetryDelay({hidden:false,phone:false,visible:true}),4000);
});
test('production wiring coalesces requests and wakes when player is mounted or phone paired',()=>{
 const music=read('web/music.js');
 assert.match(music,/metaRequest\?\.generation===generation/);
 assert.match(music,/readEmbedded\(\)\.catch/);
 assert.match(music,/finally\{checking=false;const budget=SunnyActivityPolicy\.embeddedDelay\(activity\(\)\)/);
 assert.match(read('web/resonance.js'),/window\.sunnyMusicWake\?\.\(\)/);
 assert.match(read('web/link.js'),/window\.sunnyMusicWake\?\.\(\)/);
 assert.match(read('web/index.html'),/src="\/activity-policy.js".*src="\/ui.js"/);
 assert.doesNotMatch(read('web/pulse.js'),/setInterval/);
});
