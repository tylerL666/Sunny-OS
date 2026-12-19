'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const {boot}=require('./startup-smoke.cjs');
test('phone mirroring is absent from the sidebar, command palette, web page, native bridge and build',()=>{
 for(const p of ['web/ui.js','web/rebuild.js','web/index.html','source/Sunny.cs','Launch SunnyOS.ps1','Publish-SunnyOS.ps1','.github/workflows/windows-build.yml']){
  assert.doesNotMatch(read(p),/mirrorscan|mirrorplace|mirrorsetup|DetachMirror|Phone mirror|source[\\/]Mirror\.cs|\/mirror\.(js|css)|id="Mirror"|'Mirror'/i,p);
 }
 for(const p of ['web/mirror.js','web/mirror.css','source/Mirror.cs'])assert.equal(fs.existsSync(path.join(__dirname,'..',p)),false,p);
 assert.match(read('web/index.html'),/id="linkStart"/);
});
test('old mirror workspace settings fall back safely and display labels do not replace canonical workspace IDs',()=>{
 const r=boot(read('web/ui.js'),read('web/index.html'),require('../web/game-policy.js'),false,true,{lastWorkspace:'Mirror'});
 assert.equal(r.restored,'Overview');
 assert.equal(r.context.sunnyCurrentWorkspace(),'Settings');
 r.context.show('Frost');
 r.ids.get('title').textContent='Lighting';
 assert.equal(r.context.sunnyCurrentWorkspace(),'Frost');
 r.context.show('Mirror');
 assert.equal(r.context.sunnyCurrentWorkspace(),'Frost');
 assert.equal(r.ids.get('Frost').hidden,false);
});
test('Atelier is loaded last, protects low-power glass and reduced-motion settings, and does not change game layout',()=>{
 const html=read('web/index.html'),css=read('web/atelier.css');
 assert.ok(html.indexOf('/atelier.css')>html.indexOf('/fluidity.css'));
 assert.match(css,/body\[data-glass=off\]/);
 assert.match(css,/prefers-reduced-motion:reduce/);
 assert.doesNotMatch(css,/#Games|gameCard|gameHoverBackdrop/);
});
