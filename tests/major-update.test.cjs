'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {parseLrc,currentLine,identity,matches}=require('../web/lyrics-policy.js');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
test('LRC parses multiple timestamps, sorting, offsets, and ignores metadata',()=>{
 const lines=parseLrc('[ar:Original test]\n[offset:100]\n[00:03.50][00:01.00] First test\n[00:02.0] Second test\n[00:70] Invalid');
 assert.deepEqual(lines.map(l=>l.text),['First test','Second test','First test']);
 assert.deepEqual(lines.map(l=>l.time),[0.9,1.9,3.4]);
 assert.equal(currentLine(lines,0),-1);assert.equal(currentLine(lines,1.8),0);assert.equal(currentLine(lines,2.1),1);assert.equal(currentLine(lines,4),2);
 assert.deepEqual(parseLrc('x'.repeat(200001)),[]);
});
test('lyrics require matching track, artist, release and approximate duration',()=>{
 const t={title:'Demo song',artist:'Sample artist',album:'Test release',length:190};
 const r={trackName:'Demo song',artistName:'Sample artist',albumName:'Test release',duration:191.8};
 assert.ok(identity(t));assert.ok(matches(t,r));assert.equal(matches(t,{...r,duration:195}),false);
 assert.equal(matches(t,{...r,trackName:'Different song'}),false);
 assert.equal(matches(t,{...r,albumName:'Different release'}),false);
 assert.notEqual(identity(t),identity({...t,length:200}));
});
test('cloud originals have deterministic archive exclusions and offline previews',()=>{
 const cfg=read('.gitattributes').trim().split(/\r?\n/);
 const cloud=read('web/cloud-art.js'),publisher=read('Publish-SunnyOS.ps1');
 assert.equal(cfg.length,6);
 for(const line of cfg){
  const [file,attr]=line.split(' ');assert.equal(attr,'export-ignore');assert.ok(cloud.includes('/'+file.slice(4)));assert.ok(publisher.includes(file));
 }
 assert.match(cloud,/cache:'no-store'/);assert.match(cloud,/crypto\.subtle\.digest/);
 assert.match(read('web/index.html'),/connect-src https:\/\/lrclib\.net https:\/\/raw\.githubusercontent\.com/);
});

test('cinematic lyric overlay is smaller, transparent, and preserves accessible settings',()=>{
 const css=read('web/lyrics.css'),js=read('web/lyrics.js'),html=read('web/index.html');
 assert.match(css,/#lyricsPanel\{[\s\S]*?background:transparent;border:0/);
 assert.match(css,/width:25%;max-width:420px;height:54%/);
 assert.match(css,/\.lyricLine\.active\{opacity:1/);
 assert.match(html,/<details id="lyricsOptions">/);
 assert.match(js,/button\.hidden=media\.hidden/);
 assert.match(js,/enabled=true;\$\('cinema'\)\.click\(\)/);
 assert.match(read('web/refinement.css'),/body\.inLibrary #musicTabs>div:first-child\{grid-column:2;justify-self:center/);
});
