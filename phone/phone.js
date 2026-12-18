'use strict';
const $=id=>document.getElementById(id)
let token=localStorage.getItem('link')||'',timer,scene=Number(localStorage.getItem('scene'))||0
const backgrounds=['rei','asuka','unit']
function paint(){document.documentElement.style.setProperty('--scene','url(/'+backgrounds[scene]+'.jpg)')}
paint()
$('scene').onclick=()=>{scene=(scene+1)%3;localStorage.setItem('scene',scene);paint()}
function unpair(){token='';localStorage.removeItem('link');clearTimeout(timer);$('dash').hidden=true;$('pair').hidden=false;$('status').textContent='BETA 01'}
async function send(route,data={}){
 const ctrl=new AbortController(),t=setTimeout(()=>ctrl.abort(),4500)
 try{
  const r=await fetch('/'+route,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(data),signal:ctrl.signal,cache:'no-store'})
  if(r.status===401||r.status===410){unpair();throw Error('Session ended. Pair again on your PC.')}
  if(r.status===409)throw Error('Restart Phone Link on your PC for a new code.')
  if(r.status===403)throw Error('Check the pairing code.')
  if(r.status===429)throw Error('Wait a moment before tapping again.')
  if(!r.ok)throw Error('Request failed. Check SUNNY on your PC.')
  return await r.json()
 }finally{clearTimeout(t)}
}
function fail(e){$('error').textContent=e.message}
$('pairForm').onsubmit=async e=>{
 e.preventDefault()
 try{const data=await send('pair',{pin:$('pin').value});token=data.token;localStorage.setItem('link',token);$('pin').value='';$('error').textContent='';poll()}catch(err){fail(err)}
}
let polling=false
async function poll(){
 clearTimeout(timer)
 if(!token||polling||document.hidden)return
 polling=true;const old=token
 try{
  const d=await send('state')
  if(token!==old)return
  $('pair').hidden=true;$('dash').hidden=false;$('status').textContent='● ONLINE'
  $('title').textContent=d.title||'Ready to listen';$('artist').textContent=d.artist||'Open YouTube Music on your PC'
  $('playing').textContent=d.playing?'NOW PLAYING':'RESONANCE'
  $('playIcon').setAttribute('d',d.playing?'M7 5h3v14H7zM14 5h3v14h-3z':'M7 4v16l13-8Z')
  if($('cover').dataset.url!==d.cover){
   $('cover').hidden=true;$('cover').dataset.url=d.cover||''
   if(d.cover){$('cover').onload=()=>{$('cover').hidden=false};$('cover').src=d.cover}
   else $('cover').removeAttribute('src')
  }
  for(const k of ['cpu','gpu','temp','ram'])$(k).textContent=Number.isFinite(d[k])?Math.round(d[k])+(k==='temp'?'°C':'%'):'—'
  $('message').textContent=d.message||''
 }catch(e){if(token){$('status').textContent='RECONNECTING'}else fail(e)}
 finally{polling=false;if(token&&!document.hidden)timer=setTimeout(poll,1500)}
}
async function action(cmd,query){
 $('error').textContent=''
 try{await send('command',{cmd,query});if(cmd==='search')$('message').textContent='Request sent'}catch(e){fail(e)}
}
for(const b of document.querySelectorAll('[data-cmd]'))b.onclick=()=>action(b.dataset.cmd)
$('find').onsubmit=e=>{e.preventDefault();action('search',$('song').value.trim());$('song').blur()}
$('bye').onclick=async()=>{try{await send('disconnect');unpair()}catch(e){fail(e)}}
document.addEventListener('visibilitychange',poll);poll()
