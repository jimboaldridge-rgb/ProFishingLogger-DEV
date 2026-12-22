// ProFishingLogger domain model, independent of browser storage.
export const model = (function makeModel(){
  const weights={"Silverfish":null,"Common carp":64,"Mirror carp":64,"F1":24,"Bream":32,"Skimmer":8,"Roach":4,"Rudd":4,"Tench":48,"Perch":8,"Other":null};
  const baits=["Maggots","Pellets","Sweetcorn","Worm","Bread","Wafter","Other"];
  const methods=["Method feeder","Pole","Waggler","Bomb","Ledger","Other"];
  const id=()=>globalThis.crypto?.randomUUID?.() || Date.now().toString(36)+"-"+Math.random().toString(36).slice(2);
  function start(input,now=Date.now()){
    if(!input.venue?.trim()) throw Error("Enter a venue.");
    return {schemaVersion:1,id:id(),venue:input.venue.trim(),lake:(input.lake||"").trim(),peg:(input.peg||"").trim(),pegFacingDirection:input.pegFacingDirection||null,clarity:Number.isInteger(input.clarity)&&input.clarity>=1&&input.clarity<=10?input.clarity:null,startedAt:now,endedAt:null,sessionDate:input.sessionDate||null,postcode:input.postcode||"",weather:input.weather||null,phase:input.sessionDate?"preparing":"fishing",fishingIntervals:input.sessionDate?[]:[{start:now,end:null}],location:input.location||null,events:[],initial:{species:"Common carp",bait:baits.includes("Maggots")?"Maggots":baits[0],method:methods.includes("Method feeder")?"Method feeder":methods[0],water:null},settings:{weights:{...weights}}};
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
    const method=d.method??context(s).method;if(!methods.includes(method)&&method!==context(s).method)throw Error("Select a method.");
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
  function performance(sessions){
 const labels=["Best venue","Best peg","Best pressure","Best air temperature","Best estimated water temperature","Best wind direction","Best wind speed","Best weather conditions","Best pressure trend","Best estimated water temperature trend"],groups=Object.fromEntries(labels.map(k=>[k,new Map()]));
 const add=(label,name,s,hours,fish)=>{if(!name||!(hours>0))return;const g=groups[label],key=name.toLowerCase(),v=g.get(key)||{name,hours:0,fish:0,ids:new Set()};v.hours+=hours;v.fish+=fish;v.ids.add(s.id);g.set(key,v);};
 const band=(v,n,unit)=>Number.isFinite(v)?Math.floor(v/n)*n+" to <"+(Math.floor(v/n)*n+n)+unit:null;
 const trend=(a,b,t)=>Number.isFinite(a)&&Number.isFinite(b)?a-b>t?"Rising":b-a>t?"Falling":"Steady":null;
 const dirs=["N","NE","E","SE","S","SW","W","NW"];
 const condition=r=>Number.isFinite(r.weatherCode)?r.weatherCode===0?"Clear":r.weatherCode<=2?"Partly cloudy":r.weatherCode===3?"Overcast":r.weatherCode<=48?"Fog":r.weatherCode>=95?"Thunderstorm":[71,73,75,77,85,86].includes(r.weatherCode)?"Snow":"Rain / drizzle":null;
 for(const s of sessions){if(s.endedAt==null)continue;const hours=fishingTime(s,s.endedAt)/3600000,fish=totals(s).caught;add(labels[0],s.venue,s,hours,fish);if(s.peg&&String(s.peg)!=="0")add(labels[1],[s.venue,s.lake,"Peg "+s.peg].filter(Boolean).join(" · "),s,hours,fish);
 const rows=new Map((s.weather?.rows||[]).filter(r=>Number.isFinite(r.at)).map(r=>[r.at,r])),catches=s.events.filter(e=>e.type==="catch");
 for(const [at,r] of rows){const end=at+3600000,segments=intervals(s).map(i=>[Math.max(at,i.start),Math.min(end,i.end??s.endedAt)]).filter(([a,b])=>b>a),h=segments.reduce((n,[a,b])=>n+(b-a)/3600000,0);if(!h)continue;const count=catches.filter(e=>e.at>=at&&e.at<end&&segments.some(([a,b])=>e.at>=a&&e.at<=b)).length,prev=rows.get(at-3600000)||{};
 const values=[band(r.pressure,5," hPa"),band(r.air,5,"°C"),band(r.water,3,"°C"),Number.isFinite(r.direction)?dirs[Math.round(r.direction/45)%8]:null,band(r.wind,5," mph"),condition(r),trend(r.pressure,prev.pressure,.2),trend(r.water,prev.water,.1)];values.forEach((v,i)=>add(labels[i+2],v,s,h,count));}
 }
 return Object.fromEntries(labels.map(label=>[label,[...groups[label].values()].map(v=>({name:v.name,hours:v.hours,fish:v.fish,sessions:v.ids.size,rate:v.fish/v.hours})).sort((a,b)=>b.rate-a.rate||b.sessions-a.sessions||b.hours-a.hours)[0]||null]));
 }
  return {performance,weights,baits,methods,distanceMethod,poleMethod,catchClock,resolveCatchTime,start,context,append,quick,detailed,undo,totals,timing,end,phase,beginFishing,stopFishing,fishingTime};
})();
