'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {boot}=require('./startup-smoke.cjs'),P=require('../web/game-policy.js');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const start=()=>boot(read('web/ui.js'),read('web/index.html'),P,false,true);
test('cached full-frame game art crossfades briefly; missing next art never retains a stale backdrop',()=>{
 const {context,ids,games,element}=start();games.onclick();ids.get('onlineArt').checked=true;
 const old=ids.get('gamePreviousImage'),animations=[];
 old.animate=()=>{const a={cancelled:false,cancel(){this.cancelled=true}};animations.push(a);return a};
 const job=(name,ready=true)=>({card:element(),g:{title:name},heroComplete:ready,
  heroArt:ready?{url:'https://images.gog-statics.com/'+name+'.jpg',source:'GOG',width:1920,height:1080}:null});
 const one=job('one'),two=job('two'),three=job('three'),missing=job('missing',false);
 context.queueGameHover(one);assert.equal(old.hidden,true);
 context.queueGameHover(two);assert.equal(ids.get('gameHoverImage').src,two.heroArt.url);assert.equal(old.src,one.heroArt.url);assert.equal(old.hidden,false);
 context.queueGameHover(three);assert.equal(animations[0].cancelled,true);assert.equal(old.src,two.heroArt.url);
 animations[0].onfinish();assert.equal(old.hidden,false);
 context.queueGameHover(missing);assert.equal(old.hidden,true);assert.equal(ids.get('gameHoverBackdrop').classList.contains('visible'),false);
});
test('quiet motion uses immediate hero switching without an outgoing image',()=>{
 const {context,ids,games,element}=start();games.onclick();ids.get('onlineArt').checked=true;
 const old=ids.get('gamePreviousImage');let animations=0;old.animate=()=>{animations++;return {cancel(){}}};
 context.document.body.classList.add('quiet');
 const job=name=>({card:element(),g:{title:name},heroComplete:true,heroArt:{url:'https://images.gog-statics.com/'+name+'.jpg',source:'GOG',width:1920,height:1080}});
 context.queueGameHover(job('first'));context.queueGameHover(job('second'));
 assert.equal(animations,0);assert.equal(old.hidden,true);
 assert.match(ids.get('gameHoverImage').src,/second\.jpg$/);
});
test('wheel and scroll artwork synchronization is coalesced into one frame',()=>{
 const {context}=start();let callbacks=[],calls=0;
 context.requestAnimationFrame=fn=>{callbacks.push(fn);return callbacks.length};
 context.syncShelfScene=()=>{calls++};
 context.scheduleShelfScene();context.scheduleShelfScene();context.scheduleShelfScene();
 assert.equal(callbacks.length,1);callbacks.shift()();assert.equal(calls,1);
 context.scheduleShelfScene();assert.equal(callbacks.length,1);
});
test('only the previous and next game selection states change',()=>{
 const {context,ids,games}=start();games.onclick();
 context.first={id:'a',title:'A',source:'Steam'};context.second={id:'b',title:'B',source:'Steam'};context.third={id:'c',title:'C',source:'Steam'};
 vm.runInContext('added=[first,second,third];renderGames();selectGame(first)',context);
 const cards=ids.get('gameList').children,one=cards.find(c=>c.coverJob.g.id==='a'),two=cards.find(c=>c.coverJob.g.id==='b'),three=cards.find(c=>c.coverJob.g.id==='c');
 let touched=0;three.coverJob.select.setAttribute=()=>touched++;
 context.selectGame(context.second);
 assert.equal(one.classList.contains('selected'),false);assert.equal(two.classList.contains('selected'),true);assert.equal(touched,0);
});
test('page fades do not transform text and reduced motion explicitly disables outgoing art',()=>{
 const css=read('web/fluidity.css');
 assert.match(css,/@keyframes sunny-page-fade\{from\{opacity:\.9\}to\{opacity:1\}\}/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
 assert.match(css,/body\.quiet #gamePreviousImage/);
 assert.match(read('web/index.html'),/id="gamePreviousImage"/);
 assert.match(read('web/index.html'),/src="\/controller.js"/);
});
