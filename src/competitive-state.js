import { CHAMPIONSHIPS } from './competitive-events.js';
import { ENGINES } from './engines.js';
import { CAR_BODIES } from './bodies.js';
const parts=['handling','engine','acceleration','aero','turbo','nitro','supercharger'];
const count=n=>Number.isSafeInteger(n)&&n>=0?Math.min(1000000,n):0;
export function normalizeBuild(raw) {
  if(!raw||!Object.hasOwn(ENGINES,raw.engineType)||!CAR_BODIES.some(b=>b.id===raw.body)
    ||!['soft','medium','hard','wet','rally','endurance'].includes(raw.tyre)
    ||parts.some(k=>!Number.isInteger(raw.equipped?.[k])||raw.equipped[k]<0||raw.equipped[k]>7))return null;
  return {engineType:raw.engineType,body:raw.body,tyre:raw.tyre,equipped:Object.fromEntries(parts.map(k=>[k,raw.equipped[k]])),bodyBuild:typeof raw.bodyBuild==='string'?raw.bodyBuild.slice(0,30):null,works:raw.works===true};
}
export function localWeek(date=new Date()) {
  const d=new Date(date);d.setHours(12,0,0,0);d.setDate(d.getDate()-(d.getDay()+6)%7);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
const weekKey=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v))?v:'';
export function normalizeCompetitive(raw) {
  const s=raw?.competitive??{},w=s.weekly??{};
  return {competitive:{championships:Object.fromEntries(Object.keys(CHAMPIONSHIPS).map(id=>{
    const c=s.championships?.[id]??{},build=normalizeBuild(c.build),series=CHAMPIONSHIPS[id],rounds=series.maps.length;
    const results=[];
    // Keep a valid prefix: a corrupt round must not shift a later result forward.
    for(const order of Array.isArray(c.results)?c.results.slice(0,rounds):[]){
      if(!Array.isArray(order)||order.length!==6||new Set(order).size!==6||order.some(i=>!Number.isInteger(i)||i<0||i>=6))break;
      results.push([...order]);
    }
    const legacy=['rotary','w'].includes(id)&&c.opponents?.length===3;
    const opponents=Array.isArray(c.opponents)&&(c.opponents.length===rounds||legacy)?c.opponents.map(r=>Array.isArray(r)&&r.length===5?r.map(normalizeBuild):[]):[];
    // Retain opponents, points and paid prizes from existing three-round saves.
    if(legacy&&opponents.length===3)while(opponents.length<rounds)opponents.push(opponents.at(-1).map(b=>b?structuredClone(b):null));
    const valid=build&&(!series.engine||build.engineType===series.engine)&&opponents.length===rounds&&opponents.every(r=>r.length===5&&r.every(b=>b&&(!series.engine||b.engineType===series.engine)));
    return[id,{id:typeof c.id==='string'?c.id.slice(0,100):'',build:valid?build:null,opponents:valid?opponents:[],results:valid?results:[],active:Boolean(valid&&c.active&&results.length<rounds),paid:[0,1000,2000,3000].includes(c.paid)?c.paid:0}];
  })),weekly:{week:weekKey(w.week),highest:weekKey(w.highest)||weekKey(w.week),inline:Math.min(2,count(w.inline)),noNitro:Math.min(3,count(w.noNitro)),finishes:Math.min(5,count(w.finishes)),paid:Array.isArray(w.paid)?['inline','noNitro','finishes'].filter(k=>w.paid.includes(k)):[]},
  records:Object.fromEntries(['201','402'].map(d=>{const r=s.records?.[d];return[d,r&&Number.isFinite(r.elapsed)&&r.elapsed>0?{elapsed:r.elapsed,reaction:Number.isFinite(r.reaction)?Math.max(0,r.reaction):null,speed:Number.isFinite(r.speed)?Math.max(0,r.speed):0}:null]})),
  applied:Array.isArray(s.applied)?[...new Set(s.applied.filter(x=>typeof x==='string'&&x.length<=180))].slice(-4096):[]}};
}
export const WEEKLY_GOALS=[{id:'inline',label:'Win twice with Inline',target:2,reward:1500},{id:'noNitro',label:'Finish three races without nitro',target:3,reward:1000},{id:'finishes',label:'Finish five races',target:5,reward:1000}];
export function syncWeek(profile,date=new Date()) {
  const w=profile.competitive.weekly,highest=[localWeek(date),w.highest,w.week].sort().at(-1);w.highest=highest;
  if(w.week!==highest)Object.assign(w,{week:highest,inline:0,noNitro:0,finishes:0,paid:[]});return w;
}
export function weeklyGoals(profile,date=new Date()) {
  const w=syncWeek(profile,date),offset=Math.floor(Date.parse(w.week+'T12:00:00Z')/604800000)%3;
  return WEEKLY_GOALS.map((_,i)=>WEEKLY_GOALS[(i+offset)%3]).map(g=>({...g,progress:w[g.id],paid:w.paid.includes(g.id)}));
}
