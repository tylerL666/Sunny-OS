'use strict';
((root)=>{
 function key(g){return 'game/'+(g.artId||g.path||g.source+g.title)}
 function filter(games,{query='',platform='all',favoritesOnly=false,favorites=[],sort='name',recent={}}={}){
   const term=String(query).trim().toLocaleLowerCase(), liked=new Set(favorites);
   const unique=new Map();
   for(const g of games||[])if(g&&typeof g.title==='string'&&g.id&&!unique.has(key(g)))unique.set(key(g),g);
   return [...unique.values()].filter(g=>(platform==='all'||g.source===platform)&&(!favoritesOnly||liked.has(key(g)))&&g.title.toLocaleLowerCase().includes(term))
      .sort((a,b)=>(sort==='recent'?(Number(recent[key(b)])||0)-(Number(recent[key(a)])||0):0)||a.title.localeCompare(b.title,undefined,{sensitivity:'base',numeric:true}));
 }
 function select(games,preferred){return games.find(g=>key(g)===preferred)||games[0]||null}
 function markRecent(recent,k,at,limit=200){
   return Object.fromEntries(Object.entries({...recent,[k]:at}).filter(([,v])=>Number.isFinite(v)&&v>0).sort((a,b)=>b[1]-a[1]).slice(0,limit));
 }
 const api={key,filter,select,markRecent};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.SunnyGamePolicy=api;
})(globalThis);
