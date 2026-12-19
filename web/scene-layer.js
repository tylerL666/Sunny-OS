'use strict';
((root)=>{
 // One incoming and one outgoing decoded layer at most, including rapid artwork changes.
 function createPresenter(){
  const running=new WeakMap();
  function cancel(host){
   const animation=running.get(host);
   if(animation){running.delete(host);animation.onfinish=null;animation.cancel()}
  }
  function clear(host){cancel(host);host.replaceChildren()}
  function present(host,layer,{motion=true,duration=360}={}){
   cancel(host);
   const previous=host.lastElementChild;
   if(!previous||!motion){host.replaceChildren(layer);return}
   for(const node of Array.from(host.children))if(node!==previous)node.remove();
   host.append(layer);
   try{
    const fade=layer.animate([{opacity:0},{opacity:1}],{duration,easing:'ease-out'});
    running.set(host,fade);
    fade.onfinish=()=>{if(running.get(host)!==fade)return;running.delete(host);previous.remove()};
   }catch{previous.remove()}
  }
  return {present,clear};
 }
 const policy={createPresenter};
 if(typeof module!=='undefined'&&module.exports)module.exports=policy;else root.SunnySceneLayer=policy;
})(globalThis);
