export const DIRECTIONS=["","N","NNE","NE","ENE","E","ESE","SE","SSE","S","SSW","SW","WSW","W","WNW","NW","NNW"];
const NAMES=["Not set","North","North-northeast","Northeast","East-northeast","East","East-southeast","Southeast","South-southeast","South","South-southwest","Southwest","West-southwest","West","West-northwest","Northwest","North-northwest"];
export const validDirection=d=>DIRECTIONS.includes(d);
export const directionName=d=>NAMES[Math.max(0,DIRECTIONS.indexOf(d))];
export function stepDirection(d,delta){return DIRECTIONS[(Math.max(0,DIRECTIONS.indexOf(d))+delta+DIRECTIONS.length)%DIRECTIONS.length];}
export function recallDirection(catalog,venue,lake,peg){if(!peg)return "";const d=catalog.find(v=>v.name===venue)?.pegDirections?.find(p=>p.lake===lake&&p.peg===String(peg))?.direction;return validDirection(d)?d:"";}
export function saveDirection(entries=[],lake,peg,direction){const list=Array.isArray(entries)?entries:[];if(!peg)return list;const next=list.filter(p=>p.lake!==lake||p.peg!==String(peg));if(direction&&validDirection(direction))next.push({lake,peg:String(peg),direction});return next;}
