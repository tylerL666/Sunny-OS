'use strict';
(()=>{
 const theme=()=>Object.fromEntries(['base','surface','ice'].map(k=>[k,getComputedStyle(document.body).getPropertyValue('--'+k).trim()]));
 $('openDiscord').onclick=()=>command('discord',theme());
 const nexus=make('button','','Nexus');nexus.prepend(icon('Nexus'));nexus.setAttribute('aria-label','Nexus browser');nexus.onclick=()=>command('nexus',theme());document.querySelector('nav').append(nexus);
 const dock=make('div','impactDock'),label=make('button');
 dock.setAttribute('role','group');dock.setAttribute('aria-label','Music controls');
 label.onclick=()=>window.sunnyOpenNowPlaying?window.sunnyOpenNowPlaying():show('Media');
 label.className='dockTrack';
 const title=make('strong'),artist=make('small');label.append(title,artist);
 const controls=[['prev','Previous track'],['play','Play or pause'],['next','Next track']];
 dock.append(label);
 for(const [k,caption] of controls){
  const b=make('button');b.dataset.action=k;b.title=caption;b.setAttribute('aria-label',caption);b.append(icon(k));b.onclick=()=>control(k);dock.append(b)
 }
 document.body.append(dock);
 const update=()=>{
  const name=$('shortTitle').textContent,byline=$('shortArtist').textContent;
  title.textContent=name;artist.textContent=byline;label.title=name+' · '+byline;
  dock.hidden=!$('Media').hidden||!$('Overview').hidden||name==='Media center'||!!document.querySelector('.thirdMiniPanel:not([hidden])');
 };
 const observer=new MutationObserver(update);
 for(const el of [$('shortTitle'),$('shortArtist')])observer.observe(el,{childList:true,subtree:true});
 for(const el of [$('Media'),$('Overview')])observer.observe(el,{attributes:true,attributeFilter:['hidden']});
 // The optional mini player is created later in script order.
 addEventListener('DOMContentLoaded',()=>{const mini=document.querySelector('.thirdMiniPanel');if(mini)observer.observe(mini,{attributes:true,attributeFilter:['hidden']});update()});
 update();
})();
