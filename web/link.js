'use strict';
(()=>{
const start=$('linkStart'),stop=$('linkStop'),ip=$('linkIP'),note=$('linkState'),qr=$('linkQR'),box=$('linkBox')
let on=false,session=0,timer,metrics={},message='',addressReady=false,addressPending=false
const request=data=>api('phonelink',data)
window.linkStats=d=>{metrics={cpu:d.cpu,gpu:d.gpu?.load,temp:d.gpu?.temp,ram:d.ram?.load}}
async function addresses(){
 if(addressPending)return;addressPending=true;
 try{
  const {ips}=await request({op:'addresses'})
  ip.replaceChildren(...ips.map(i=>new Option(i,i)))
  addressReady=true;start.disabled=!ips.length
  if(!ips.length)note.textContent='Connect to a private Wi-Fi or Ethernet network first.'
 }catch(e){note.textContent=e.message}finally{addressPending=false}
}
function close(msg){
 session++;on=false;window.phoneLinked=false;window.refreshTelemetry?.();window.sunnyMusicWake?.();clearTimeout(timer);start.disabled=false;stop.hidden=true;ip.disabled=false;box.hidden=true;note.textContent=msg
 $('linkPin').textContent='';qr.getContext('2d').clearRect(0,0,qr.width,qr.height)
}
async function sendState(n){
 if(n!==session||!on)return
 try{
  const cover=typeof shown==='string'&&/^https:\/\/(i\.ytimg\.com|lh[3-6]\.(googleusercontent|ggpht)\.com|[\w-]+\.mzstatic\.com)\//.test(shown)?shown.slice(0,2500):''
  const r=await request({op:'update',...metrics,title:track?.title||'',artist:track?.artist||'',playing:!!track?.playing,cover,message})
  if(n!==session)return
  if(!r.active)return close('Link closed or expired. Start again for a new code.')
  const changed=!!window.phoneLinked!==!!r.paired;
  window.phoneLinked=r.paired;if(changed){window.refreshTelemetry?.();window.sunnyMusicWake?.()}box.hidden=r.paired;note.textContent=r.paired?'Paired · remote access active':'Scan the code and enter the six digits within 5 minutes.'
 }catch(e){note.textContent=e.message}
 if(n===session)timer=setTimeout(()=>sendState(n),1000)
}
start.onclick=async()=>{
 start.disabled=true;ip.disabled=true;const n=++session
 try{
  const r=await request({op:'start',ip:ip.value})
  on=true;message='';stop.hidden=false;box.hidden=false
  $('linkUrl').textContent=r.url;$('linkPin').textContent=r.pin
  try{window.linkQRDraw(qr,r.url)}catch{qr.hidden=true}
  sendState(n)
 }catch(e){close(e.message)}
}
stop.onclick=async()=>{try{await request({op:'stop'});close('Off · remote disconnected')}catch(e){note.textContent=e.message}}
$('linkRefresh').onclick=()=>{if(!on)addresses()}
bridge?.addEventListener('message',async e=>{
 const {id,result}=e.data
 if(!on)return
 if(e.data.voice&&e.data.status&&message==='Searching…'&&!e.data.status.startsWith('Searching for ')){
  message=e.data.status.startsWith('Playing ')?'Playing your request':e.data.status.startsWith('Requested ')?'Requested · check playback':'Check the player or try a different title'
 }
 if(id!==-66||!result)return
 if(result.cmd==='search'){
  message='Searching…'
  try{const r=await api('linksearch',{query:result.query});if(!r.status)message='Check the music player'}catch(err){message=err.message}
 }else if(['prev','next','play','mute','up','down'].includes(result.cmd)){message='';control(result.cmd)}
})
if(bridge){
 const settings=$('Settings'),panel=start.closest('article');
 const maybeAddresses=()=>{if(!settings.hidden&&panel&&!panel.hidden&&!on&&!addressReady)addresses()};
 const watcher=new MutationObserver(maybeAddresses);
 watcher.observe(settings,{attributes:true,attributeFilter:['hidden']});if(panel)watcher.observe(panel,{attributes:true,attributeFilter:['hidden']});
 maybeAddresses();
}
})();

