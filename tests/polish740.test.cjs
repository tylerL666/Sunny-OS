'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const {boot}=require('./startup-smoke.cjs'),P=require('../web/game-policy.js');

test('art framing adapts to the actual monitor and blends only the unused edges',()=>{
 const {context,ids,games}=boot(read('web/ui.js'),read('web/index.html'),P,false,true);
 games.onclick();
 const backdrop=ids.get('gameHoverBackdrop'),values={};
 backdrop.style.setProperty=(k,v)=>values[k]=v;
 const art={url:'https://images.gog-statics.com/example.jpg',source:'GOG',width:3840,height:1600};
 context.innerWidth=1920;context.innerHeight=1080;
 context.showGameHero(art);
 assert.ok(backdrop.classList.contains('hero-fit'));
 assert.ok(backdrop.classList.contains('hero-wide'));
 assert.ok(parseFloat(values['--hero-edge'])>10);
 context.innerWidth=2400;context.innerHeight=1000;context.fitGameHero();
 assert.equal(backdrop.classList.contains('hero-fit'),false);
 assert.equal(values['--hero-fill'],'none');
 context.showGameHero({...art,width:1600,height:1080});
 assert.ok(backdrop.classList.contains('hero-fit'));
 assert.equal(backdrop.classList.contains('hero-wide'),false);
 assert.match(read('web/games.css'),/mask-image:linear-gradient\(180deg,transparent var\(--hero-edge\)/);
});

test('resonance remembers view, and opening the music dock jumps to Now Playing',()=>{
 const ids=new Map(),saved={},calls=[];
 function el(id){if(!ids.has(id))ids.set(id,{hidden:false,style:{},classList:{contains:()=>false,toggle(){},remove(){}},setAttribute(){},querySelectorAll:()=>[]});return ids.get(id)}
 const window={},ctx={window,$:el,read:(k,f)=>f,save:(k,v)=>saved[k]=v,document:{querySelector:()=>null,querySelectorAll:()=>[],body:el('body')},
  show:p=>calls.push(p),requestAnimationFrame:()=>1,scrollTo(){},addEventListener(){},api:async()=>({}),ResizeObserver:class{observe(){}},MutationObserver:class{observe(){}}};
 vm.runInNewContext(read('web/resonance.js'),ctx);
 window.resonance(true);assert.equal(el('cinematic').hidden,true);
 el('cinema').onclick();assert.equal(saved.musicView,'cinema');
 window.resonance(false);window.resonance(true);assert.equal(el('cinematic').hidden,false);
 el('musicHome').onclick();assert.equal(saved.musicView,'library');
 window.sunnyOpenNowPlaying();assert.deepEqual(calls,['Media']);assert.equal(saved.musicView,'cinema');
});

test('dashboard and embedded controller use the same tab order, reveal controls, and use fixed native actions',()=>{
 const js=read('web/controller.js'),cs=read('source/Sunny.cs');
 const a=js.match(/const tabs=\[(.*?)\]/)[1].replace(/'/g,'"'),b=cs.match(/string\[\] tabs=\{([^}]+)\}/)[1];
 assert.deepEqual(JSON.parse('['+a+']'),JSON.parse('['+b+']'));
 assert.match(js,/sunnyWakeControls\?\.\(\)/);
 assert.match(read('web/pulse.js'),/window.sunnyWakeControls=wake/);
});

test('media dock follows transport state and does not duplicate optional mini player',()=>{
 const dock=read('web/impact.js'),music=read('web/music.js');
 assert.match(dock,/b\.dataset\.action=k/);
 assert.match(dock,/thirdMiniPanel:not\(\[hidden\]\)/);
 assert.match(dock,/sunnyOpenNowPlaying/);
 assert.match(music,/querySelectorAll\('\[data-action=play\]'\)/);
 assert.match(music,/position:m\.position,length:m\.length/);
 assert.match(read('web/lyrics.js'),/manualUntil=performance\.now\(\)\+5000/);
});

test('pending covers stay out of keyboard navigation until a valid image is ready',()=>{
 const {context,element,games}=boot(read('web/ui.js'),read('web/index.html'),P,false,true);games.onclick();
 const job={card:element(),select:element(),portraitCover:false,status:'loading',filterMatch:true};
 context.syncCoverVisibility(job);assert.equal(job.select.tabIndex,-1);
 job.portraitCover=true;context.syncCoverVisibility(job);assert.equal(job.select.tabIndex,0);
 job.filterMatch=false;context.syncCoverVisibility(job);assert.equal(job.card.hidden,true);
});
