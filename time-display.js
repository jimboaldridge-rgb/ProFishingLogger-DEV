export const TIME_MODES=["SESSION TIME","FISHING TIME","ACTUAL TIME","TIME SINCE LAST ACTION"];
export const nextTimeMode=i=>(i+1)%TIME_MODES.length;
export function elapsedClock(ms){const sec=Math.max(0,Math.floor(ms/1000));return [Math.floor(sec/3600),Math.floor(sec/60)%60,sec%60].map(x=>String(x).padStart(2,"0")).join(":");}
export function localClock(now=Date.now()){const d=new Date(now);return [d.getHours(),d.getMinutes(),d.getSeconds()].map(x=>String(x).padStart(2,"0")).join(":");}
export function timeDisplay(t,mode,now=Date.now()){return {label:TIME_MODES[mode],value:mode===2?localClock(now):elapsedClock(mode===3?t.last:mode===1?t.elapsed:t.sessionElapsed)};}
