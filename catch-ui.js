// One-shot hold and local JPEG preparation; no external service.
export function bindQuickPress(button,tap,hold,{delay=500,clock=()=>Date.now(),win=globalThis.window,doc=globalThis.document}={}){
 let pointer=null,started=0,suppress=false;
 const enabled=()=>!button.disabled&&!button.matches?.(":disabled")&&!button.closest?.("[hidden]")&&!doc?.hidden;
 const cancel=()=>{if(pointer!==null){pointer=null;suppress=true;}};
 button.classList.add("repeat-arrow");
 button.addEventListener("pointerdown",e=>{if(e.button!==0||e.isPrimary===false||pointer!==null||!enabled())return;pointer=e.pointerId;started=clock();suppress=false;try{button.setPointerCapture?.(pointer);}catch{}});
 button.addEventListener("pointerup",e=>{if(pointer!==e.pointerId)return;pointer=null;if(!enabled()){suppress=true;return;}if(clock()-started>=delay){suppress=true;hold();}});
 for(const type of ["pointercancel","lostpointercapture"])button.addEventListener(type,e=>{if(pointer===e.pointerId)cancel();});
 button.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" ")suppress=false;});
 button.addEventListener("click",e=>{if(suppress){e.preventDefault();return;}if(enabled())tap();});
 button.addEventListener("contextmenu",e=>e.preventDefault());
 button.addEventListener("blur",cancel);win?.addEventListener("blur",cancel);win?.addEventListener("pagehide",cancel);doc?.addEventListener("visibilitychange",()=>{if(doc.hidden)cancel();});
}
export const PHOTO_LIMIT=500*1024;
export function jpegBytes(data){if(typeof data!=="string"||!data.startsWith("data:image/jpeg;base64,"))return null;const b=data.slice(23);return Math.floor(b.length*3/4)-(b.endsWith("==")?2:b.endsWith("=")?1:0);}
export async function preparePhoto(file,{doc=globalThis.document,urls=globalThis.URL,ImageClass=globalThis.Image}={}){
 if(!file)throw Error("No photograph selected.");
 if(file.size>30*1024*1024)throw Error("Photo exceeds 30 MB. Choose a smaller image.");
 const url=urls.createObjectURL(file);
 try{
  const img=new ImageClass();await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error("This image format could not be opened. Try a JPEG or PNG."));img.src=url;});
  if(!img.naturalWidth||!img.naturalHeight)throw Error("Invalid image.");
  const canvas=doc.createElement("canvas"),ctx=canvas.getContext("2d");if(!ctx)throw Error("Image processing unavailable.");
  for(const size of [1600,1280,1024,800,640,480,320]){
   const scale=Math.min(1,size/Math.max(img.naturalWidth,img.naturalHeight));canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
   for(const quality of [.82,.68,.52]){const data=canvas.toDataURL("image/jpeg",quality),bytes=jpegBytes(data);if(bytes!==null&&bytes>0&&bytes<=PHOTO_LIMIT)return data;}
  }
  throw Error("Could not compress photograph. Choose a smaller image.");
 }finally{urls.revokeObjectURL(url);}
}
