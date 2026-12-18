'use strict';
(()=>{
 const ids=['rubyZoom','rubyX','rubyY'], defaults=[100,0,0], key='ruby:portrait55';
 const imgs=[document.querySelector('.rubyFace img'),document.querySelector('#pet img'),$('rubyPreview')];
 let url=null,version=0;
 function crop(){const [z,x,y]=ids.map(id=>Number($(id).value));for(const im of imgs){im.style.setProperty('--ruby-scale',z/100);im.style.setProperty('--ruby-x',x+'%');im.style.setProperty('--ruby-y',y+'%');}}
 for(let i=0;i<ids.length;i++){const el=$(ids[i]);el.value=read(ids[i],defaults[i]);el.oninput=()=>{save(ids[i],Number(el.value));crop()};}
 async function refresh(){const n=++version;try{const file=await imageStore(key);if(n!==version)return;const old=url;url=file?URL.createObjectURL(file):null;for(const im of imgs){im.src=url||'/ruby-head.png';im.classList.toggle('rubyCustom',!!url)}if(old)URL.revokeObjectURL(old);crop()}catch{toast('Could not load Ruby portrait.')}}
 $('rubyUpload').onclick=()=>choosePhoto(key,()=>{refresh();toast('Ruby portrait saved.')});
 $('rubyReset').onclick=()=>resetPhoto(key,()=>{ids.forEach((id,i)=>{$(id).value=defaults[i];save(id,defaults[i])});refresh()});
 $('openGallery55').onclick=()=>{document.querySelector('[data-page="Settings"]').click();requestAnimationFrame(()=>$('evaGallery').scrollIntoView({block:'center',behavior:document.body.classList.contains('quiet')?'auto':'smooth'}))};
 refresh();
})();
