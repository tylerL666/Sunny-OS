'use strict';
(()=>{
 const gallery=$('evaGallery'), mode=$('evaMode'), intensity=$('evaIntensity'),glass=$('glassMode'),
 rotate=$('rotateArt'),group=$('artSet'),seconds=$('artSeconds'),viewer=$('artViewer'),
 hosts=[$('heroArt'),$('evaAmbient')], options=Array.from(gallery.options).slice(1);
 const skies=['glacial','violet','crimson','command','matrix','third'];
 const pilots={rei:'rei',unit01:'shinji',unit02:'asuka',unit05:'mari',unit06:'kaworu',unit08:'mari'};
 const themes={rei:'moon',unit02:'unit02',unit03:'crosses',unit05:'moon',unit06:'moon',unit08:'unit02',unit09:'crosses',nerv:'crosses',mass:'crosses',wille:'moon'};
 const key=()=> 'eva:'+magiTheme.value+':'+mode.value;
 const file=id=>'/eva/'+id+(skies.includes(id)||id.startsWith('wide-')?'.png':/^(newtype-|scene-|pilot-|moon$|unit13$|unit02$|crosses$)/.test(id)?'.jpg':'.svg');
 const portrait=id=>/^(newtype|pilot)-/.test(id);
 const backdrop=id=>({ 'pilot-rei':'glacial','pilot-asuka':'crimson','pilot-mari':'matrix','pilot-shinji':'violet','pilot-kaworu':'third'})[id]||skies[Number(id.split('-')[1])%6];
 const quiet=()=>document.body.classList.contains('quiet');
 function restore(el,def){el.value=read(el.id,def);if(!el.value)el.value=def}
 restore(gallery,'auto');restore(mode,'combined');restore(glass,'on');restore(group,'curated');restore(seconds,'30');
 intensity.value=read('evaIntensity',70);
 rotate.checked=read('rotateArt',true);
 let generation=0,timer,active='',blob=null,url='',currentLabel='';
 const list=k=>options.filter(o=>o.dataset.set===k);
 function sequence(){
   if(group.value==='all')return options;
   if(group.value!=='curated')return list(group.value);
   const book=list('book'),wide=list('wide'),sun=list('sun'),out=[];
   const mix=wide.flatMap((o,i)=>sun[i]?[o,sun[i]]:[o]);
   mix.forEach((o,i)=>out.push(o,...book.slice(Math.floor(i*book.length/mix.length),Math.floor((i+1)*book.length/mix.length))));
   return out;
 }
 function schedule(){
   clearTimeout(timer);
   if(!rotate.checked||document.hidden||viewer.open||read('wall','rei')!=='rei'||blob)return;
   timer=setTimeout(()=>step(1),Number(seconds.value)*1000);
 }
 function choose(id){gallery.value=id;gallery.dispatchEvent(new Event('change'))}
 function step(dir){
   const items=sequence(),i=items.findIndex(o=>o.value===active);
   choose(items[i<0?(dir>0?0:items.length-1):(i+dir+items.length)%items.length].value);
 }
 const load=async src=>{const im=new Image();im.decoding='async';im.src=window.cloudArtworkSource?.(src)??(typeof window.claritySource==='function'?await window.claritySource(src):src);im.alt='';
   try{await im.decode()}catch(e){const fallback=window.cloudArtworkPreview?.(src)||src;if(im.getAttribute('src')===fallback)throw e;im.src=fallback;await im.decode()}return im};
 async function view(){if(url){const old=url;const resolved=window.cloudArtworkSource?.(old)??(window.claritySource?await window.claritySource(old):old);if(old!==url)return;$('artLarge').src=resolved;$('artName').textContent=currentLabel;$('artLarge').alt=currentLabel}}
 async function refresh(){
   clearTimeout(timer);
   const n=++generation;
   if(read('wall','rei')!=='rei'){
     hosts.forEach(h=>h.replaceChildren());if(blob)URL.revokeObjectURL(blob);
     blob=null;active=url='';if(sceneMode.value==='gallery')syncScene();return;
   }
   $('hero').style.setProperty('--wall','linear-gradient(125deg,var(--base),var(--surface))');
   let id=gallery.value,custom=null;
   if(id==='auto'){
     custom=await imageStore(key()).catch(()=>null);
     if(n!==generation)return;
     const t=magiTheme.value;
     id=mode.value==='pilot'&&pilots[t]?'pilot-'+pilots[t]:themes[t]||'unit13';
     if(!custom&&rotate.checked)id=sequence()[0].value;
   }
   const nextBlob=custom?URL.createObjectURL(custom):null,src=nextBlob||file(id),framed=!custom&&portrait(id);
   try{
     const [picture,sky]=await Promise.all([load(src),framed?load(file(backdrop(id))):null]);
     if(n!==generation){if(nextBlob)URL.revokeObjectURL(nextBlob);return}
     const old=blob;blob=nextBlob;active=custom?'':id;url=src;
     currentLabel=custom?'Imported artwork':options.find(o=>o.value===id)?.text||'EVA theme';
     if(viewer.open)view();if(sceneMode.value==='gallery')syncScene();
     hosts.forEach((host,i)=>{
       const layer=make('div','awakeLayer'),base=(sky||picture).cloneNode();
       base.className='awakeBase';layer.append(base);
       if(framed){
         const print=picture.cloneNode();print.className='awakePrint';layer.append(print);
       }
       if(id.startsWith('wide-'))layer.classList.add('panorama');
       const previous=Array.from(host.children);
       host.append(layer);
       if(previous.length&&!quiet()){
         const fade=layer.animate([{opacity:0},{opacity:1}],{duration:760,easing:'ease-in-out'});
         fade.onfinish=()=>previous.forEach(x=>x.remove());
       }else previous.forEach(x=>x.remove());
     });
     if(old)setTimeout(()=>URL.revokeObjectURL(old),1100);
   }catch(e){if(nextBlob)URL.revokeObjectURL(nextBlob);if(n===generation)toast('Artwork unavailable. Try another selection.')}
   if(n===generation)schedule();
 }
 let section='';
 for(const opt of options){
   const label=opt.parentElement.label;
   if(section!==label){section=label;$('galleryPreview').append(make('h4','',label))}
   const b=make('button'),im=make('img');b.type='button';im.loading='lazy';im.alt='';
   im.src=opt.dataset.set==='wide'?file(opt.value):opt.dataset.set==='sun'?'/eva/'+opt.value+'-thumb.jpg':file(opt.value).endsWith('.svg')?file(opt.value):'/eva/thumbs/'+opt.value+'.jpg';
   if(portrait(opt.value))im.className='portraitPreview';
   b.append(im,make('span','',opt.text));b.onclick=()=>choose(opt.value);$('galleryPreview').append(b);
 }
 gallery.onchange=()=>{save('evaGallery',gallery.value);save('wall','rei');setBanner('rei');refresh()};
 rotate.onchange=()=>{save('rotateArt',rotate.checked);if(rotate.checked)step(1);else schedule()};
 group.onchange=()=>{save('artSet',group.value);choose(sequence()[0].value)};
 seconds.onchange=()=>{save('artSeconds',seconds.value);schedule()};
 $('artNext').onclick=$('artForward').onclick=()=>step(1);$('artPrev').onclick=()=>step(-1);
 $('artView').onclick=()=>{if(!url)return toast('Select a gallery image first.');view();viewer.showModal();schedule()};
 $('artClose').onclick=()=>viewer.close();viewer.onclose=()=>{$('artLarge').removeAttribute('src');schedule()};
 viewer.onkeydown=e=>{if(e.key==='Escape')e.stopPropagation();if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();step(e.key==='ArrowLeft'?-1:1)}};
 mode.onchange=()=>{save('evaMode',mode.value);refresh()};
 intensity.oninput=()=>{save('evaIntensity',+intensity.value);hosts.forEach(h=>h.style.opacity=intensity.value/100)};
 glass.onchange=()=>{save('glassMode',glass.value);document.body.dataset.glass=glass.value};
 $('evaOfficial').onclick=()=>command('wallpapers',siteTheme());
 $('evaLoad').onclick=$('evaImport').onclick=()=>choosePhoto(key(),()=>{
   rotate.checked=false;save('rotateArt',false);choose('auto');toast('Artwork saved for this theme. Rotation paused.')
 });
 $('evaClear').onclick=()=>resetPhoto(key(),refresh);
 addEventListener('wallchange',refresh);document.addEventListener('visibilitychange',schedule);
 new MutationObserver(()=>{if(gallery.value==='auto')refresh()}).observe(document.body,{attributes:true,attributeFilter:['data-magi']});
  // The player owns its timer and shuffled deck. Dashboard preferences stay intact.
 const sceneMode=$('sceneMode'), sceneHost=$('sceneHost'), cinema=$('cinematic');
 restore(sceneMode,'shuffle');
 let bag=[],shown='',wanted='',timerId,revision=0,playing=false,identity='',pendingSong=false;
 const visible=()=>!document.hidden&&!$('Media').hidden&&!cinema.hidden;
 function draw(){
   if(!bag.length){
     bag=sequence().map(o=>o.value);
     for(let i=bag.length-1;i>0;i--){
       const j=Math.floor(Math.random()*(i+1));
       [bag[i],bag[j]]=[bag[j],bag[i]];
     }
     if(bag.length>1&&bag.at(-1)===shown)[bag[0],bag[bag.length-1]]=[bag.at(-1),bag[0]];
   }
   return bag.pop();
 }
 function clock(){
   clearTimeout(timerId);
   if(visible()&&playing&&sceneMode.value==='shuffle')timerId=setTimeout(()=>renderScene(draw()),15000);
 }
 async function renderScene(id){
   const token=++revision;
   wanted=id;clock();
   if(!id||sceneMode.value==='album'){
     sceneHost.replaceChildren();shown=wanted='';cinema.classList.remove('withScene');return;
   }
   if(id===shown)return;

   try{
     const img=await load(id.startsWith('blob:')?id:file(id));
     if(token!==revision||!visible())return;
     const layer=make('div','musicScene');
     // Fill the canvas with a soft wash from the same image. Keep the focused layer sharp.
     const wash=img.cloneNode();wash.className='sceneWash';layer.append(wash);
     const ratio=img.naturalWidth/img.naturalHeight;
     if(portrait(id)||ratio<1.15){
       layer.classList.add('verticalArt');
       layer.style.setProperty('--artRatio',String(Number.isFinite(ratio)?ratio:.75));
     }
     img.className='musicSky';layer.append(img);
     const previous=Array.from(sceneHost.children);
     if(previous.length>1)previous.slice(0,-1).forEach(el=>el.remove());
     sceneHost.append(layer);cinema.classList.add('withScene');shown=id;
     if(!quiet()){
       const fade=layer.animate([{opacity:0},{opacity:1}],{duration:950,easing:'ease-in-out'});
       fade.onfinish=()=>previous.forEach(el=>el.remove());
     }else previous.forEach(el=>el.remove());
   }catch(e){if(token===revision)wanted=shown}
 }
 function syncScene(){
   clearTimeout(timerId);
   const m=sceneMode.value;
   $('sceneNext').hidden=m==='album'||m==='gallery';
   if(!visible()){revision++;return}
   cinema.classList.toggle('scenePlaying',playing);
   if(m==='album')return renderScene('');
   if(m==='gallery')return renderScene(active||url);
   if(m==='song'&&pendingSong){pendingSong=false;return renderScene(draw())}
   renderScene(wanted||draw());
 }
 window.sunnyScene=t=>{
   const next=t?.title?JSON.stringify([t.title,t.artist||'']):'';
   const moving=!!t?.playing;
   if(next&&next!==identity){identity=next;pendingSong=true}
   if(moving!==playing||(sceneMode.value==='song'&&pendingSong&&visible())){
     playing=moving;syncScene();
   }
 };
 sceneMode.onchange=()=>{
   save('sceneMode',sceneMode.value);wanted='';bag=[];pendingSong=false;syncScene();
 };
 $('sceneNext').onclick=()=>{
   wanted=draw();pendingSong=false;
   if(!visible()){show('Media');$('cinema').click()}
   syncScene();
 };
 group.addEventListener('change',()=>{bag=[];wanted='';syncScene()});
 const observer=new MutationObserver(syncScene);
 for(const el of [cinema,$('Media')])observer.observe(el,{attributes:true,attributeFilter:['hidden']});
 document.addEventListener('visibilitychange',syncScene);
 addEventListener('qualitychange',e=>{
   const src=e.detail?.src;
   if(!src||src===url||(active&&portrait(active)&&src===file(backdrop(active))))refresh();
   if(!src||(wanted&&src===(wanted.startsWith('blob:')?wanted:file(wanted)))){shown='';syncScene()}
 });
 window.sunnyScene(track);syncScene();

 glass.onchange();intensity.oninput();refresh();
 const boot=$('bootMotion');boot.checked=read('bootMotion',true);boot.onchange=()=>save('bootMotion',boot.checked);
 function intro(){
   if(quiet())return;
   const panel=make('div','finalIntro dawn'),logo=document.querySelector('.brand svg').cloneNode(true);
   panel.setAttribute('aria-hidden','true');panel.append(logo,make('strong','','SUNNY OS'),make('small','','MAGI   /   AWAKENING'));
   document.body.append(panel);
   const finish=()=>{panel.remove();removeEventListener('keydown',finish,true)};
   panel.onclick=finish;addEventListener('keydown',finish,true);setTimeout(finish,2350);
 }
 $('tryIntro').onclick=()=>quiet()?toast('Enable motion to preview startup.'):intro();
 if(boot.checked)intro();
})();
