'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const P=require('../web/game-policy.js'),read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const steam={id:'temporary-steam-id',artId:'steam-key',source:'Steam',title:'Example 2'};
const epic={id:'temporary-epic-id',artId:'epic-key',source:'Epic',title:'Example 10'};
const local={id:'local-id',path:'C:\\Games\\Example.exe',source:'Local',title:'Alpha'};
test('library filters and sorts stable identities, deduplicating repeated discoveries',()=>{
 const games=[steam,epic,local,{...steam,id:'new-scan-id'}];
 assert.deepEqual(P.filter(games).map(g=>g.title),['Alpha','Example 2','Example 10']);
 assert.deepEqual(P.filter(games,{query:'example',platform:'Steam'}),[steam]);
 assert.deepEqual(P.filter(games,{favoritesOnly:true,favorites:[P.key(epic)]}),[epic]);
 assert.deepEqual(P.filter(games,{sort:'recent',recent:{[P.key(epic)]:100,[P.key(steam)]:20}}),[epic,steam,local]);
 assert.equal(P.key({...steam,id:'new-scan-id'}),P.key(steam));
});
test('selection remains attached to a stable game on refresh and falls back safely when filtered',()=>{
 const fresh={...steam,id:'new-scan'};
 assert.equal(P.select([epic,fresh],P.key(steam)),fresh);
 assert.equal(P.select([epic],P.key(steam)),epic);
 assert.equal(P.select([],P.key(steam)),null);
});
test('recent launches retain bounded valid timestamps',()=>{
 assert.deepEqual(P.markRecent({a:1,b:2,c:'invalid'},'a',3,2),{a:3,b:2});
});
test('game card selection is separate from launch and cover work is resource bounded',()=>{
 const ui=read('web/ui.js'),html=read('web/index.html');
 assert.ok(html.indexOf('/game-policy.js')<html.indexOf('/ui.js'));
 assert.match(ui,/select\.onclick=\(\)=>\{toggleGameControls\(false\);selectGame\(g\)\}/);
 assert.match(ui,/play\.onclick=\(\)=>\{selectGame\(g\);launchGame\(g\)\}/);
 assert.match(ui,/activeCovers<3/);
 assert.match(ui,/await tryGameImage\(job,url\)/);
 assert.match(ui,/if\(result\.cancelled\|\|result\.ok===false\)return/);
 assert.match(read('source/Sunny.cs'),/Send\(id,new\{ok=false,cancelled=true\}\)/);
 assert.match(read('web/games.css'),/\.gameFeatureVisual/);
});

test('most played sorts measured hours ahead of unknown, including zero',()=>{
 const bnet={id:'bnet',artId:'bnet-key',source:'Battle.net',title:'Call of Duty'};
 const games=[epic,bnet,{...steam,playMinutes:0},{...local,playMinutes:1234}];
 assert.deepEqual(P.filter(games,{sort:'playtime'}).map(g=>g.id),[local.id,steam.id,bnet.id,epic.id]);
 assert.deepEqual(P.filter(games,{platform:'Battle.net'}),[bnet]);
 assert.equal(P.playtimeLabel({...steam,playMinutes:60}),'1 h');
 assert.equal(P.playtimeLabel({...steam,playMinutes:0}),'0 min');
 assert.equal(P.playtimeLabel(bnet),'');
});
test('modded game shortcuts keep their native arguments and survive refresh',()=>{
 const source=read('source/Sunny.cs'),ui=read('web/ui.js');
 assert.match(source,/DereferenceLinks=false/);
 assert.match(source,/local-games\.json/);
 assert.match(source,/LoadLocalGames\(\);/);
 assert.match(source,/SaveLocalGames\(\)/);
 assert.match(source,/UseShellExecute=path\.EndsWith\("\.lnk"/);
 assert.match(ui,/api\('localgames'\)/);
});

test('non-Steam cover fallback and hover art remain optional and bounded',()=>{
 const ui=read('web/ui.js'),html=read('web/index.html'),css=read('web/games.css');
 assert.match(ui,/api\('artfallback'/);
 assert.match(ui,/safeGameArt\(g.publisherArt\?\.cover\)/);
 assert.match(ui,/coverRemote\//);
 assert.match(ui,/artCatalogCache.size>180/);
 assert.match(ui,/setTimeout\(runGameHover,0\)/);
 assert.match(ui,/hoverToken/);
 assert.match(ui,/hoverBusy/);
 assert.match(ui,/naturalWidth\/img.naturalHeight>=1.4/);
 assert.match(html,/id="gameHoverArt"/);
 assert.match(html,/https:\/\/images.gog-statics.com/);
 assert.match(html,/https:\/\/upload.wikimedia.org/);
 assert.match(css,/#gameHoverBackdrop.visible/);
 assert.match(css,/prefers-reduced-motion:reduce/);
});
test('dashboard boots and navigation works before and after hover state initializes',()=>{
 const {boot}=require('./startup-smoke.cjs');
 for(const compact of [false,true])assert.equal(boot(read('web/ui.js'),read('web/index.html'),P,compact),true);
});

test('hover renders loaded art immediately even offline; online hero replaces it; navigation clears it',async()=>{
 const {boot}=require('./startup-smoke.cjs');
 const {context,ids,element,games,settings}=boot(read('web/ui.js'),read('web/index.html'),P,false,true);
 const card=element();card.isConnected=true;card.classList.add('loaded');
 const loaded={g:{title:'Example',steamId:'123',publisherArt:{hero:{url:'https://images.gog-statics.com/hero.jpg',source:'GOG'}}},card,img:{src:'blob:local-cover',naturalWidth:400}};
 games.onclick();
 ids.get('gameLayout').onclick(); // grid retains the optional low-resolution preview
 ids.get('onlineArt').checked=false;
 context.queueGameHover(loaded);
 assert.equal(ids.get('gameHoverBackdrop').classList.contains('visible'),true);
 assert.equal(ids.get('gameHoverImage').src,'blob:local-cover');
 context.clearGameHover();
 ids.get('onlineArt').checked=true;
 context.Image=class{decode(){return Promise.resolve()} get naturalWidth(){return 1920} get naturalHeight(){return 1080}};
 context.queueGameHover(loaded);
 await context.runGameHover();
 assert.equal(ids.get('gameHoverImage').src,'https://images.gog-statics.com/hero.jpg');
 assert.equal(ids.get('gameHoverBackdrop').classList.contains('poster-preview'),false);
 settings.onclick();
 assert.equal(ids.get('gameHoverBackdrop').classList.contains('visible'),false);
});
test('hover layer follows EVA background outside the scrollable game section',()=>{
 const html=read('web/index.html'),css=read('web/games.css');
 assert.ok(html.indexOf('id="evaAmbient"')<html.indexOf('id="gameHoverBackdrop"'));
 assert.ok(html.indexOf('id="gameHoverBackdrop"')<html.indexOf('<main>'));
 assert.match(css,/body:has\(#Games:not\(\[hidden\]\)\) #gameHoverBackdrop.visible/);
 assert.match(css,/position:fixed;inset:0;z-index:-1;pointer-events:none/);
});

test('community mod artwork passes the browser and native source allowlists',()=>{
 const html=read('web/index.html'),ui=read('web/ui.js'),native=read('source/Sunny.cs');
 assert.match(html,/https:\/\/images.launchbox-app.com/);
 assert.match(ui,/['"]images.launchbox-app.com['"]/);
 assert.match(native,/"gamesdb.launchbox-app.com"/);
});

test('cinema is default, selected artwork survives hover exit, and grid can be restored',async()=>{
 const vm=require('node:vm'),{boot}=require('./startup-smoke.cjs');
 const {context,ids,element,games,settings}=boot(read('web/ui.js'),read('web/index.html'),P,false,true);
 assert.equal(ids.get('Games').dataset.layout,'cinema');
 games.onclick();
 ids.get('onlineArt').checked=true;
 const makeJob=title=>{const card=element();card.isConnected=true;card.classList.add('loaded');return {card,g:{title},img:{src:'blob:'+title,naturalWidth:500},heroArt:{url:'https://images.gog-statics.com/'+title+'.jpg',source:'GOG',width:1920,height:1080}}};
 context.testSelection=makeJob('Selected');context.testHover=makeJob('Hovered');
 vm.runInContext('selectedJob=testSelection;restoreGameScene()',context);
 assert.equal(ids.get('gameHoverImage').src,'https://images.gog-statics.com/Selected.jpg');
 context.queueGameHover(context.testHover);
 assert.equal(ids.get('gameHoverImage').src,'https://images.gog-statics.com/Hovered.jpg');
 context.restoreGameScene();
 assert.equal(ids.get('gameHoverImage').src,'https://images.gog-statics.com/Selected.jpg');
 ids.get('gameLayout').onclick();
 assert.equal(ids.get('Games').dataset.layout,'grid');
 assert.equal(ids.get('gameHoverBackdrop').classList.contains('visible'),false);
 assert.equal(ids.get('gamePrev').hidden,true);
 ids.get('gameLayout').onclick();
 assert.equal(ids.get('Games').dataset.layout,'cinema');
 assert.equal(ids.get('gameHoverImage').src,'https://images.gog-statics.com/Selected.jpg');
 settings.onclick();
 assert.equal(ids.get('gameHoverBackdrop').classList.contains('visible'),false);
 games.onclick();
 vm.runInContext('window.sunnyRestoreGameScene()',context);
 assert.equal(ids.get('gameHoverBackdrop').classList.contains('visible'),true);
});
test('cinematic layout uses a transparent hero and horizontal lazy-loaded shelf',()=>{
 const css=read('web/games.css'),html=read('web/index.html');
 assert.match(html,/id="Games" data-layout="cinema"/);
 assert.match(css,/data-layout="cinema"[^{}]*#gameList\s*\{[^}]*overflow-x:auto/);
 assert.match(css,/data-layout="cinema"[^{}]*\.gameFeature:not\(\[hidden\]\)[^{}]*\{[^}]*background:none/);
 assert.match(css,/data-layout="cinema"[^{}]*\.gameFeatureVisual\{display:none/);
});

test('cinema has expandable search, hidden options, and explicit double-click launch',()=>{
 const vm=require('node:vm'),{boot}=require('./startup-smoke.cjs');
 const {context,ids,games}=boot(read('web/ui.js'),read('web/index.html'),P,false,true);
 games.onclick();
 assert.equal(ids.get('gameSearchDock').classList.contains('search-open'),false);
 ids.get('gameSearchToggle').onclick();
 assert.equal(ids.get('gameSearchDock').classList.contains('search-open'),true);
 ids.get('gameSearchToggle').onclick();
 assert.equal(ids.get('gameSearchDock').classList.contains('search-open'),false);
 context.testGame={...steam,title:'Test game'};
 vm.runInContext('added=[testGame];renderGames();window.launches=[];launchGame=(g,gesture)=>launches.push([g.title,gesture])',context);
 const card=ids.get('gameList').children[0],select=card.coverJob.select;
 select.onclick();
 assert.equal(context.launches.length,0);
 select.events.dblclick({preventDefault(){}});
 assert.equal(context.launches.length,1);assert.equal(context.launches[0][0],'Test game');assert.equal(context.launches[0][1],true);
 select.events.keydown({key:'Enter',preventDefault(){}});
 assert.equal(context.launches.length,2);
 card.events.contextmenu({preventDefault(){},stopPropagation(){}});
 assert.equal(ids.get('Games').classList.contains('library-menu-open'),true);
 ids.get('gameMenuClose').onclick();
 assert.equal(ids.get('Games').classList.contains('library-menu-open'),false);
});
test('cinema uses uniform-height portrait tiles, does not show a featured panel or game buttons by default',()=>{
 const css=read('web/games.css'),html=read('web/index.html');
 assert.match(css,/#Games\[data-layout="cinema"\] #gameControlPanel\{display:none\}/);
 assert.match(css,/data-layout="cinema"[^{}]*\.gameCard \.poster\{aspect-ratio:auto;height:var\(--cover-height\)/);
 assert.match(css,/data-layout="cinema"[^{}]*\.gameCard \.gameFoot\{display:none/);
 assert.match(html,/id="gameSearchToggle"[^>]*aria-expanded="false"/);
});

test('cinema prefers true 1080p-or-better hero images without stretching',()=>{
 const ui=read('web/ui.js'),css=read('web/games.css');
 assert.match(ui,/naturalWidth\/1920,img.naturalHeight\/1080/);
 assert.match(ui,/library_hero_2x.jpg/);
 assert.match(css,/#gameHoverImage\{width:100%;height:100%;object-fit:cover;object-position:center/);
});

test('wheel scrolls cinema horizontally from background and shelf, respects wheel units and other pages',()=>{
 const {boot}=require('./startup-smoke.cjs');
 const {context,ids,games,settings,element}=boot(read('web/ui.js'),read('web/index.html'),P,false,true);
 games.onclick();
 const shelf=ids.get('gameList');shelf.scrollWidth=4000;shelf.clientWidth=1000;shelf.scrollLeft=0;
 function wheel(deltaY,deltaMode=0,deltaX=0,target=element(),ctrlKey=false){
  let prevented=false;
  context.handleGameWheel({deltaX,deltaY,deltaMode,target,ctrlKey,preventDefault(){prevented=true}});
  return prevented;
 }
 assert.equal(wheel(100),true);assert.equal(shelf.scrollLeft,100);
 assert.equal(wheel(3,1,0,shelf),true);assert.equal(shelf.scrollLeft,220);
 assert.equal(wheel(0,0,-50),true);assert.equal(shelf.scrollLeft,170);
 assert.equal(wheel(-1000),true);assert.equal(shelf.scrollLeft,0);
 assert.equal(wheel(9,2),true);assert.equal(shelf.scrollLeft,3000);
 assert.equal(wheel(50,0,0,ids.get('gameSearchDock')),false);
 assert.equal(wheel(50,0,0,element(),true),false);
 ids.get('Games').classList.add('library-menu-open');
 assert.equal(wheel(50,0,0,ids.get('gameControlPanel')),false);
 ids.get('gameLayout').onclick();assert.equal(wheel(-100),false);
 ids.get('gameLayout').onclick();settings.onclick();assert.equal(wheel(-100),false);
 assert.equal(shelf.scrollLeft,3000);
});
test('cinema fits full native portrait tiles without letterboxing and never stretches a blurry poster into wallpaper',()=>{
 const {boot}=require('./startup-smoke.cjs');
 const {context,ids,games,element}=boot(read('web/ui.js'),read('web/index.html'),P,false,true);
 games.onclick();ids.get('onlineArt').checked=false;
 const card=element();card.classList.add('loaded');
 context.queueGameHover({card,g:{title:'Example'},img:{src:'blob:small',naturalWidth:400}});
 assert.equal(ids.get('gameHoverBackdrop').classList.contains('visible'),false);
 assert.match(read('web/games.css'),/data-layout="cinema"[^{}]*img\{object-fit:contain/);
 assert.match(read('web/games.css'),/scroll-snap-type:none;scrollbar-width:none/);
});

test('missing landscape searches exact matching alternative Steam artwork before licensed concept art',async()=>{
 const vm=require('node:vm'),{boot}=require('./startup-smoke.cjs');
 const {context,ids,games,element}=boot(read('web/ui.js'),read('web/index.html'),P,false,true);
 games.onclick();ids.get('onlineArt').checked=true;
 const card=element();card.classList.add('loaded');
 context.job={card,g:{title:'Example'},img:{src:'blob:small',naturalWidth:400}};
 vm.runInContext(`window.calls=[];api=async(key,data)=>{
 calls.push([key,data.kind]);
 if(key==='artsearch')return {items:[{title:'Example 2',steamId:'999'}]};
 return data.kind==='concept'?{heroes:[{url:'https://upload.wikimedia.org/concept.jpg',source:'Concept art · CC BY-SA 4.0',artist:'Example Artist',page:'https://commons.wikimedia.org/wiki/File:Concept.jpg'}]}:{covers:[],heroes:[]};
 };window.Image=class{decode(){return Promise.resolve()}get naturalWidth(){return 2560}get naturalHeight(){return 1440}};selectedJob=job;queueGameHover(job,true)`,context);
 await context.runGameHover();
 assert.equal(ids.get('gameHoverImage').src,'https://upload.wikimedia.org/concept.jpg');
 assert.equal(ids.get('gameHoverBackdrop').classList.contains('poster-preview'),false);
 assert.equal(ids.get('gameHeroSource').hidden,false);
 assert.match(ids.get('gameHeroSource').textContent,/Example Artist/);
 assert.ok(context.calls.some(c=>c[0]==='artsearch'));
 assert.ok(context.calls.some(c=>c[1]==='concept'));
});

test('nearby hero preloading retains decoded art, displays on hover without another decode, and caps memory',async()=>{
 const vm=require('node:vm'),{boot}=require('./startup-smoke.cjs');
 const {context,ids,games,element,settings}=boot(read('web/ui.js'),read('web/index.html'),P,false,true);
 games.onclick();ids.get('onlineArt').checked=true;
 let decodes=0;
 context.Image=class{decode(){decodes++;return Promise.resolve()}get naturalWidth(){return 2560}get naturalHeight(){return 1440}};
 const job={card:element(),g:{title:'Warm game',steamId:'123'}};
 context.warmGameHero(job);await job.warmTask;
 assert.equal(decodes,1);assert.equal(job.heroArt.width,2560);
 assert.equal(ids.get('gameHoverBackdrop').classList.contains('visible'),false);
 context.queueGameHover(job);assert.equal(ids.get('gameHoverImage').src,job.heroArt.url);assert.equal(decodes,1);
 for(let i=0;i<12;i++)context.rememberWarm({card:element()},new context.Image());
 assert.ok(vm.runInContext('warmPixels<=MAX_WARM_PIXELS&&warmHeroes.size<=MAX_WARM_HEROES',context));
 let release;context.setTimeout=(fn,ms)=>{if(ms===12000)release=fn;return 1};
 settings.onclick();assert.ok(vm.runInContext('warmHeroes.size',context)>0);assert.equal(typeof release,'function');
 release();assert.equal(vm.runInContext('warmHeroes.size',context),0);
 games.onclick();context.rememberWarm({card:element()},new context.Image());
 context.dispatchEvent=()=>{};context.sunnyHostCovered(true);assert.equal(vm.runInContext('warmHeroes.size',context),0);
});
test('wide backgrounds use a sharp complete foreground and only fill the unused margins',()=>{
 const {boot}=require('./startup-smoke.cjs');
 const {context,ids,games}=boot(read('web/ui.js'),read('web/index.html'),P,false,true);
 games.onclick();context.showGameHero({url:'https://images.gog-statics.com/hero.jpg',source:'GOG',width:3840,height:1240});
 assert.equal(ids.get('gameHoverBackdrop').classList.contains('hero-fit'),true);
 context.showGameHero({url:'https://images.gog-statics.com/hero.jpg',source:'GOG',width:1920,height:1080});
 assert.equal(ids.get('gameHoverBackdrop').classList.contains('hero-fit'),false);
 assert.match(read('web/games.css'),/hero-fit:not\(\.poster-preview\) #gameHoverImage\{position:relative;object-fit:contain/);
});

test('cinema keeps the hovered game instead of reverting to saved Fallout on pointer leave',()=>{
 const vm=require('node:vm'),{boot}=require('./startup-smoke.cjs');
 const {context,ids,games}=boot(read('web/ui.js'),read('web/index.html'),P,false,true);
 games.onclick();ids.get('gamePlatform').value='all';
 context.fallout={id:'fallout',title:'Fallout',source:'Steam'};
 context.other={id:'other',title:'Other',source:'Steam'};
 vm.runInContext('added=[fallout,other];renderGames();selectGame(fallout)',context);
 const cards=ids.get('gameList').children;
 const selected=cards.find(c=>c.coverJob.g.title==='Fallout'),next=cards.find(c=>c.coverJob.g.title==='Other');
 selected.coverJob.heroArt={url:'https://images.gog-statics.com/fallout.jpg',source:'GOG',width:1920,height:1080};
 next.coverJob.heroArt={url:'https://images.gog-statics.com/other.jpg',source:'GOG',width:1920,height:1080};
 for(const card of [selected,next]){card.coverJob.portraitCover=true;card.coverJob.status='done';context.syncCoverVisibility(card.coverJob)}
 next.events.pointerenter();next.events.pointerleave();
 assert.equal(ids.get('gameHoverImage').src,next.coverJob.heroArt.url);
 assert.equal(next.classList.contains('scene-active'),true);
 assert.equal(selected.classList.contains('scene-active'),false);
 assert.equal(ids.get('gameFocusCaption').textContent,'Other');
 context.clearGameHover();context.sunnyRestoreGameScene();
 assert.equal(ids.get('gameHoverImage').src,next.coverJob.heroArt.url);
});
test('local Steam hero is used before online fallbacks and 25 title prefetch has bounded pixels',async()=>{
 const vm=require('node:vm'),{boot}=require('./startup-smoke.cjs');
 const {context,ids,games,element}=boot(read('web/ui.js'),read('web/index.html'),P,false,true);
 games.onclick();ids.get('onlineArt').checked=true;
 context.job={card:element(),g:{id:'local-steam',title:'Example',steamId:'123'}};
 vm.runInContext(`window.calls=[];api=async(key,data)=>{calls.push([key,data.kind]);return {art:'data:image/jpeg;base64,/9j/AA=='}};window.Image=class{decode(){return Promise.resolve()}get naturalWidth(){return 1920}get naturalHeight(){return 1080}};queueGameHover(job)`,context);
 await context.runGameHover();
 assert.equal(ids.get('gameHoverImage').src,'data:image/jpeg;base64,/9j/AA==');
 assert.equal(context.calls.length,1);
 assert.equal(vm.runInContext('MAX_WARM_HEROES',context),25);
 assert.match(read('web/ui.js'),/nearby.slice\(0,25\)/);
});

test('cinema removes gameplay screenshot fallbacks and uses a transparent lower shelf',()=>{
 const ui=read('web/ui.js'),css=read('web/games.css');
 assert.doesNotMatch(ui,/kind:'screenshots'/);
 assert.doesNotMatch(read('app/sunny.py'),/steam_screens/);
 assert.match(css,/padding-bottom:clamp\(46px,5.8vh,66px\)/);
 assert.match(css,/border:1px solid transparent;border-radius:0;background:transparent;/);
 assert.match(css,/backdrop-filter:none;box-shadow:none;/);
 assert.doesNotMatch(ui,/tileFill/);
 const {boot}=require('./startup-smoke.cjs');
 const {context}=boot(ui,read('web/index.html'),P,false,true);
 assert.equal(context.safeHeroArt({url:'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/123/ss_aabb.jpg',source:'Steam'}),false);
 assert.equal(context.safeHeroArt({url:'https://images.gog-statics.com/hero.jpg',source:'GOG'}),true);
});

test('cinema hides confirmed missing or landscape covers but grid retains launchable games',()=>{
 const {boot}=require('./startup-smoke.cjs');
 const {context,ids,element,games}=boot(read('web/ui.js'),read('web/index.html'),P,false,true);
 games.onclick();
 const missing={card:element(),select:element(),status:'done',filterMatch:true,portraitCover:false};
 const pending={card:element(),select:element(),status:'loading',filterMatch:true,portraitCover:false};
 const ready={card:element(),select:element(),status:'done',filterMatch:true,portraitCover:true};
 assert.equal(context.isPortraitCover({naturalWidth:600,naturalHeight:900}),true);
 assert.equal(context.isPortraitCover({naturalWidth:616,naturalHeight:353}),false);
 assert.equal(context.isPortraitCover({naturalWidth:128,naturalHeight:192}),false);
 for(const job of [missing,pending,ready])context.syncCoverVisibility(job);
 assert.equal(missing.card.hidden,true);
 assert.equal(pending.card.hidden,false);
 assert.equal(ready.card.hidden,false);
 ids.get('gameLayout').onclick();context.syncCoverVisibility(missing);
 assert.equal(missing.card.hidden,false);
});
test('portrait sizing follows native aspect ratio and motion respects reduced-motion preference',()=>{
 const css=read('web/games.css'),ui=read('web/ui.js');
 assert.match(css,/flex:0 0 calc\(var\(--cover-height\) \* var\(--tile-ratio,.6667\)\)/);
 assert.match(css,/gap:clamp\(9px,.7vw,13px\)/);
 assert.match(css,/animation:sunny-cover-in .18s/);
 assert.match(css,/scene-active .poster\{transform:translateY\(-4px\) scale\(1.025\)/);
 assert.match(css,/prefers-reduced-motion:reduce[^}]*animation:none/);
 assert.doesNotMatch(ui,/attempt\(steamArtwork\([^)]*'header.jpg'/);
});




test('accent, punctuation, title word order and initialisms improve library search',()=>{
 assert.equal(P.matchesQuery('Call of Duty®: Modern Warfare III','COD'),true);
 assert.equal(P.matchesQuery('Tale of Two Wastelands','TTW'),true);
 assert.equal(P.matchesQuery('Fallout: New Vegas','vegas fallout'),true);
 assert.equal(P.matchesQuery('Pokémon™','pokemon'),true);
 assert.equal(P.matchesQuery('Fallout','COD'),false);
 assert.equal(P.portraitQuality(300,450),.5);
 assert.equal(P.portraitQuality(600,900),1);
});
test('local low-resolution Steam cover upgrades only after a better portrait decodes',async()=>{
 const {boot}=require('./startup-smoke.cjs');
 const {context,ids,games,element}=boot(read('web/ui.js'),read('web/index.html'),P,false,true);
 games.onclick();ids.get('onlineArt').checked=true;
 const job={card:element(),img:{src:'local',naturalWidth:300,naturalHeight:450}};
 let width=600,height=900,painted=0,requests=0;
 context.Image=class{decode(){return Promise.resolve()}get naturalWidth(){return width}get naturalHeight(){return height}};
 context.tryGameImage=async(job,url)=>{requests++;job.img.src=url;return true};
 height=300;
 assert.equal(await context.upgradeSteamPortrait(job,'123',()=>painted++),false);
 assert.equal(job.img.src,'local');assert.equal(requests,0);
 height=900;
 assert.equal(await context.upgradeSteamPortrait(job,'123',()=>painted++),true);
 assert.equal(painted,1);assert.equal(requests,1);assert.match(job.img.src,/library_600x900/);
 ids.get('onlineArt').checked=false;
 assert.equal(await context.upgradeSteamPortrait(job,'123',()=>painted++),false);
 assert.equal(requests,1);
});
test('controller browsing remembers selection and restores matching scene; warm work respects current batch',()=>{
 const vm=require('node:vm'),{boot}=require('./startup-smoke.cjs');
 const {context,ids,games,storage}=boot(read('web/ui.js'),read('web/index.html'),P,false,true);
 games.onclick();ids.get('gamePlatform').value='all';ids.get('onlineArt').checked=true;
 context.a={id:'a',title:'Alpha',source:'Steam'};context.b={id:'b',title:'Bravo',source:'Steam'};
 vm.runInContext('added=[a,b];renderGames()',context);
 const jobs=ids.get('gameList').children.map(c=>c.coverJob);
 for(const job of jobs){job.portraitCover=true;job.status='done';job.heroArt={url:'https://images.gog-statics.com/'+job.g.id+'.jpg',source:'GOG',width:1920,height:1080};context.syncCoverVisibility(job)}
 context.selectGame(context.a);
 assert.equal(context.sunnyControllerGame('right'),true);
 assert.equal(JSON.parse(storage.get('selectedGame')),P.key(context.b));
 assert.equal(ids.get('gameFocusCaption').textContent,'Bravo');
 context.clearGameHover();context.sunnyRestoreGameScene();
 assert.equal(ids.get('gameHoverImage').src,jobs.find(j=>j.g.id==='b').heroArt.url);
 context.jobA=jobs.find(j=>j.g.id==='a');context.jobB=jobs.find(j=>j.g.id==='b');
 vm.runInContext('warmBatch=new Set([jobB])',context);
 assert.equal(context.canContinueWarm(context.jobA),false);
 assert.equal(context.canContinueWarm(context.jobB),true);
});
