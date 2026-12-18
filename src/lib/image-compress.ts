export async function compressImage(file:File){
 const canvas=document.createElement("canvas");
 const bitmap=await createImageBitmap(file);
 try{
 const ctx=canvas.getContext("2d");
 if(!ctx)throw Error("تعذر تجهيز الصورة");
 let scale=Math.min(1,1280/Math.max(bitmap.width,bitmap.height));
 for(let i=0;i<6;i++){
 canvas.width=Math.max(1,Math.round(bitmap.width*scale));
 canvas.height=Math.max(1,Math.round(bitmap.height*scale));
 ctx.fillStyle="white";ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
 const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,"image/jpeg",.82));
 if(blob&&blob.size<300000)return new File([blob],"question.jpg",{type:"image/jpeg"});
 scale*=.8;
 }
 throw Error("اقتصّ الجزء الذي يحتوي على السؤال فقط.");
 }finally{bitmap.close();canvas.width=canvas.height=0}
}
export async function captureScreen(){
 const stream=await navigator.mediaDevices.getDisplayMedia({video:{displaySurface:"monitor"},audio:false});
 const video=document.createElement("video"),canvas=document.createElement("canvas");
 let timer:number|undefined;
 try{
 video.srcObject=stream;video.muted=true;
 await Promise.race([video.play(),new Promise<never>((_,reject)=>{timer=window.setTimeout(reject,8000)})]);
 const ratio=Math.min(1,1280/Math.max(video.videoWidth,video.videoHeight));
 canvas.width=Math.round(video.videoWidth*ratio);canvas.height=Math.round(video.videoHeight*ratio);
 const ctx=canvas.getContext("2d");if(!ctx)throw Error();
 ctx.drawImage(video,0,0,canvas.width,canvas.height);
 }finally{clearTimeout(timer);stream.getTracks().forEach(t=>t.stop());video.srcObject=null}
 try{
 const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve));
 if(!blob)throw Error();
 return await compressImage(new File([blob],"screen.png",{type:blob.type}));
 }finally{canvas.width=canvas.height=0}
}
