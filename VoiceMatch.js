((query)=>{
 if(location.origin!=='https://music.youtube.com'||location.pathname!=='/search')return null;
 const words=s=>s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').match(/[\p{L}\p{N}]+/gu)||[];
 const parts=query.split(/\s+by\s+/i),title=words(parts[0]),artist=words(parts.slice(1).join(' '));
 if(!title.length)return null;
 const coverage=(wanted,got)=>wanted.filter(w=>got.includes(w)).length/wanted.length;
 let best=null,score=0;
 for(const row of document.querySelectorAll('ytmusic-responsive-list-item-renderer,ytmusic-card-shelf-renderer')){
   const a=row.querySelector('a[href*="watch?v="]');if(!a)continue;
   const url=new URL(a.href,location.href),id=url.searchParams.get('v');
   if(url.origin!==location.origin||url.pathname!='/watch'||!/^[a-zA-Z0-9_-]{11}$/.test(id||''))continue;
   const name=words(a.textContent||row.querySelector('.title')?.textContent||'');
   const text=words(row.textContent),t=coverage(title,name),ar=artist.length?coverage(artist,text):1;
   if(ar<.65||t<.6||(!artist.length&&coverage(title,text)<.75))continue;
   const value=t*3+ar+(name.join(' ')===title.join(' ')?1:0)+(text.includes('song')?.2:0);
   if(value>score){score=value;best=id}
 }
 return best;
})
