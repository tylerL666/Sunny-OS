'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const P=require('../web/lyrics-policy.js'),read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
test('lyrics remain attached during small duration corrections and match stylized artist credits',()=>{
 const track={title:'Song',artist:'$uicideboy$',album:'Release',length:181};
 assert.equal(P.sameSong(track,{...track,length:180.6}),true);
 assert.equal(P.sameSong(track,{...track,length:185}),false);
 assert.equal(P.sameSong({...track,length:0},track),false);
 assert.equal(P.sameSong(track,{...track,title:'Song (Remix)'}),false);
 assert.equal(P.matches(track,{trackName:'Song',artistName:'Suicideboys',albumName:'Release',duration:180}),true);
 assert.equal(P.matches(track,{trackName:'Song (Remix)',artistName:'Suicideboys',albumName:'Release',duration:180}),false);
});
test('manual lyric adjustment is bounded to five seconds and synced line math supports seeks',()=>{
 assert.equal(P.adjustOffset(0,.25),.25);assert.equal(P.adjustOffset(5,.25),5);assert.equal(P.adjustOffset(-5,-.25),-5);
 const lines=[{time:0,text:'a'},{time:10,text:'b'}];
 assert.equal(P.currentLine(lines,9.8+.25),1);
 assert.match(read('web/lyrics.js'),/sunnySeekTo\?\.\(line.time-offset\)/);
 assert.match(read('web/music.js'),/seekPending=\{until:stamp\+1500\}/);
 assert.match(read('web/music.js'),/if\(acceptSeekSample\(m\)!==null\)/);
});
