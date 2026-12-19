'use strict';
((root)=>{
 function key(g){return 'game/'+(g.artId||g.path||g.source+g.title)}
 function minutes(g){return Number.isFinite(g.playMinutes)&&g.playMinutes>=0?g.playMinutes:-1}
 function playtimeLabel(g){const n=minutes(g);return n<0?'':n>=60?(n/60).toLocaleString(undefined,{maximumFractionDigits:1})+' h':n+' min'}
 function searchWords(value){
   return String(value||'').replace(/[®™]/g,'').normalize('NFKD').replace(/\p{M}/gu,'').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim().split(/\s+/).filter(Boolean)
 }
 function matchesQuery(title,query){
   const tokens=searchWords(query),words=searchWords(title),text=words.join(' ');
   if(!tokens.length)return !String(query||'').trim();
   if(tokens.every(token=>text.includes(token)))return true;
   // Recognize initialisms of contiguous title words (COD, TTW, etc.).
   if(tokens.length!==1||tokens[0].length<3||tokens[0].length>8)return false;
   const q=tokens[0],short=words.filter(w=>!['the','of','a','an','and','for','in','to'].includes(w));
   return [words,short].some(list=>list.some((_,i)=>list.slice(i,i+q.length).map(w=>w[0]).join('')===q))
 }
 function portraitQuality(width,height){return Math.min(width/600,height/900)}
 function filter(games,{query='',platform='all',favoritesOnly=false,favorites=[],sort='name',recent={}}={}){
   const term=String(query).trim().toLocaleLowerCase(), liked=new Set(favorites);
   const unique=new Map();
   for(const g of games||[])if(g&&typeof g.title==='string'&&g.id&&!unique.has(key(g)))unique.set(key(g),g);
   return [...unique.values()].filter(g=>(platform==='all'||g.source===platform)&&(!favoritesOnly||liked.has(key(g)))&&matchesQuery(g.title,term))
      .sort((a,b)=>(sort==='recent'?(Number(recent[key(b)])||0)-(Number(recent[key(a)])||0):sort==='playtime'?minutes(b)-minutes(a):0)||a.title.localeCompare(b.title,undefined,{sensitivity:'base',numeric:true}));
 }
 function select(games,preferred){return games.find(g=>key(g)===preferred)||games[0]||null}
 function markRecent(recent,k,at,limit=200){
   return Object.fromEntries(Object.entries({...recent,[k]:at}).filter(([,v])=>Number.isFinite(v)&&v>0).sort((a,b)=>b[1]-a[1]).slice(0,limit));
 }
 const api={key,filter,select,markRecent,playtimeLabel,matchesQuery,portraitQuality};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.SunnyGamePolicy=api;
})(globalThis);


