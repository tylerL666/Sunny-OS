const test=require('node:test');
const assert=require('node:assert/strict');
const {createLookupGate,shouldLookup,newPlayerArt,playerArtKey,preferCover,albumCacheKey,previewCandidates,cachePut,queueTrackKey,queueMatch}=require('../web/art-policy.js');
test('same song polls share the active lookup',async()=>{
 const gate=createLookupGate();let begin=0,finish;
 const pending=new Promise(r=>{finish=r});
 const first=gate.run('song-a',()=>{begin++;return pending});
 const second=gate.run('song-a',()=>{begin++;return "wrong"});
 assert.equal(first,second);await Promise.resolve();assert.equal(begin,1);
 finish('HD');assert.equal(await first,'HD');
 assert.equal(await gate.run('song-a',()=> 'retry'),'retry');
});
test('the next track or an explicit refresh can supersede a lookup',async()=>{
 const gate=createLookupGate();let finish;
 const first=gate.run('song-a',()=>new Promise(r=>{finish=r}));
 await Promise.resolve();
 const next=gate.run('song-b',()=> 'new');
 assert.notEqual(first,next);assert.equal(await next,'new');
 const forced=gate.run('song-a',()=> 'custom',true);
 assert.equal(await forced,'custom');finish('old');await first;
});
test('retry only for changed track, new artwork or timed retry',()=>{
 const basic={changed:false,hasTrack:true,custom:false,quality:600,elapsed:1000,newArtwork:false};
 assert.equal(shouldLookup(basic),false);
 assert.equal(shouldLookup({...basic,changed:true}),true);
 assert.equal(shouldLookup({...basic,newArtwork:true,elapsed:100}),true);
 assert.equal(shouldLookup({...basic,elapsed:61000}),true);
 assert.equal(shouldLookup({...basic,elapsed:61000,quality:1600}),true);
 assert.equal(shouldLookup({...basic,elapsed:61000,quality:1600,verified:true}),false);
 assert.equal(shouldLookup({...basic,elapsed:61000,custom:true}),false);
});

test('late or replaced player cover is detected even when a previous URL exists',()=>{
 const old=['https://lh3.googleusercontent.com/old=w60-h60'];
 const next=['https://lh3.googleusercontent.com/new=w60-h60'];
 assert.equal(newPlayerArt(old,next),true);
 assert.equal(newPlayerArt([],next),true);
 assert.equal(newPlayerArt(old,[]),false);
 assert.equal(newPlayerArt(old,old),false);
 assert.equal(playerArtKey([...old,...next]),playerArtKey([...next,...old,...next]));
});
test('verified album cover outranks inflated player thumbnails',()=>{
 assert.equal(preferCover(1000,'catalog',1600,'player'),true);
 assert.equal(preferCover(1600,'player',1000,'catalog'),false);
 assert.equal(preferCover(120,'catalog',600,'player'),false);
 assert.equal(preferCover(1600,'catalog',1000,'catalog'),true);
 assert.equal(preferCover(120,'player',120,'windows'),true);
});

test('album cache is shared between tracks but not unrelated artists or missing albums',()=>{
 const a={artist:'Artist',album:' Album ',title:'one'};
 assert.equal(albumCacheKey(a),albumCacheKey({...a,title:'two',album:'album'}));
 assert.notEqual(albumCacheKey(a),albumCacheKey({...a,artist:'Other'}));
 assert.notEqual(albumCacheKey({...a,album:''}),albumCacheKey({...a,album:'',title:'two'}));
});
test('thumbnail URL leads and HD variants follow without duplicate sources',()=>{
 const url='https://lh3.googleusercontent.com/art=w60-h60';
 const list=previewCandidates([url,url,'https://untrusted.example/x']);
 assert.equal(list[0],url);
 assert.ok(list.includes('https://lh3.googleusercontent.com/art=s1600'));
 assert.equal(list.length,new Set(list).size);
});
test('decoded cache respects both count and byte limit',()=>{
 const cache=new Map();
 cachePut(cache,'a',{bytes:5},4,10);
 cachePut(cache,'b',{bytes:5},4,10);
 cachePut(cache,'c',{bytes:7},4,10);
 assert.deepEqual([...cache.keys()],['c']);
 cachePut(cache,'large',{bytes:11},4,10);
 assert.equal(cache.size,0);
});

test('preloaded next cover is used only for the matching title, artist and image family',()=>{
 const next={title:'Track',artist:'Artist',album:'Release',urls:['https://lh3.googleusercontent.com/cover=w60-h60']};
 assert.ok(queueTrackKey(next));
 assert.equal(queueMatch(next,{...next,urls:['https://lh3.googleusercontent.com/cover=s1600']}),true);
 assert.equal(queueMatch(next,{...next,artist:'Other'}),false);
 assert.equal(queueMatch(next,{...next,album:'Other release'}),false);
 assert.equal(queueMatch(next,{...next,urls:['https://lh3.googleusercontent.com/different=s1600']}),false);
});

test('embedded queue reader identifies only the item after a selected song',()=>{
 const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
 const cs=fs.readFileSync(path.join(__dirname,'../source/Sunny.cs'),'utf8');
 const start=cs.indexOf('ExecuteScriptAsync(@"',cs.indexOf('async void ReadArt'))+'ExecuteScriptAsync(@"'.length;
 const end=cs.indexOf(')()");',start);
 assert.ok(end>start);
 const script=cs.slice(start,end+3);
 const byline={textContent:'Artist',querySelectorAll:()=>[]};
 const item={hasAttribute:()=>false,getAttribute:()=>null,querySelector:selector=>selector==='img'?{src:'https://lh3.googleusercontent.com/cover=w60-h60'}:selector.includes('.song-title')?{textContent:'Next track'}:byline};
 const selected={...item,hasAttribute:name=>name==='selected'};
 const context={location:{origin:'https://music.youtube.com'},navigator:{mediaSession:{metadata:{title:'Current track',artist:'Artist',artwork:[]},playbackState:'playing'}},document:{querySelector:()=>null,querySelectorAll:()=>[selected,item]}};
 const meta=vm.runInNewContext(script,context);
 assert.equal(meta.next.title,'Next track');
 assert.equal(meta.next.artist,'Artist');
 context.document.querySelectorAll=()=>[item,item];
 assert.equal(vm.runInNewContext(script,context).next,null);
});


test('medium catalog artwork can be upgraded, but verified 1000px covers remain prioritized',()=>{
 assert.equal(preferCover(1600,'player',800,'catalog'),true);
 assert.equal(preferCover(800,'catalog',1600,'player'),false);
 assert.equal(preferCover(1200,'catalog',1600,'player'),true);
 assert.equal(shouldLookup({hasTrack:true,quality:800,elapsed:60000,verified:true}),true);
 const a=['https://lh3.googleusercontent.com/art=w60-h60'];
 assert.equal(require('../web/art-policy.js').samePlayerFamily(a,['https://lh3.googleusercontent.com/art=s1600']),true);
 assert.equal(require('../web/art-policy.js').samePlayerFamily(a,['https://lh3.googleusercontent.com/other=s1600']),false);
 const queued={title:'Track',artist:'Artist',urls:a};
 assert.equal(queueMatch(queued,{...queued,urls:[]}),false);
});
test('native player metadata does not attach the previous MediaSession artwork to a new bar title',()=>{
 const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
 const cs=fs.readFileSync(path.join(__dirname,'../source/Sunny.cs'),'utf8');
 const start=cs.indexOf('ExecuteScriptAsync(@"',cs.indexOf('async void ReadArt'))+'ExecuteScriptAsync(@"'.length;
 const end=cs.indexOf(')()");',start);
 const artist={href:'https://music.youtube.com/channel/artist',textContent:'New artist'};
 const album={href:'https://music.youtube.com/browse/MPRE123',textContent:'New album'};
 const art='https://lh3.googleusercontent.com/new=s60';
 const bar={querySelector:s=>s==='.title'?{textContent:'New track'}:s==='.byline'?{querySelectorAll:()=>[artist,album]}:{src:art}};
 const context={location:{origin:'https://music.youtube.com'},navigator:{mediaSession:{metadata:{title:'Old song',artist:'Old artist',artwork:[{src:'https://lh3.googleusercontent.com/old=s60'}]},playbackState:'playing'}},document:{querySelector:s=>s==='ytmusic-player-bar'?bar:null,querySelectorAll:()=>[]}};
 const meta=vm.runInNewContext(cs.slice(start,end+3),context);
 assert.equal(meta.title,'New track');assert.equal(meta.artist,'New artist');assert.equal(meta.album,'New album');
 assert.deepEqual(Array.from(meta.urls),[art]);
});
