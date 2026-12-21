// ProFishingLogger domain model, independent of browser storage.
export const model = (function makeModel(){
  const weights={"Silverfish":null,"Common carp":64,"Mirror carp":64,"F1":24,"Bream":32,"Skimmer":8,"Roach":4,"Rudd":4,"Tench":48,"Perch":8,"Other":null};
  const baits=["Maggots","Pellets","Sweetcorn","Worm","Bread","Wafter","Other"];
  const methods=["Method feeder","Pole","Waggler","Bomb","Ledger","Other"];
  const id=()=>globalThis.crypto?.randomUUID?.() || Date.now().toString(36)+"-"+Math.random().toString(36).slice(2);
  function start(input,now=Date.now()){
    if(!input.venue?.trim()) throw Error("Enter a venue.");
    return {schemaVersion:1,id:id(),venue:input.venue.trim(),lake:(input.lake||"").trim(),peg:(input.peg||"").trim(),pegFacingDirection:input.pegFacingDirection||null,startedAt:now,endedAt:null,sessionDate:input.sessionDate||null,postcode:input.postcode||"",weather:input.weather||null,phase:input.sessionDate?"preparing":"fishing",fishingIntervals:input.sessionDate?[]:[{start:now,end:null}],location:input.location||null,events:[],initial:{species:"Common carp",bait:"Maggots",method:"Method feeder",water:null},settings:{weights:{...weights}}};
  }
  function context(s){
    return s.events.reduce((c,e)=>e.type==="change"?{...c,...e.patch}:c,{...s.initial});
  }
  function append(s,type,data={},now=Date.now()){
    if(s.endedAt!==null) throw Error("Session is complete.");
    if(["catch","lost","missed","recast"].includes(type)&&phase(s)!=="fishing")throw Error("Start fishing before recording actions.");
    const c=context(s);
    const e={id:id(),type,at:now,context:{...c},weather:null,...data};
    return {...s,events:[...s.events,e]};
  }
  function quick(s,now=Date.now(),species="Silverfish"){
    if(!Object.hasOwn(weights,species))throw Error("Select a species.");
    return append(s,"catch",{species,context:{...context(s),species},weightOz:null,weightKind:"unknown",mode:"quick"},now);
  }
  function poleMethod(method){return /pole/i.test(method||"");}
  function distanceMethod(method){return !!method&&!poleMethod(method);}
  function catchClock(ms){const d=new Date(ms),pad=n=>String(n).padStart(2,"0");return [d.getHours(),d.getMinutes(),d.getSeconds()].map(pad).join(":");}
  function resolveCatchTime(s,value,opened,now=Date.now()){const match=/^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value);if(!match)throw Error("Enter a valid catch time.");const [h,m,sec]=[Number(match[1]),Number(match[2]),Number(match[3]||0)];if(h>23||m>59||sec>59)throw Error("Enter a valid catch time.");const clock=[h,m,sec].map(n=>String(n).padStart(2,"0")).join(":");const valid=t=>t<=now&&intervals(s).some(i=>t>=i.start&&t<=(i.end??now));if(clock===catchClock(opened)&&valid(opened))return opened;const candidates=[];for(const i of intervals(s)){const end=Math.min(i.end??now,now);if(end<i.start)continue;const day=new Date(end);day.setHours(12,0,0,0);for(let j=0;j<2;j++){const d=new Date(day);d.setHours(h,m,sec,0);const t=d.getTime();if(catchClock(t)===clock&&t>=i.start&&t<=end)candidates.push(t);day.setDate(day.getDate()-1);}}if(!candidates.length)throw Error("Catch time must be within a recorded fishing period and not in the future.");return candidates.sort((a,b)=>Math.abs(a-opened)-Math.abs(b-opened)||b-a)[0];}
  function detailed(s,d,now=Date.now()){
    if(!Object.hasOwn(weights,d.species)) throw Error("Select a species.");
    if(!["measured","estimated","unknown"].includes(d.weightKind)) throw Error("Select weight type.");
    const w=d.weightKind==="unknown"?null:d.weightOz;
    if(w!==null&&(!Number.isSafeInteger(w)||w<1)) throw Error("Enter a positive weight or select not weighed.");
    const method=d.method??context(s).method;if(!methods.includes(method))throw Error("Select a method.");
    const at=d.at??now;if(d.at!=null&&(!Number.isFinite(at)||at>now||!intervals(s).some(i=>at>=i.start&&at<=(i.end??now))))throw Error("Catch time must be within a recorded fishing period and not in the future.");
    const distance=distanceMethod(method)?d.distanceMetres??null:null,turns=distanceMethod(method)?d.reelTurns??null:null,sections=poleMethod(method)?d.poleSections??null:null;for(const [value,label,min] of [[distance,"distance in metres",0],[turns,"reel turns",0],[sections,"pole sections",0.1]])if(value!==null&&(!Number.isFinite(value)||value<min))throw Error("Enter valid "+label+".");
    return append(s,"catch",{species:d.species,context:{...context(s),species:d.species,method},method,distanceMetres:distance,reelTurns:turns,poleSections:sections,recordedAt:now,weightOz:w,weightKind:d.weightKind,mode:"detailed",note:d.note||"",photo:d.photo||null},at);
  }
  function undo(s){
    if(s.endedAt!==null) throw Error("Session is complete.");
    const i=s.events.findLastIndex(e=>["catch","lost","missed","recast"].includes(e.type));
    if(i<0)return s;
    return {...s,events:s.events.filter((_,j)=>i!==j)};
  }
  function totals(s){
    const fish=s.events.filter(e=>e.type==="catch");
    const count=t=>s.events.filter(e=>e.type===t).length;
    return {caught:fish.length,lost:count("lost"),missed:count("missed"),recast:count("recast"),weightOz:fish.reduce((n,e)=>n+(e.weightOz??0),0),estimated:fish.filter(e=>e.weightKind==="estimated").length,unknown:fish.filter(e=>e.weightOz===null).length,best:fish.filter(e=>e.weightKind==="measured").reduce((n,e)=>Math.max(n,e.weightOz),0)};
  }
  function phase(s){return s.endedAt!==null?"ended":s.phase||"fishing";}
  function intervals(s){return s.fishingIntervals||[{start:s.startedAt,end:s.endedAt}];}
  function fishingTime(s,now=Date.now()){return intervals(s).reduce((sum,i)=>sum+Math.max(0,(i.end??now)-i.start),0);}
  function beginFishing(s,now=Date.now()){if(!["preparing","paused"].includes(phase(s)))throw Error("Cannot start fishing in this state.");return {...s,phase:"fishing",fishingIntervals:[...intervals(s),{start:Math.max(s.startedAt,now),end:null}]};}
  function stopFishing(s,now=Date.now()){if(phase(s)!=="fishing")throw Error("Not fishing.");return {...s,phase:"paused",fishingIntervals:intervals(s).map(i=>i.end===null?{...i,end:Math.max(i.start,now)}:i)};}
  function timing(s,now=Date.now(),n=5){
    const iv=intervals(s),last=iv.at(-1),groups=iv.map(i=>s.events.filter(e=>["catch","lost","missed","recast"].includes(e.type)&&e.at>=i.start&&e.at<=(i.end??now)).map(e=>e.at).sort((a,b)=>a-b));
    const gaps=groups.flatMap(a=>a.slice(1).map((t,i)=>Math.max(0,t-a[i]))).slice(-n),recent=groups.at(-1)||[];
    return {elapsed:fishingTime(s,now),sessionElapsed:Math.max(0,(s.endedAt??now)-s.startedAt),last:last?Math.max(0,(last.end??now)-(recent.at(-1)??last.start)):0,average:gaps.length?gaps.reduce((x,y)=>x+y,0)/gaps.length:null};
  }
  function end(s,now=Date.now()){const stopped=phase(s)==="fishing"?stopFishing(s,now):s;return {...stopped,phase:"ended",endedAt:Math.max(s.startedAt,now)};}
  return {weights,baits,methods,distanceMethod,poleMethod,catchClock,resolveCatchTime,start,context,append,quick,detailed,undo,totals,timing,end,phase,beginFishing,stopFishing,fishingTime};
})();
