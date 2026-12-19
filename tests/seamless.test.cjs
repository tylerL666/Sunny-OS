'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {boot}=require('./startup-smoke.cjs'),read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const load=(compact,initial)=>boot(read('web/ui.js'),read('web/index.html'),require('../web/game-policy.js'),compact,true,initial);
test('workspace restores only a known screen after dashboard boot, respecting compact and opt-out',()=>{
 assert.equal(load(false,{lastWorkspace:'Games'}).restored,'Games');
 assert.equal(load(false,{lastWorkspace:'Settings'}).restored,'Settings');
 assert.equal(load(false,{lastWorkspace:'unknown'}).restored,'Overview');
 assert.equal(load(false,{lastWorkspace:'Games',restoreWorkspace:false}).restored,'Overview');
 assert.equal(load(true,{lastWorkspace:'Games'}).restored,'Overview');
});
test('workspace follows navigation but never persists unknown pages or commands',()=>{
 const result=load(false,{lastWorkspace:'Media'});
 assert.equal(JSON.parse(result.storage.get('lastWorkspace')),'Settings');
 result.context.sunnyRememberWorkspace('https://example.com');
 assert.equal(JSON.parse(result.storage.get('lastWorkspace')),'Settings');
});
