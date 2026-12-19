'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {formatBytes,elapsed,rows}=require('../web/diagnostics.js');
test('readable bounded storage values avoid misleading precision',()=>{
 assert.equal(formatBytes(1024*1024,true),'≥ 1.0 MiB');
 assert.equal(formatBytes(undefined),'Unavailable');
 assert.equal(elapsed(3660),'1h 1m');
});
test('local and native checks separate missing or unavailable services',()=>{
 const local={version:'7.5.1',missing:[],app:{bytes:10},scratch:{bytes:10,partial:false},unfinished:0};
 const result=Object.fromEntries(rows(local,{workerAlive:true,workerBytes:1024}));
 assert.equal(result['Local service'],'Responding');
 assert.equal(result['Service memory'],'1.0 KiB');
 assert.equal(result['Host memory'],'Unavailable');
 assert.equal(Object.fromEntries(rows(null,{workerAlive:true}))['Local service'],'Running · no reply');
});
