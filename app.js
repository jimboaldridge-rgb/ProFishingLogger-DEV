import {bindLakeMap} from "./lake-map.js?v=0.2.14";
import {model as m} from "./model.js?v=0.2.14";
import {setup} from "./setup.js?v=0.2.14";
import {bindRepeat} from "./repeat.js?v=0.2.14";
import {locationLabel} from "./location.js?v=0.2.14";
import {nextTimeMode,elapsedClock as clock,timeDisplay} from "./time-display.js?v=0.2.14";
import {bindQuickPress,preparePhoto,jpegBytes} from "./catch-ui.js?v=0.2.14";
const $=id=>document.getElementById(id);
let db,active=null,completed=[],weight=64,busy=false,timeMode=0;
const status=(message,error=false)=>{$("status").textContent=message;$("status").classList.toggle("error",error);};
function openDB(){return new Promise((resolve,reject)=>{const r=indexedDB.open(window.location.pathname.includes("ProFishingLogger-DEV")?"ProFishingLoggerDEVDB":"ProFishingLoggerDB",1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains("sessions"))r.result.createObjectStore("sessions",{keyPath:"id"});};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error("Close other app tabs and reopen."));});}
function readAll(){return new Promise((resolve,reject)=>{const r=db.transaction("sessions").objectStore("sessions").getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
function put(s){return new Promise((resolve,reject)=>{const tx=db.transaction("sessions","readwrite");tx.objectStore("sessions").put(s);tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||Error("Storage write aborted"));tx.onerror=()=>reject(tx.error||Error("Storage write failed"));});}
async function run(task,onError){if(busy||!db)return;busy=true;try{await task();}catch(e){status("Not saved: "+e.message,true);onError?.(e);}finally{busy=false;}}
async function save(next,message){await put(next);active=next;render();status(message);}
function show(which){for(const id of ["landing","setup","active","summary","history"])$(id).hidden=!which.includes(id);const isActive=which.includes("active");$("appHeader").hidden=!which.includes("landing");const weatherButton=$("headerWeather"),weatherParent=isActive?$("timerRow"):$("appHeader");if(weatherButton.parentElement!==weatherParent)weatherParent.appendChild(weatherButton);document.querySelector("main").classList.toggle("is-fishing",isActive&&!!active&&m.phase(active)==="fishing");setup.setHeader(isActive?active:setup.plan,which.includes("landing")||isActive);}
const fmtWeight=n=>Math.floor(n/16)+" lb "+n%16+" oz";

let detailOpenedAt=0,detailDistances={},detailSpecies="",detailMethod="",detailWeightKind="estimated";
const measureFields=[["catchDistance","distanceMetres"],["catchTurns","reelTurns"],["catchSections","poleSections"]];
const weightKinds=["estimated","measured","unknown"],weightLabels={estimated:"Estimated",measured:"Measured",unknown:"Not weighed"};
function cycleChoice(values,current,delta){const i=values.indexOf(current);return values[(i+delta+values.length)%values.length];}
function paintChoices(){$("detailSpecies").textContent=detailSpecies||"Select species";$("detailMethod").textContent=detailMethod||"Select method";$("weightKind").textContent=weightLabels[detailWeightKind];}
function paintDistance(){const cast=m.distanceMethod(detailMethod),pole=m.poleMethod(detailMethod);$("distanceField").hidden=!cast;$("poleField").hidden=!pole;for(const [id,key] of measureFields){const visible=key==="poleSections"?pole:cast;$(id).textContent=visible?(detailDistances[detailMethod]?.[key]??0):0;$(id+"Prev").disabled=!visible;$(id+"Next").disabled=!visible;}}
function measureValue(id){const key=measureFields.find(([name])=>name===id)[1],visible=key==="poleSections"?m.poleMethod(detailMethod):m.distanceMethod(detailMethod);return visible?(detailDistances[detailMethod]?.[key]??null):null;}
function bindDetailCycle(id,step){for(const [suffix,delta] of [["Prev",-1],["Next",1]])bindRepeat($(id+suffix),()=>{if(!$("detailDialog").open||busy)return;step(delta);});}
bindDetailCycle("detailSpecies",delta=>{detailSpecies=cycleChoice(["",...Object.keys(m.weights)],detailSpecies,delta);paintChoices();});
bindDetailCycle("detailMethod",delta=>{detailMethod=cycleChoice(["",...m.methods],detailMethod,delta);paintChoices();paintDistance();});
bindDetailCycle("weightKind",delta=>{detailWeightKind=cycleChoice(weightKinds,detailWeightKind,delta);paintChoices();renderWeight();});
for(const [id,key] of measureFields)bindDetailCycle(id,delta=>{if($(id+"Prev").disabled)return;const old=measureValue(id)??0,next=Math.max(0,Math.min(9999,old+delta));(detailDistances[detailMethod]??={})[key]=next===0?null:next;paintDistance();});
bindDetailCycle("pounds",delta=>{weight=Math.max(0,Math.min(Number.MAX_SAFE_INTEGER,weight+16*delta));renderWeight();});
bindDetailCycle("ounces",delta=>{weight=Math.max(0,Math.min(Number.MAX_SAFE_INTEGER,weight+delta));renderWeight();});
try{bindLakeMap(()=>active?.location);}catch(e){console.warn("Map unavailable",e);$("lakeMapButton").disabled=true;}
function render(){
 if(!active)return;
 const c=m.context(active),t=m.totals(active);
 $("venueTitle").textContent=active.venue;
 $("venueSubtitle").textContent=[active.lake,active.peg?"Peg "+active.peg:"",active.pegFacingDirection?"Facing "+active.pegFacingDirection:""].filter(Boolean).join(" · ");
 $("locationStatus").textContent="Location: "+locationLabel(active.location);$("caught").textContent=t.caught;$("lostCount").textContent=t.lost;$("missedCount").textContent=t.missed;$("recastCount").textContent=t.recast;
 $("totalWeight").textContent=fmtWeight(t.weightOz);
 $("weightLabel").textContent=t.unknown?"Known weight ("+t.unknown+" unweighed)":t.estimated?"Total weight (includes estimates)":"Total recorded weight";
 $("bait").textContent=c.bait;$("method").textContent=c.method;
 $("waterDisplay").textContent=c.water===null?"—":c.water.toFixed(1)+"°C";
 $("quickLabel").textContent="Silverfish · hold for species";
 const phase=m.phase(active);document.querySelector("main").classList.toggle("is-fishing",phase==="fishing");$("sessionInfo").hidden=phase==="fishing";$("phaseStatus").hidden=phase==="fishing";$("catchControls").disabled=phase!=="fishing";$("fishingAction").textContent=phase==="fishing"?"STOP FISHING":phase==="paused"?"RESUME FISHING":"START FISHING";$("fishingAction").className=phase==="fishing"?"red":"green";$("phaseStatus").textContent=phase==="preparing"?"Session started · preparing":phase==="paused"?"Fishing paused":"Fishing in progress";$("end").hidden=phase==="fishing";if(phase!=="fishing"){if($("detailDialog").open)$("detailDialog").close();if($("quickDialog").open)$("quickDialog").close();}
 $("undo").disabled=m.phase(active)!=="fishing"||!active.events.some(e=>["catch","lost","missed","recast"].includes(e.type));
 tick();
}
function tick(){if(!active)return;const now=Date.now(),t=m.timing(active,now),display=timeDisplay(t,timeMode,now);$("timeMode").textContent=display.label;$("timeValue").textContent=display.value;$("timeDots").textContent=[0,1,2].map(i=>i===timeMode?"●":"○").join(" ");$("timeDisplay").setAttribute("aria-label",display.label.toLowerCase()+"; tap to change display");$("lastAction").textContent=clock(t.last);$("average").textContent=t.average===null?"—":clock(t.average);$("lastAction").classList.toggle("overdue",t.average!==null&&t.last>=t.average);}
$("timeDisplay").onclick=()=>{timeMode=nextTimeMode(timeMode);tick();};
$("appSettings").onclick=()=>{if(!$("appSettingsDialog").open)$("appSettingsDialog").showModal();};
$("closeAppSettings").onclick=()=>$("appSettingsDialog").close();
function renderWeight(){$("pounds").textContent=Math.floor(weight/16);$("ounces").textContent=weight%16;$("weightControls").hidden=detailWeightKind==="unknown";}
function entry(parent,text){const div=document.createElement("div");div.className="entry";div.textContent=text;parent.append(div);}
let performanceView=false;
$("diaryToggle").onclick=()=>{performanceView=!performanceView;paintDiaryView();};
function paintDiaryView(){$("diaryTitle").textContent=performanceView?"Performance":"Fishing Diary";$("diaryToggle").setAttribute("aria-label",performanceView?"Switch to Fishing Diary":"Switch to Performance");$("historyList").hidden=performanceView;$("statsList").hidden=!performanceView;}
function history(){
 $("historyList").replaceChildren();$("statsList").replaceChildren();
 const venues=new Map();
 for(const s of [...completed].sort((a,b)=>b.startedAt-a.startedAt)){
  const t=m.totals(s),hours=m.fishingTime(s,s.endedAt)/3600000;
  entry($("historyList"),[s.venue,s.lake,new Date(s.startedAt).toLocaleDateString("en-GB"),t.caught+" fish · "+fmtWeight(t.weightOz)+(t.estimated?" (includes estimates)":"")+(t.unknown?" · "+t.unknown+" unweighed":""),clock(s.endedAt-s.startedAt)].filter(Boolean).join(" · "));
  const catches=s.events.filter(e=>e.type==="catch").sort((a,b)=>a.at-b.at);if(catches.length){const details=document.createElement("details"),title=document.createElement("summary");details.className="entry";title.classList.add("catch-record-title");title.textContent=catches.length+" catch record"+(catches.length===1?"":"s");details.append(title);for(const e of catches)entry(details,[new Date(e.at).toLocaleString("en-GB"),e.species,e.weightOz==null?"Not weighed":fmtWeight(e.weightOz),e.method??e.context?.method,e.distanceMetres!=null?e.distanceMetres+" m":"",e.reelTurns!=null?e.reelTurns+" reel turns":"",e.poleSections!=null?e.poleSections+" pole sections":"",e.note].filter(Boolean).join(" · "));$("historyList").append(details);}
  const photos=s.events.filter(e=>e.type==="catch"&&jpegBytes(e.photo)>0);
  if(photos.length){const details=document.createElement("details");details.className="entry photo-diary";const title=document.createElement("summary");title.textContent=photos.length+" catch photograph"+(photos.length===1?"":"s");details.append(title);for(const e of photos){const fig=document.createElement("figure"),img=document.createElement("img"),cap=document.createElement("figcaption");img.src=e.photo;img.loading="lazy";img.alt=e.species+" catch photograph";cap.textContent=[e.species,e.weightOz==null?"Not weighed":fmtWeight(e.weightOz),new Date(e.at).toLocaleString("en-GB"),e.note].filter(Boolean).join(" · ");fig.append(img,cap);details.append(fig);}$("historyList").append(details);}
  const key=JSON.stringify([s.venue.toLowerCase(),s.lake.toLowerCase()]);
  const v=venues.get(key)||{name:[s.venue,s.lake].filter(Boolean).join(" – "),sessions:0,hours:0,fish:0,best:0};
  v.sessions++;v.hours+=hours;v.fish+=t.caught;v.best=Math.max(v.best,t.best);venues.set(key,v);
 }
 if(!completed.length)entry($("historyList"),"No completed sessions yet.");
 renderPerformance(completed);paintDiaryView();
 for(const v of venues.values())entry($("statsList"),v.name+"\n"+v.sessions+" sessions · "+v.fish+" fish · "+v.hours.toFixed(1)+" hours\n"+(v.hours>0?(v.fish/v.hours).toFixed(2)+" fish/hour":"Catch rate unavailable")+" · Measured best: "+(v.best?fmtWeight(v.best):"—"));
}
function renderPerformance(sessions){const p=m.performance(sessions),parent=$("statsList");for(const [label,result] of Object.entries(p)){const div=document.createElement("div");div.className="entry";const title=document.createElement("small"),value=document.createElement("div"),note=document.createElement("div");title.textContent=label;value.className="performance-title";value.textContent=result?.name||"Insufficient data";note.className="performance-note";note.textContent=result?result.rate.toFixed(2)+" fish/hour · "+result.sessions+" sessions · "+result.hours.toFixed(1)+" hours"+(result.sessions<3?" · limited data":""):"No eligible recorded fishing time";div.append(title,value,note);parent.append(div);}entry(parent,"Weather performance uses hourly model data during fishing, including zero-catch periods. Water temperature is estimated. Results are descriptive, not predictions.");}
function goHome(){setup.cancel();if(active){show(["active"]);render();}else{show(["landing","history"]);const p=setup.plan;$("mainAction").textContent=p?"START SESSION":"PRE-SESSION SETUP";$("mainAction").className=p?"green":"blue";$("editSetup").hidden=!p;$("planTitle").textContent=p?p.venue:"Ready to go fishing?";$("planDetail").textContent=p?[p.sessionDate,p.lake,p.peg?"Peg "+p.peg:"",p.pegFacingDirection?"Facing "+p.pegFacingDirection:""].filter(Boolean).join(" · "):"";history();}}
$("newSession").onclick=goHome;
function openSetup(){if(active||busy)return;setup.open();show(["setup"]);}
$("editSetup").onclick=openSetup;$("cancelSetup").onclick=goHome;
$("startForm").onsubmit=e=>{e.preventDefault();run(async()=>{if(active)return;if(!setup.confirm())return;goHome();status("Setup confirmed. Session timer has not started.");});};
$("mainAction").onclick=()=>{if(!setup.plan){openSetup();return;}run(async()=>{if(active)return;const plan=setup.plan,startedAt=Date.now();$("mainAction").disabled=true;$("editSetup").disabled=true;status("Starting session · obtaining location…");try{const pendingLocation=setup.startLocation(plan);const existing=(await readAll()).filter(s=>s.endedAt===null);if(existing.length)throw Error("An active session already exists. Reopen the app.");const location=await pendingLocation;const s=m.start({...plan,location},startedAt);timeMode=0;await save(s,"Session started · "+locationLabel(location)+". Press Start Fishing when ready.");$("waterInput").value="";$("note").value="";show(["active"]);}finally{$("mainAction").disabled=false;$("editSetup").disabled=false;}});};
$("fishingAction").onclick=()=>run(async()=>{if(!active)return;const fishing=m.phase(active)==="fishing";await save(fishing?m.stopFishing(active):m.beginFishing(active),fishing?"Fishing stopped. Resume or end session.":"Fishing started.");});
function canCatch(){return !!active&&m.phase(active)==="fishing"&&!busy&&!!db;}
function quickCatch(species="Silverfish"){if(!canCatch())return;return run(async()=>{await save(m.quick(active,Date.now(),species),species+" saved · not weighed.");if($("quickDialog").open)$("quickDialog").close();},e=>{$("quickError").textContent="Not saved: "+e.message;});}
for(const species of Object.keys(m.weights)){const b=document.createElement("button");b.type="button";b.textContent=species;b.onclick=()=>quickCatch(species);$("quickChoices").append(b);}
bindQuickPress($("quick"),()=>quickCatch(),()=>{if(!canCatch()||$("quickDialog").open||$("detailDialog").open)return;$("quickError").textContent="";$("quickDialog").showModal();});
$("cancelQuick").onclick=()=>{if(!busy)$("quickDialog").close();};
$("quickDialog").addEventListener("cancel",e=>{if(busy)e.preventDefault();});
for(const type of ["lost","missed","recast"])$(type).onclick=()=>run(async()=>{if(active)await save(m.append(active,type),"Action saved: "+type);});
let photo=null,photoPending=false,photoGeneration=0;
function photoButtons(){const locked=photoPending||busy;$("saveDetail").disabled=locked;$("takePhoto").disabled=locked;$("choosePhoto").disabled=locked;$("removePhoto").disabled=busy;$("cancelDetail").disabled=busy;}
function paintPhoto(){const img=$("photoPreview");img.hidden=!photo;if(photo)img.src=photo;else img.removeAttribute("src");$("removePhoto").hidden=!photo&&!photoPending;$("photoStatus").textContent=photoPending?"Preparing photograph…":photo?"Saved with catch · "+Math.ceil(jpegBytes(photo)/1024)+" KB":"";photoButtons();}
function clearPhoto(){photoGeneration++;photo=null;photoPending=false;$("cameraFile").value="";$("libraryFile").value="";paintPhoto();}
async function selectPhoto(input){const file=input.files?.[0];input.value="";if(!file||!$("detailDialog").open||busy)return;const gen=++photoGeneration;photoPending=true;paintPhoto();try{const next=await preparePhoto(file);if(gen===photoGeneration&&$("detailDialog").open)photo=next;}catch(e){if(gen===photoGeneration)$("detailError").textContent=e.message;}finally{if(gen===photoGeneration){photoPending=false;paintPhoto();}}}
$("takePhoto").onclick=()=>{$("detailError").textContent="";$("cameraFile").click();};
$("choosePhoto").onclick=()=>{$("detailError").textContent="";$("libraryFile").click();};
for(const id of ["cameraFile","libraryFile"])$(id).onchange=()=>selectPhoto($(id));
$("removePhoto").onclick=()=>{clearPhoto();$("detailError").textContent="";};
$("detail").onclick=()=>{if(!canCatch()||$("detailDialog").open||$("quickDialog").open)return;detailOpenedAt=Date.now();detailDistances={};for(const e of active.events){if(e.type!=="catch")continue;const method=e.method??e.context?.method;if(!method)continue;for(const [,key] of measureFields)if(e[key]!=null)(detailDistances[method]??={})[key]=e[key];}detailMethod="";detailSpecies="";weight=0;detailWeightKind="estimated";paintChoices();paintDistance();$("catchNote").value="";$("detailError").textContent="";clearPhoto();renderWeight();$("detailDialog").showModal();};
$("cancelDetail").onclick=()=>{if(!busy)$("detailDialog").close();};
$("detailDialog").addEventListener("cancel",e=>{if(busy)e.preventDefault();});
$("detailDialog").addEventListener("close",()=>{if(!$("detailDialog").open)clearPhoto();});
$("detailForm").onsubmit=async e=>{e.preventDefault();if(!canCatch()||photoPending)return;$("detailError").textContent="";$("saveDetail").disabled=true;$("cancelDetail").disabled=true;await run(async()=>{await save(m.detailed(active,{species:detailSpecies,weightOz:weight,weightKind:detailWeightKind,note:$("catchNote").value,photo,at:detailOpenedAt,method:detailMethod,distanceMetres:measureValue("catchDistance"),reelTurns:measureValue("catchTurns"),poleSections:measureValue("catchSections")}),"Detailed catch saved.");$("detailDialog").close();},err=>{$("detailError").textContent="Not saved: "+err.message;});photoButtons();};
function change(patch){return run(async()=>{if(active)await save(m.append(active,"change",{patch}),"Selection saved.");});}
for(const [key,values] of [["bait",m.baits],["method",m.methods]])for(const [suffix,delta] of [["Prev",-1],["Next",1]])bindRepeat($(key+suffix),()=>{if(active&&m.phase(active)==="fishing"){const i=values.indexOf(m.context(active)[key]);return change({[key]:values[(i+delta+values.length)%values.length]});}});

$("undo").onclick=()=>run(async()=>{if(active&&m.phase(active)==="fishing")await save(m.undo(active),"Last catch/bite/recast action removed.");});
$("waterForm").onsubmit=e=>{e.preventDefault();run(async()=>{if(!active)return;const v=Number($("waterInput").value);if(!Number.isFinite(v)||v< -5||v>45)throw Error("Invalid water temperature.");await save(m.append(active,"change",{patch:{water:v}}),"Measured water temperature saved.");$("waterInput").value="";});};
$("noteForm").onsubmit=e=>{e.preventDefault();run(async()=>{if(!active)return;const note=$("note").value.trim();if(!note)return;await save(m.append(active,"note",{note}),"Session note saved.");$("note").value="";});};
$("end").onclick=()=>{if(!active||!confirm("End and save this fishing session?"))return;run(async()=>{if(!active)return;const latest=setup.sessionWeather,base=active.weather;const weather=latest&&latest.rows?.length?{...latest,rows:[...new Map([...(base?.rows||[]),...latest.rows].map(r=>[r.at,r])).values()]}:base;const s=m.end({...active,weather});await put(s);completed.push(s);active=null;const t=m.totals(s);$("summaryText").textContent=t.caught+" fish · "+fmtWeight(t.weightOz)+(t.estimated?" (includes estimates)":"")+(t.unknown?" · "+t.unknown+" unweighed":"")+" · "+clock(s.endedAt-s.startedAt);try{setup.clear();}catch(e){alert("Session saved; could not clear setup: "+e.message);}timeMode=0;show(["summary"]);status("Completed session saved locally.");});};
async function init(){try{db=await openDB();db.onversionchange=()=>{db.close();db=null;status("Storage changed. Reload the app.",true);};const all=await readAll();completed=all.filter(s=>s.endedAt!==null);const open=all.filter(s=>s.endedAt===null);if(open.length>1){db.close();db=null;throw Error("Multiple active sessions detected. Recovery needed before further recording.");}active=open[0]||null;goHome();status(active?"Previous session recovered.":"Ready. Data stays on this device.");}catch(e){status("Cannot open local storage: "+e.message,true);}}
init();setInterval(tick,1000);
if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js").catch(e=>console.warn("Offline cache unavailable",e));