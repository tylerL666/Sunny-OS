'use strict';
(()=>{
 const nav=$('preferenceNav'),settings=$('Settings');
 const buttons=[...nav.querySelectorAll('[data-preference]')];
 function select(group){
   if(!buttons.some(b=>b.dataset.preference===group))group='updates';
   for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.preference===group));
   for(const panel of settings.querySelectorAll(':scope > article[data-preference-group]')){
     const hidden=panel.dataset.preferenceGroup!==group;if(panel.hidden!==hidden)panel.hidden=hidden;
   }
 }
 window.selectPreferences=select;
 for(const button of buttons)button.onclick=()=>{select(button.dataset.preference);save('lastPreferenceGroup',button.dataset.preference)};
 select(read('restoreWorkspace',true)===true?read('lastPreferenceGroup','updates'):'updates');
})();
