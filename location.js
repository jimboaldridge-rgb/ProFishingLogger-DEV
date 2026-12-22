// Local location helpers. Request device location only on explicit session start or peg mapping.
export function coordinates(value){const latitude=value?.latitude??value?.lat,longitude=value?.longitude??value?.lon;return Number.isFinite(latitude)&&Number.isFinite(longitude)&&Math.abs(latitude)<=90&&Math.abs(longitude)<=180?{latitude,longitude}:null;}
export function postcodeLocation(value,p){const c=coordinates(value);return c?{...c,source:"postcode",postcode:p}:null;}
export function captureGPS(geo,{timeout=5000,clock=()=>Date.now(),schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id)}={}){
 return new Promise(resolve=>{if(!geo?.getCurrentPosition){resolve(null);return;}let done=false,timer;const finish=v=>{if(done)return;done=true;cancel(timer);resolve(v);};timer=schedule(()=>finish(null),timeout);try{geo.getCurrentPosition(p=>{const c=coordinates(p?.coords);finish(c?{...c,source:"gps",accuracy:Number.isFinite(p.coords.accuracy)?p.coords.accuracy:null,at:Number.isFinite(p.timestamp)?p.timestamp:clock()}:null);},()=>finish(null),{enableHighAccuracy:true,timeout,maximumAge:0});}catch{finish(null);}});
}
export async function sessionLocation(geo,fallback,options){const gps=captureGPS(geo,options);const post=Promise.resolve().then(fallback).catch(()=>null);const [g,p]=await Promise.all([gps,post]);return g||p||null;}
export function locationKey(value){const c=coordinates(value);return value?.source==="gps"&&c?"gps:"+c.latitude.toFixed(5)+","+c.longitude.toFixed(5):"postcode";}
export function locationLabel(value){return value?.source==="gps"?"GPS"+(Number.isFinite(value.accuracy)?" (±"+Math.round(value.accuracy)+" m)":""):value?.source==="postcode"?"Venue postcode":"Location unavailable";}
