// Adapted from ProMatchClicker feature/v0.2.5 (48572e7): 72h EMA, 24h warmup and colour thresholds.
import {coordinates,postcodeLocation,locationKey} from "./location.js?v=0.2.27";
export const MODELS={ukmo_seamless:"UKMO",ecmwf_ifs025:"ECMWF IFS 0.25°",icon_seamless:"ICON",gfs_seamless:"GFS"};
export const DEFAULTS={model:"ukmo_seamless",mode:"forecast",ffiCold:7,ffiWarm:10,ffiLow:7,ffiHigh:30,fdiLow:1000,fdiMidLow:1010,fdiMidHigh:1020,fdiHigh:1030,airMin:-10,airMax:40};
export const FIELDS=[["ffiCold","Difficult water threshold",0,35,.5],["ffiWarm","Warmer water threshold",0,35,.5],["ffiLow","Low water caution",0,35,.5],["ffiHigh","High water caution",0,35,.5],["fdiLow","Low pressure caution",925.6,1053.6,.1],["fdiMidLow","Pressure transition low",925.6,1053.6,.1],["fdiMidHigh","Pressure transition high",925.6,1053.6,.1],["fdiHigh","High pressure caution",925.6,1053.6,.1],["airMin","Air gauge minimum",-50,50,1],["airMax","Air gauge maximum",-50,60,1]];
export function validSettings(p){return Object.hasOwn(MODELS,p.model)&&["forecast","actual","combined"].includes(p.mode)&&FIELDS.every(([k,,min,max])=>Number.isFinite(p[k])&&p[k]>=min&&p[k]<=max)&&p.ffiCold<p.ffiWarm&&p.ffiLow<p.ffiHigh&&p.fdiLow<p.fdiMidLow&&p.fdiMidLow<p.fdiMidHigh&&p.fdiMidHigh<p.fdiHigh&&p.airMin<p.airMax;}
export const postcode=v=>String(v||"").trim().toUpperCase().replace(/\s+/g,"").replace(/(.{3})$/," $1").trim();
export const validPostcode=v=>/^(GIR 0AA|[A-Z]{1,2}\d[A-Z\d]? \d[A-Z]{2})$/.test(postcode(v));
export function dayAt(t){const p=Object.fromEntries(new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/London",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(t)).map(x=>[x.type,x.value]));return p.year+"-"+p.month+"-"+p.day;}
export const today=()=>dayAt(Date.now());
export function shift(d,n){const x=new Date(d+"T12:00:00Z");if(!Number.isFinite(+x))throw Error("Invalid date");x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10);}
export function periods(d){return {historyStart:shift(d,-5),historyEnd:shift(d,-1),day:d,seedStart:shift(d,-19)};}
export function rowsFor(rows,d,forecast){const p=periods(d);return rows.filter(r=>forecast?r.day===d:r.day>=p.historyStart&&r.day<=p.historyEnd);}
export function weatherReading(rows,dayView){
 const sorted=[...rows].filter(r=>Number.isFinite(r.at)).sort((a,b)=>a.at-b.at),first=sorted[0]||{},last=sorted.at(-1)||{},reading=dayView?first:last;
 const label=dayView?"Start of forecast":"End of period";
 const date=Number.isFinite(reading.at)?new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/London",day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date(reading.at)).replace(",",""):"No reading available";
 return {first,last,reading,label:label+" — "+date};
}
export function estimateRows(rows){let v=null,n=0,last=null;return [...rows].sort((a,b)=>a.at-b.at).map(r=>{if(last!==null&&r.at!==last+3600000){v=null;n=0;}if(!Number.isFinite(r.air)){v=null;n=0;}else{v=v===null?r.air:v+(r.air-v)*(1-Math.exp(-1/72));n++;}last=r.at;return {...r,water:n>=24?Math.round(v*10)/10:null};});}
export function colours(p,pressure,water){return {pressure:!Number.isFinite(pressure)?"#9ca3af":pressure<p.fdiLow||pressure>p.fdiHigh?"#ef4444":pressure>=p.fdiMidLow&&pressure<p.fdiMidHigh?"#f59e0b":"#4ade80",water:!Number.isFinite(water)?"#9ca3af":water<p.ffiLow||water>p.ffiHigh||water<p.ffiCold?"#ef4444":water<p.ffiWarm?"#f59e0b":"#4ade80"};}
async function json(url,signal){const response=await fetch(url,{signal,cache:"no-store"});if(!response.ok)throw Error("HTTP "+response.status);return response.json();}
export async function resolvePostcode(p,signal){const geo=await json("https://api.postcodes.io/postcodes/"+encodeURIComponent(postcode(p)),signal),loc=postcodeLocation(geo.result,postcode(p));if(!loc)throw Error("Postcode not found");return loc;}
export async function download(p,date,model,signal,location=null,rolling=false){
 const loc=coordinates(location)?location:await resolvePostcode(p,signal),{latitude:lat,longitude:lon}=coordinates(loc);
 const bounds=periods(date),now=today(),archiveEnd=shift(now,-6),start=bounds.seedStart,errors=[],all=new Map();
 const get=async(kind,a,b,id,extended=true)=>{if(a>b)return;const q=new URLSearchParams({latitude:String(lat),longitude:String(lon),hourly:"temperature_2m,pressure_msl,wind_speed_10m,wind_direction_10m",wind_speed_unit:"mph",timezone:"Europe/London",timeformat:"unixtime",start_date:a,end_date:b});if(kind==="forecast"){q.set("models",id);if(extended)q.set("hourly",q.get("hourly")+",precipitation_probability,precipitation,rain,showers,weather_code,cloud_cover,is_day");}
 try{const data=await json("https://"+(kind==="archive"?"archive-api.open-meteo.com/v1/archive":"api.open-meteo.com/v1/forecast")+"?"+q,signal),h=data.hourly;if(!Array.isArray(h?.time))throw Error("Missing hourly weather");const val=(k,i)=>Number.isFinite(h[k]?.[i])?h[k][i]:null;h.time.forEach((t,i)=>{const at=t*1000,row={at,day:dayAt(at),air:val("temperature_2m",i),pressure:val("pressure_msl",i),wind:val("wind_speed_10m",i),direction:val("wind_direction_10m",i),rainProbability:val("precipitation_probability",i),precipitation:val("precipitation",i),rain:val("rain",i),showers:val("showers",i),weatherCode:val("weather_code",i),cloud:val("cloud_cover",i),isDay:val("is_day",i),source:kind==="archive"?"historical reanalysis":at<Date.now()?"recent model history":"forecast",model:id};const old=all.get(at);if(!old)all.set(at,row);else{const merged={...old};let changed=false;for(const k of ["air","pressure","wind","direction","rainProbability","precipitation","rain","showers","weatherCode","cloud","isDay"])if(!Number.isFinite(merged[k])&&Number.isFinite(row[k])){merged[k]=row[k];changed=true;}if(changed){merged.source=old.source+" + "+row.source;merged.model=old.model+" + "+row.model;all.set(at,merged);}}});}catch(e){if(signal?.aborted)throw e;if(kind==="forecast"&&extended){errors.push(kind+" "+id+" extended variables unavailable: "+e.message);return get(kind,a,b,id,false);}errors.push(kind+" "+id+": "+e.message);}};
 await get("archive",start,date<archiveEnd?date:archiveEnd,"archive");
 const recent=start>shift(archiveEnd,1)?start:shift(archiveEnd,1),requestedEnd=rolling?shift(date,1):date,end=requestedEnd<shift(now,15)?requestedEnd:shift(now,15);
 await get("forecast",recent,end,model);
 if(recent<=end)await get("forecast",recent,end,"best_match");
 const rows=estimateRows([...all.values()]).filter(r=>r.day>=bounds.historyStart&&r.day<=requestedEnd);
 if(!rows.some(r=>Number.isFinite(r.air)||Number.isFinite(r.pressure)))throw Error("No weather available for selected dates. "+errors.join("; "));
 return {postcode:postcode(p),date,model,lat,lon,locationSource:loc.source==="gps"?"gps":"postcode",locationKey:locationKey(loc),downloadedAt:Date.now(),rolling,rows,errors,waterModel:"air-ema-72h-v0.2",prediction:null};
}

export function currentGaugeReading(data,now=Date.now(),online=true,confirmed=false){const rows=(data?.rows||[]).filter(r=>Number.isFinite(r.at)&&r.at<=now).sort((a,b)=>b.at-a.at),reading=rows[0]||{},previous=rows.find(r=>r.at===reading.at-3600000)||{};return {reading,previous,live:!!(online&&confirmed&&Number.isFinite(reading.at)&&now-reading.at<3600000&&now-data.downloadedAt<1800000)};}

export function rollingRows(rows,now=Date.now()){return rows.filter(r=>Number.isFinite(r.at)&&r.at<now+86400000&&r.at+3600000>now).sort((a,b)=>a.at-b.at);}

// ProMatchClicker DEV ee7a091e5c071f848b11b5a574797563e7ce3909; original FFI and FDI algorithms, forecast adapter.
export const FFI_VERSION="ffi-60-30-10-v0.1";
const wxRound=v=>Math.round(v*10)/10;
function wxSetup(ctx){return ctx;}
function wxRow(m,t){return m?.rows?.find(r=>r[0]===Math.floor(t/3600000)*3600000)??null;}
function wxReading(w,t){const r=wxRow(w?.m,t);return {values:{water:r?.[10]??null,pressure:r?.[2]??null},sources:{water:Number.isFinite(r?.[10])?"estimated":"missing"},hit:{m:w?.m},r,manual:{}};}
function wxFFI(q,w,ctx,t,p){
    const v=q.values.water;if(!Number.isFinite(v))return {score:null,trend:null,clarity:null,trendSource:"missing",weight:0};
    const clamp=x=>Math.max(0,Math.min(100,x));
    const peak=Math.max(p.ffiWarm+1,(p.ffiWarm+p.ffiHigh)/2),hot=Math.max(peak+1,p.ffiHigh);
    const temp=clamp(v<p.ffiCold?40*v/Math.max(1,p.ffiCold):v<p.ffiWarm?40+30*(v-p.ffiCold)/(p.ffiWarm-p.ffiCold):v<=peak?70+30*(v-p.ffiWarm)/(peak-p.ffiWarm):100-60*(v-peak)/(hot-peak));
    let trend=null,trendSource="missing";
    if(w?.mode!=="forecast"&&q.sources.water==="measured"){
        const now=q.manual.waterAt,old=(w?.manual??[]).filter(m=>Number.isFinite(m.water)&&Number.isFinite(m.waterAt)&&now-m.waterAt>=3600000&&now-m.waterAt<=172800000).sort((a,b)=>Math.abs(now-a.waterAt-86400000)-Math.abs(now-b.waterAt-86400000))[0];
        if(old){trend=(v-old.water)*86400000/(now-old.waterAt);trendSource="measured";}
    }
    if(trend===null){const before=wxRow(q.hit?.m,t-86400000)?.[10];if(Number.isFinite(before)&&Number.isFinite(q.r?.[10])){trend=q.r[10]-before;trendSource="estimated";}}
    const clarity=wxSetup(ctx)?.clarity??null;
    let sum=temp*60,weight=60;
    if(trend!==null){sum+=clamp(50+25*trend)*30;weight+=30;}
    if(Number.isInteger(clarity)&&clarity>=1&&clarity<=10){sum+=(100-10*Math.abs(clarity-5))*10;weight+=10;}
    return {score:Math.round(sum/weight),trend:trend===null?null:wxRound(trend),clarity,trendSource,weight};
}
function wxFFIArrow(q,w,ctx,t,ffi,p,asOf=Date.now()){
    if(ffi.score===null||!w)return "";
    const earlier=t-1800000,oldQ=wxReading(w,earlier,false,asOf,Math.min(asOf,earlier));
    const old=wxFFI(oldQ,w,ctx,earlier,p);
    if(old.score===null||old.weight!==ffi.weight||old.trendSource!==ffi.trendSource||oldQ.sources.water!==q.sources.water)return "";
    return ffi.score>old.score?"↑":ffi.score<old.score?"↓":"→";
}

function weatherIndication(pressure,water,p){
    return {depth:pressure>=p.fdiMidHigh?"Shallow":"Bottom",depthColor:pressure<p.fdiLow||pressure>p.fdiHigh?"#ef4444":pressure>=p.fdiMidLow&&pressure<p.fdiMidHigh?"#f59e0b":"#4ade80",feedingColor:water<p.ffiLow||water>p.ffiHigh||water<p.ffiCold?"#ef4444":water<p.ffiWarm?"#f59e0b":"#4ade80",temperatureBand:water<p.ffiCold?"Difficult":water<p.ffiWarm?"Transitional":"Warmer"};
}
export function fishIndices(data,p,t=Date.now(),clarity=null){const w={mode:"forecast",m:{rows:(data?.rows||[]).map(r=>[r.at,r.air,r.pressure,null,null,null,null,null,null,null,r.water])}},ctx={clarity},q=wxReading(w,t),v=q.values,ffi=wxFFI(q,w,ctx,t,p),arrow=wxFFIArrow(q,w,ctx,t,ffi,p),i=weatherIndication(v.pressure??p.fdiMidLow,v.water??p.ffiCold,p);return {...ffi,arrow,depth:Number.isFinite(v.pressure)?i.depth:null,depthColor:Number.isFinite(v.pressure)?i.depthColor:"#9ca3af",feedingColor:Number.isFinite(v.water)?i.feedingColor:"#9ca3af",pressure:v.pressure,water:v.water,air:q.r?.[1]??null};}
