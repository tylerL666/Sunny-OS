const test=require('node:test');
const assert=require('node:assert/strict');
const {createLookupGate,shouldLookup,newPlayerArt,playerArtKey,preferCover}=require('../web/art-policy.js');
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
