'use strict';
// Resample once at high quality. Apply a limited luma correction to avoid color fringes.
function enhance(src,out,w,h){
 out.set(src);
 const row=4*w;
 for(let y=1;y<h-1;y++){
   const end=(y+1)*row-4;
   for(let p=y*row+4;p<end;p+=4){
     const r=4*src[p]-src[p-4]-src[p+4]-src[p-row]-src[p+row];
     const g=4*src[p+1]-src[p-3]-src[p+5]-src[p-row+1]-src[p+row+1];
     const b=4*src[p+2]-src[p-2]-src[p+6]-src[p-row+2]-src[p+row+2];
     const high=(r*3+g*6+b)*.1;
     if(Math.abs(high)<4)continue;
     const delta=Math.min(9,Math.max(-9,high*.20));
     out[p]+=delta;out[p+1]+=delta;out[p+2]+=delta;
   }
 }
}
self.onmessage=async({data:{bitmap,w,h}})=>{
 try{
   const canvas=new OffscreenCanvas(w,h),ctx=canvas.getContext('2d',{willReadFrequently:true});
   ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
   ctx.drawImage(bitmap,0,0,w,h);bitmap.close();
   const frame=ctx.getImageData(0,0,w,h);
   enhance(frame.data.slice(),frame.data,w,h);
   ctx.putImageData(frame,0,0);
   const blob=await canvas.convertToBlob({type:'image/webp',quality:.955});
   self.postMessage({blob});
 }catch(e){bitmap.close();self.postMessage({error:String(e)})}
};
