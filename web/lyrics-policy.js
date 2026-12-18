'use strict';
((root)=>{
 function parseLrc(value){
   if(typeof value!=='string'||value.length>200000)return [];
   const offset=Number(value.match(/^\s*\[offset:([+-]?\d+)\]\s*$/mi)?.[1]||0)/1000;
   const lines=[];
   for(const line of value.split(/\r?\n/)){
     const tags=[...line.matchAll(/\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g)];
     if(!tags.length)continue;
     const text=line.slice(tags.at(-1).index+tags.at(-1)[0].length).trim().slice(0,1000);
     for(const tag of tags){
       if(Number(tag[2])>=60)continue;
       const time=Math.max(0,Number(tag[1])*60+Number(tag[2])+Number('0.'+(tag[3]||'0'))-offset);
       if(time<=21600)lines.push({time,text});
     }
     if(lines.length>2000)return [];
   }
   return lines.sort((a,b)=>a.time-b.time);
 }
 function currentLine(lines,position){
   let lo=0,hi=lines.length-1,result=-1;
   while(lo<=hi){const mid=(lo+hi)>>1;if(lines[mid].time<=position){result=mid;lo=mid+1}else hi=mid-1}
   return result;
 }
 function clean(x){return String(x||'').normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ')}
 function identity(t){
   return t?.title&&t.artist?JSON.stringify([clean(t.artist),clean(t.title),clean(t.album),Math.round(t.length||0)]):'';
 }
 function matches(t,r){
   return !!identity(t)&&clean(t.title)===clean(r?.trackName)&&clean(t.artist)===clean(r?.artistName)&&
     (!t.album||!r.albumName||clean(t.album)===clean(r.albumName))&&
     Number.isFinite(r.duration)&&Math.abs((t.length||0)-r.duration)<=2;
 }
 const api={parseLrc,currentLine,identity,matches};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.SunnyLyricsPolicy=api;
})(globalThis);
