'use strict';
(()=>{
 const el=id=>document.getElementById(id);
 const formatBytes=(n,partial=false)=>{
  if(!Number.isFinite(n)||n<0)return 'Unavailable';
  const units=['B','KiB','MiB','GiB','TiB'];
  let i=0;while(n>=1024&&i<units.length-1){n/=1024;i++}
  return (partial?'≥ ':'')+n.toFixed(i?1:0)+' '+units[i];
 };
 const elapsed=n=>Number.isFinite(n)?Math.floor(n/3600)+'h '+Math.floor(n%3600/60)+'m':'Unavailable';
 function rows(local,native){
  const size=o=>formatBytes(o?.bytes,o?.partial);
  return [
   ['Version',local?.version||'Unavailable'],
   ['Local service',local?'Responding':native?.workerAlive?'Running · no reply':'Unavailable'],
   ['WebView2',native?.webview||'Unavailable'],
   ['App runtime',local?(local.missing.length?'Files missing · '+local.missing.length:'Required files present'):'Unavailable'],
   ['Host memory',formatBytes(native?.hostBytes)],
   ['Service memory',native?.workerAlive?formatBytes(native.workerBytes):'Unavailable'],
   ['Uptime',elapsed(native?.uptimeSeconds)],
   ['Managed app files',size(local?.app)],
   ['Update scratch space',size(local?.scratch)],
   ['Free disk space',formatBytes(local?.free)],
   ['Publisher',local?.publisher||'Unavailable'],
   ['Rollback',local?.rollback||'Unavailable'],
   ['Unfinished update jobs',local?String(local.unfinished)+(local.scratch.partial?' (scan may be incomplete)':''):'Unavailable']
  ];
 }
 if(typeof module!=='undefined'&&module.exports){module.exports={formatBytes,elapsed,rows};return}
 if(!el('healthPanel'))return;
 let report='',running=false;
 el('healthCheck').onclick=async()=>{
  if(running)return;running=true;
  el('healthCheck').disabled=true;el('healthCopy').hidden=true;el('healthReport').hidden=true;
  el('healthResults').hidden=true;el('healthNote').hidden=true;el('healthStatus').textContent='Checking SunnyOS…';
  try{
   // Check the worker first. The native sample reflects any recovery that occurred.
   let local=null,native=null;
   try{local=await api('diagnostics')}catch{}
   try{native=await api('nativehealth')}catch{}
   if(!local&&!native){el('healthStatus').textContent='SunnyOS did not respond. Try again.';return}
   const values=rows(local,native),list=el('healthResults');list.replaceChildren();
   for(const [label,value] of values){
    const group=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');
    dt.textContent=label;dd.textContent=value;group.append(dt,dd);list.append(group);
   }
   report=['SunnyOS system health',...values.map(([k,v])=>k+': '+v),
    ...(local?.missing?.length?['Missing required files: '+local.missing.join(', ')]:[]),
    'Host and service memory exclude embedded WebView2 processes.'].join('\n');
   list.hidden=false;el('healthCopy').hidden=false;el('healthNote').hidden=false;
   el('healthStatus').textContent=local&&native?'Local check complete.':'Partial check complete. Try again if a service is unavailable.';
  }finally{running=false;el('healthCheck').disabled=false}
 };
 el('healthCopy').onclick=async()=>{
  if(!report)return;
  try{await navigator.clipboard.writeText(report);el('healthStatus').textContent='Report copied.'}
  catch{const field=el('healthReport');field.value=report;field.hidden=false;field.focus();field.select();el('healthStatus').textContent='Select and copy the report manually.'}
 };
})();
