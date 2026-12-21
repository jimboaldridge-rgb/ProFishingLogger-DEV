// Shared arrow repeat. Global release fallbacks and a bounded hold prevent runaway scrolling.
const activeByDocument=new WeakMap();
export function bindRepeat(button,step,{delay=400,interval=150,fastInterval=65,accelerateAfter=1800,maxHold=8000,clock=()=>Date.now(),schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id),win=globalThis.window,doc=globalThis.document}={}){
 let pointer=null,timer=null,started=0,generation=0,suppress=false,inFlight=false;
 const dialog=button.closest?.("dialog");
 const enabled=()=>button.isConnected!==false&&!button.disabled&&!button.matches?.(":disabled")&&!button.closest?.("[hidden]")&&(!dialog||dialog.open)&&!doc?.hidden;
 const stop=()=>{const old=pointer;generation++;pointer=null;if(timer!==null){cancel(timer);timer=null;}if(doc&&activeByDocument.get(doc)===interrupt)activeByDocument.delete(doc);if(old!==null){try{if(button.hasPointerCapture?.(old))button.releasePointerCapture(old);}catch{}}};
 const interrupt=()=>{if(pointer!==null){suppress=true;stop();}};
 const invoke=async()=>{if(inFlight||!enabled())return;inFlight=true;try{await step();}finally{inFlight=false;}};
 const loop=async g=>{if(g!==generation)return;timer=null;if(pointer===null||!enabled()||clock()-started>=maxHold){interrupt();return;}suppress=true;try{await invoke();}catch(e){interrupt();console.error("Arrow action failed",e);return;}if(g!==generation)return;if(pointer===null||!enabled()||clock()-started>=maxHold){interrupt();return;}timer=schedule(()=>loop(g),Math.min(clock()-started>=accelerateAfter?fastInterval:interval,Math.max(0,maxHold-(clock()-started))));};
 button.classList?.add("repeat-arrow");
 button.addEventListener("pointerdown",e=>{if(e.button!==0||e.isPrimary===false||pointer!==null||!enabled())return;if(doc){activeByDocument.get(doc)?.();activeByDocument.set(doc,interrupt);}suppress=false;pointer=e.pointerId;started=clock();const g=++generation;try{button.setPointerCapture?.(pointer);}catch{}timer=schedule(()=>loop(g),Math.min(delay,maxHold));});
 const end=e=>{if(pointer!==null&&(e.pointerId===undefined||e.pointerId===pointer)){if(e.type!=="pointerup"&&e.type!=="touchend"&&e.type!=="mouseup")suppress=true;stop();}};
 const outside=(x,y)=>{const r=button.getBoundingClientRect?.();return r&&Number.isFinite(x)&&Number.isFinite(y)&&(x<r.left||x>r.right||y<r.top||y>r.bottom);};
 const move=e=>{if(pointer===null||e.pointerId!==pointer)return;if((e.pointerType==="mouse"&&e.buttons===0)||outside(e.clientX,e.clientY))interrupt();};
 const touchMove=e=>{if(pointer!==null&&e.touches?.length===1&&outside(e.touches[0].clientX,e.touches[0].clientY))interrupt();};
 for(const type of ["pointerup","pointercancel","lostpointercapture"])button.addEventListener(type,end);
 button.addEventListener("pointerleave",interrupt);
 button.addEventListener("blur",interrupt);
 button.addEventListener("click",e=>{if(e.detail!==0&&suppress){suppress=false;e.preventDefault();return;}if(!enabled())return;invoke().catch(err=>console.error("Arrow action failed",err));});
 button.addEventListener("contextmenu",e=>{e.preventDefault();interrupt();});
 // Capture-phase listeners catch releases outside the button, including Safari touch fallbacks.
 for(const target of [win,doc]){for(const type of ["pointerup","pointercancel","touchend","touchcancel","mouseup"])target?.addEventListener(type,end,true);target?.addEventListener("pointermove",move,true);target?.addEventListener("touchmove",touchMove,{capture:true,passive:true});}
 win?.addEventListener("blur",interrupt);win?.addEventListener("pagehide",interrupt);
 doc?.addEventListener("visibilitychange",()=>{if(doc.hidden)interrupt();});
 dialog?.addEventListener("close",interrupt);dialog?.addEventListener("cancel",interrupt);
 return interrupt;
}
