'use strict';
((root)=>{
 // All delays in milliseconds. Busy controls and visible synced lyrics stay fast.
 function embeddedDelay({enabled,hidden,phone,media,playing,boost,started,source}){
  if(!enabled||!started||!['auto','embedded'].includes(source)||hidden&&!phone)return 2000;
  if(boost||media&&playing&&!hidden)return 175;
  if(playing||phone)return 450;
  return 1000;
 }
 function canSampleEmbedded({enabled,hidden,phone,started,source}){
  return !!(enabled&&started&&['auto','embedded'].includes(source)&&(!hidden||phone));
 }
 function lyricsDelay(playing,timed,hasLines){return playing&&timed&&hasLines?180:650}
 function audioDelay(peak,live,silentCount){return peak<0?1000:live&&silentCount<20?50:150}
 function telemetryDelay({hidden,phone,visible}){return phone||!hidden&&visible?4000:30000}
 function mediaDelay({phone,playing,embedded,covered}){
  if(phone)return playing?2200:3800;
  if(playing&&embedded)return 5000;
  return playing?2200:covered?6500:3800;
 }
 const policy={embeddedDelay,canSampleEmbedded,lyricsDelay,audioDelay,telemetryDelay,mediaDelay};
 if(typeof module!=='undefined'&&module.exports)module.exports=policy;else root.SunnyActivityPolicy=policy;
})(globalThis);

