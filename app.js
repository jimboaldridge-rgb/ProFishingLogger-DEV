import {model as m} from "./model.js?v=0.2.4";
import {setup} from "./setup.js?v=0.2.4";
import {bindRepeat} from "./repeat.js?v=0.2.4";
import {locationLabel} from "./location.js?v=0.2.4";
import {nextTimeMode,elapsedClock as clock,timeDisplay} from "./time-display.js?v=0.2.4";
const $=id=>document.getElementById(id);
let db,active=null,completed=[],weight=64,busy=false,timeMode=0;
const status=(message,error=false)=>{$("status").textContent=message;$("status").classList.toggle("error",error);};
function openDB(){return new Promise((resolve,reject)=>{const r=indexedDB.open(window.location.pathname.includes("ProFishingLogger-DEV")?"ProFishingLoggerDEVDB":"ProFishingLoggerDB",1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains("sessions"))r.result.createObjectStore("sessions",{keyPath:"id"});};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error("Close other app tabs and reopen."));});}
function readAll(){return new Promise((resolve,reject)=>{const r=db.transaction("sessions").objectStore("sessions").getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
function put(s){return new Promise((resolve,reject)=>{const tx=db.transaction("sessions","readwrite");tx.objectStore("sessions").put(s);tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||Error("Storage write aborted"));tx.onerror=()=>reject(tx.error||Error("Storage write failed"));});}
async function run(task){if(busy||!db)return;busy=true;try{await task();}catch(e){status("Not saved: "+e.message,true);}finally{busy=false;}}
async function save(next,message){await put(next);active=next;render();status(message);}
function show(which){for(const id of ["landing","setup","active","summary","history"])$(id).hidden=!which.includes(id);const isActive=which.includes("active");setup.setHeader(isActive?active:setup.plan,which.includes("landing")||isActive);}
const fmtWeight=n=>Math.floor(n/16)+" lb "+n%16+" oz";

function options(el,values){for(const v of values){const o=document.createElement("option");o.value=v;o.textContent=v;el.append(o);}}
options($("quickSpecies"),Object.keys(m.weights));options($("detailSpecies"),Object.keys(m.weights));
function render(){
 if(!active)return;
 const c=m.context(active),t=m.totals(active);
 $("venueTitle").textContent=active.venue;
 $("venueSubtitle").textContent=[active.lake,active.peg?"Peg "+active.peg:"",active.pegFacingDirection?"Facing "+active.pegFacingDirection:""].filter(Boolean).join(" · ");
 $("locationStatus").textContent="Location: "+locationLabel(active.location);$("caught").textContent=t.caught;$("lostCount").textContent=t.lost;$("missedCount").textContent=t.missed;
 $("totalWeight").textContent=fmtWeight(t.weightOz);
 $("weightLabel").textContent=t.unknown?"Known weight ("+t.unknown+" unweighed)":t.estimated?"Total weight (includes estimates)":"Total recorded weight";
 $("bait").textContent=c.bait;$("method").textContent=c.method;$("quickSpecies").value=c.species;
 $("waterDisplay").textContent=c.water===null?"—":c.water.toFixed(1)+"°C";
 const w=active.settings.weights[c.species]??null;
 $("quickLabel").textContent=c.species+" · "+(w===null?"not weighed":fmtWeight(w)+" est.");
 const phase=m.phase(active);$("catchControls").disabled=phase!=="fishing";$("fishingAction").textContent=phase==="fishing"?"STOP FISHING":phase==="paused"?"RESUME FISHING":"START FISHING";$("fishingAction").className=phase==="fishing"?"red":"green";$("phaseStatus").textContent=phase==="preparing"?"Session started · preparing":phase==="paused"?"Fishing paused":"Fishing in progress";$("end").hidden=phase==="fishing";if(phase!=="fishing")$("detailForm").hidden=true;
 $("undo").disabled=!active.events.some(e=>["catch","lost","missed","recast"].includes(e.type));
 tick();
}
function tick(){if(!active)return;const now=Date.now(),t=m.timing(active,now),display=timeDisplay(t,timeMode,now);$("timeMode").textContent=display.label;$("timeValue").textContent=display.value;$("timeDots").textContent=[0,1,2].map(i=>i===timeMode?"●":"○").join(" ");$("timeDisplay").setAttribute("aria-label",display.label.toLowerCase()+"; tap to change display");$("lastAction").textContent=clock(t.last);$("average").textContent=t.average===null?"—":clock(t.average);$("lastAction").classList.toggle("overdue",t.average!==null&&t.last>=t.average);}
$("timeDisplay").onclick=()=>{timeMode=nextTimeMode(timeMode);tick();};
$("appSettings").onclick=()=>{if(!$("appSettingsDialog").open)$("appSettingsDialog").showModal();};
$("closeAppSettings").onclick=()=>$("appSettingsDialog").close();
function renderWeight(){$("pounds").textContent=Math.floor(weight/16);$("ounces").textContent=weight%16;$("weightControls").hidden=$("weightKind").value==="unknown";}
function entry(parent,text){const div=document.createElement("div");div.className="entry";div.textContent=text;parent.append(div);}
function history(){
 $("historyList").replaceChildren();$("statsList").replaceChildren();
 const venues=new Map();
 for(const s of [...completed].sort((a,b)=>b.startedAt-a.startedAt)){
  const t=m.totals(s),hours=m.fishingTime(s,s.endedAt)/3600000;
  entry($("historyList"),[s.venue,s.lake,new Date(s.startedAt).toLocaleDateString("en-GB"),t.caught+" fish · "+fmtWeight(t.weightOz)+(t.estimated?" (includes estimates)":"")+(t.unknown?" · "+t.unknown+" unweighed":""),clock(s.endedAt-s.startedAt)].filter(Boolean).join(" · "));
  const key=JSON.stringify([s.venue.toLowerCase(),s.lake.toLowerCase()]);
  const v=venues.get(key)||{name:[s.venue,s.lake].filter(Boolean).join(" – "),sessions:0,hours:0,fish:0,best:0};
  v.sessions++;v.hours+=hours;v.fish+=t.caught;v.best=Math.max(v.best,t.best);venues.set(key,v);
 }
 if(!completed.length)entry($("historyList"),"No completed sessions yet.");
 for(const v of venues.values())entry($("statsList"),v.name+"\n"+v.sessions+" sessions · "+v.fish+" fish · "+v.hours.toFixed(1)+" hours\n"+(v.hours>0?(v.fish/v.hours).toFixed(2)+" fish/hour":"Catch rate unavailable")+" · Measured best: "+(v.best?fmtWeight(v.best):"—"));
}
function goHome(){setup.cancel();if(active){show(["active"]);render();}else{show(["landing","history"]);const p=setup.plan;$("mainAction").textContent=p?"START SESSION":"PRE-SESSION SETUP";$("mainAction").className=p?"green":"blue";$("editSetup").hidden=!p;$("planTitle").textContent=p?p.venue:"Ready to go fishing?";$("planDetail").textContent=p?[p.sessionDate,p.lake,p.peg?"Peg "+p.peg:"",p.pegFacingDirection?"Facing "+p.pegFacingDirection:""].filter(Boolean).join(" · "):"";history();}}
$("newSession").onclick=goHome;
function openSetup(){if(active||busy)return;setup.open();show(["setup"]);}
$("editSetup").onclick=openSetup;$("cancelSetup").onclick=goHome;
$("startForm").onsubmit=e=>{e.preventDefault();run(async()=>{if(active)return;if(!setup.confirm())return;goHome();status("Setup confirmed. Session timer has not started.");});};
$("mainAction").onclick=()=>{if(!setup.plan){openSetup();return;}run(async()=>{if(active)return;const plan=setup.plan,startedAt=Date.now();$("mainAction").disabled=true;$("editSetup").disabled=true;status("Starting session · obtaining location…");try{const pendingLocation=setup.startLocation(plan);const existing=(await readAll()).filter(s=>s.endedAt===null);if(existing.length)throw Error("An active session already exists. Reopen the app.");const location=await pendingLocation;const s=m.start({...plan,location},startedAt);timeMode=0;await save(s,"Session started · "+locationLabel(location)+". Press Start Fishing when ready.");$("detailForm").hidden=true;$("waterInput").value="";$("note").value="";show(["active"]);}finally{$("mainAction").disabled=false;$("editSetup").disabled=false;}});};
$("fishingAction").onclick=()=>run(async()=>{if(!active)return;const fishing=m.phase(active)==="fishing";await save(fishing?m.stopFishing(active):m.beginFishing(active),fishing?"Fishing stopped. Resume or end session.":"Fishing started.");});
$("quick").onclick=()=>run(async()=>{if(active)await save(m.quick(active),"Quick catch saved.");});
for(const type of ["lost","missed","recast"])$(type).onclick=()=>run(async()=>{if(active)await save(m.append(active,type),"Action saved: "+type);});
$("detail").onclick=()=>{if(!active)return;$("detailSpecies").value=m.context(active).species;weight=active.settings.weights[$("detailSpecies").value]??0;$("weightKind").value="estimated";$("catchNote").value="";renderWeight();$("detailForm").hidden=false;};
$("cancelDetail").onclick=()=>{$("detailForm").hidden=true;};
$("detailSpecies").onchange=()=>{weight=active.settings.weights[$("detailSpecies").value]??0;renderWeight();};
$("weightKind").onchange=renderWeight;
for(const b of document.querySelectorAll("[data-delta]"))bindRepeat(b,()=>{weight=Math.max(0,Math.min(Number.MAX_SAFE_INTEGER,weight+Number(b.dataset.delta)));renderWeight();});
$("detailForm").onsubmit=e=>{e.preventDefault();run(async()=>{if(!active)return;await save(m.detailed(active,{species:$("detailSpecies").value,weightOz:weight,weightKind:$("weightKind").value,note:$("catchNote").value}),"Detailed catch saved.");$("detailForm").hidden=true;});};
function change(patch){return run(async()=>{if(active)await save(m.append(active,"change",{patch}),"Selection saved.");});}
for(const [key,values] of [["bait",m.baits],["method",m.methods]])for(const [suffix,delta] of [["Prev",-1],["Next",1]])bindRepeat($(key+suffix),()=>{if(active&&m.phase(active)==="fishing"){const i=values.indexOf(m.context(active)[key]);return change({[key]:values[(i+delta+values.length)%values.length]});}});
$("quickSpecies").onchange=()=>change({species:$("quickSpecies").value});
$("undo").onclick=()=>run(async()=>{if(active)await save(m.undo(active),"Last catch/bite/recast action removed.");});
$("waterForm").onsubmit=e=>{e.preventDefault();run(async()=>{if(!active)return;const v=Number($("waterInput").value);if(!Number.isFinite(v)||v< -5||v>45)throw Error("Invalid water temperature.");await save(m.append(active,"change",{patch:{water:v}}),"Measured water temperature saved.");$("waterInput").value="";});};
$("noteForm").onsubmit=e=>{e.preventDefault();run(async()=>{if(!active)return;const note=$("note").value.trim();if(!note)return;await save(m.append(active,"note",{note}),"Session note saved.");$("note").value="";});};
$("end").onclick=()=>{if(!active||!confirm("End and save this fishing session?"))return;run(async()=>{if(!active)return;const s=m.end(active);await put(s);completed.push(s);active=null;const t=m.totals(s);$("summaryText").textContent=t.caught+" fish · "+fmtWeight(t.weightOz)+(t.estimated?" (includes estimates)":"")+(t.unknown?" · "+t.unknown+" unweighed":"")+" · "+clock(s.endedAt-s.startedAt);try{setup.clear();}catch(e){alert("Session saved; could not clear setup: "+e.message);}timeMode=0;show(["summary"]);status("Completed session saved locally.");});};
async function init(){try{db=await openDB();db.onversionchange=()=>{db.close();db=null;status("Storage changed. Reload the app.",true);};const all=await readAll();completed=all.filter(s=>s.endedAt!==null);const open=all.filter(s=>s.endedAt===null);if(open.length>1){db.close();db=null;throw Error("Multiple active sessions detected. Recovery needed before further recording.");}active=open[0]||null;goHome();status(active?"Previous session recovered.":"Ready. Data stays on this device.");}catch(e){status("Cannot open local storage: "+e.message,true);}}
init();setInterval(tick,1000);
if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js").catch(e=>console.warn("Offline cache unavailable",e));