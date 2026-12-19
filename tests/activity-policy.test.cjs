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


test('general music reconciliation is slower only when fast embedded sampling or covered idle mode can take over',()=>{
 assert.equal(P.mediaDelay({playing:true,embedded:true}),5000);
 assert.equal(P.mediaDelay({playing:true,embedded:true,phone:true}),2200);
 assert.equal(P.mediaDelay({playing:true,embedded:false,covered:true}),2200);
 assert.equal(P.mediaDelay({playing:false,covered:true}),6500);
 assert.equal(P.mediaDelay({playing:false,covered:false}),3800);
});
test('offscreen work pauses without disabling controls or full startup previews',()=>{
 const music=read('web/music.js'),ui=read('web/ui.js'),clarity=read('web/clarity.js'),intro=read('web/awakening.js');
 assert.match(music,/if\(SunnyActivityPolicy.canSampleEmbedded\(activity\(\)\)\)embeddedTimer=setTimeout/);
 assert.match(music,/if\(document.hidden&&!window.phoneLinked\)return/);
 assert.match(ui,/function nextCover\(\)\{\s*if\(document.hidden\|\|hostCovered/);
 assert.match(ui,/chart\(histories\[key\],x.lastChild\)/);
 assert.doesNotMatch(ui,/getTotalLength\(/);
 assert.match(clarity,/if\(active\|\|!enabled.checked\|\|!visible\(\)\)return/);
 assert.match(intro,/fast\?850:2350/);
 assert.match(intro,/if\(boot.checked\)intro\(true\)/);
 assert.match(read('web/pulse.js'),/sunnyhostvisibility/);
 assert.match(read('web/link.js'),/!settings.hidden&&panel&&!panel.hidden/);
});
