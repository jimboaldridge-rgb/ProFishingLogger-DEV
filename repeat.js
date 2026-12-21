// Shared pointer/keyboard repeat. One click, then accelerating hold; never queue asynchronous writes.
export function bindRepeat(button,step,{delay=400,interval=150,fastInterval=65,accelerateAfter=1800,clock=()=>Date.now(),schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id),win=globalThis.window,doc=globalThis.document}={}){
 let pointer=null,timer=null,started=0,generation=0,suppress=false,inFlight=false;
 const enabled=()=>!button.disabled&&!button.matches?.(":disabled")&&!button.closest?.("[hidden]")&&!doc?.hidden;
 const stop=()=>{generation++;pointer=null;if(timer!==null){cancel(timer);timer=null;}};
 const invoke=async()=>{if(inFlight||!enabled())return;inFlight=true;try{await step();}finally{inFlight=false;}};
 const loop=async g=>{timer=null;if(g!==generation||pointer===null||!enabled()){if(g===generation)stop();return;}suppress=true;try{await invoke();}catch(e){stop();console.error("Arrow action failed",e);return;}if(g===generation&&pointer!==null&&enabled())timer=schedule(()=>loop(g),clock()-started>=accelerateAfter?fastInterval:interval);};
 button.classList?.add("repeat-arrow");
 button.addEventListener("pointerdown",e=>{if(e.button!==0||e.isPrimary===false||pointer!==null||!enabled())return;suppress=false;pointer=e.pointerId;started=clock();const g=++generation;try{button.setPointerCapture?.(pointer);}catch{}timer=schedule(()=>loop(g),delay);});
 const end=e=>{if(pointer!==null&&(e.pointerId===undefined||e.pointerId===pointer)){if(e.type==="pointercancel")suppress=true;stop();}};
 for(const type of ["pointerup","pointercancel","lostpointercapture"])button.addEventListener(type,end);
 button.addEventListener("blur",()=>{if(pointer!==null){suppress=true;stop();}});
 button.addEventListener("click",e=>{if(e.detail!==0&&suppress){suppress=false;e.preventDefault();return;}if(!enabled())return;invoke().catch(err=>console.error("Arrow action failed",err));});
 button.addEventListener("contextmenu",e=>e.preventDefault());
 const interrupt=()=>{if(pointer!==null){suppress=true;stop();}};
 win?.addEventListener("blur",interrupt);win?.addEventListener("pagehide",interrupt);
 doc?.addEventListener("visibilitychange",()=>{if(doc.hidden)interrupt();});
 return interrupt;
}
