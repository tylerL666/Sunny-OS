'use strict';
(()=>{

 document.addEventListener('keydown',e=>{if(e.altKey&&e.code==='Space'){e.preventDefault();$('openCommand').click();}});
 const names={Overview:'MAGI',Performance:'Diagnostics',Frost:'SYNC',Media:'RESONANCE',Games:'LAUNCH',Comms:'COMMS'};
 for(const b of document.querySelectorAll('nav [data-page]'))if(names[b.dataset.page]){const text=Array.from(b.childNodes).find(n=>n.nodeType===3);if(text)text.textContent=names[b.dataset.page];}
})();
