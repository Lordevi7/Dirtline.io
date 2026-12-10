import { PARTS, TYRE_COMPOUNDS, vehicleTune } from './profile.js';
import { ENGINES } from './engines.js';
import { CAR_BODIES, bodyAero } from './bodies.js';
import { BODY_BRANCHES, bodyLoadout, bodySurfaceGrip } from './body-career.js';
import { CHAMPIONSHIPS, championshipTargets, SERIES_POINTS } from './competitive-events.js';
import { normalizeBuild } from './competitive-state.js';
import { measureVehicle } from './race.js';
const clone=v=>structuredClone(v);
export const buildSnapshot=p=>normalizeBuild({engineType:p.engineType,body:p.body,tyre:p.tyre,equipped:p.equipped,...bodyLoadout(p)});
export const buildTune=b=>vehicleTune({...b.equipped,tyre:b.tyre,body:b.body,bodyBuild:b.bodyBuild,works:b.works},b.engineType);
export function buildValue(build) {
  const b=normalizeBuild(build);if(!b)return {total:Infinity,items:[],reason:'Invalid equipment'};
  const items=[{label:ENGINES[b.engineType].name,value:ENGINES[b.engineType].price},{label:CAR_BODIES.find(x=>x.id===b.body).name,value:CAR_BODIES.find(x=>x.id===b.body).price},{label:'Tyres / '+b.tyre,value:TYRE_COMPOUNDS[b.tyre]?.price}];
  for(const [key,part] of Object.entries(PARTS))items.push({label:part.name+' / stage '+bodyStage(b,key),value:part.prices.slice(0,bodyStage(b,key)).reduce((a,n)=>a+n,0)});
  if(b.bodyBuild)items.push({label:'Body package / '+b.bodyBuild,value:BODY_BRANCHES[b.body]?.find(x=>x.id===b.bodyBuild)?.price});
  if(b.works)items.push({label:'Works package',value:undefined});
  const unpriced=items.find(x=>!Number.isFinite(x.value));
  return {items,total:unpriced?Infinity:items.reduce((a,x)=>a+x.value,0),reason:unpriced?'No catalogue price for '+unpriced.label:''};
}
const bodyStage=(b,key)=>key==='aero'?bodyAero(b.body,b.equipped[key]):b.equipped[key];
export function championshipEligibility(p,id,build=buildSnapshot(p),player=true) {
  const s=CHAMPIONSHIPS[id],valuation=buildValue(build),reasons=[];
  if(!s||!build)return {eligible:false,reasons:['Invalid championship build'],valuation};
  if(s.engine&&build.engineType!==s.engine)reasons.push('Fit the '+ENGINES[s.engine].name+' engine');
  if(player&&!p?.ownedEngines?.includes(s.engine??build.engineType))reasons.push('Unlock the '+ENGINES[s.engine??build.engineType].name+' engine in the garage');
  if(s.budget&&valuation.total>s.budget)reasons.push(valuation.reason||'Build exceeds 25,000 DC');
  return {eligible:reasons.length===0,reasons,valuation};
}
// Metrics use the same mass, torque, boost, traction and surface coefficients as driving.
// They compare equipment only; driving skill is applied separately by the AI controller.
export function buildPerformance(b) {
  return measureVehicle(buildTune(b));
}
const keys=['acceleration','topSpeed','braking','asphalt','dirt'];
export function performanceRatio(b,reference) {const m=buildPerformance(b),p=buildPerformance(reference);return keys.reduce((a,k)=>a+m[k]/p[k],0)/keys.length;}
function error(b,reference,target){const m=buildPerformance(b),p=buildPerformance(reference);return keys.reduce((a,k)=>a+(m[k]/p[k]-target)**2,0);}
export function matchBuild(reference,id,target) {
  const s=CHAMPIONSHIPS[id],engines=s?.engine?[s.engine]:Object.keys(ENGINES);
  let best=null,score=Infinity;
  const consider=b=>{if(s&&!championshipEligibility(null,id,b,false).eligible)return;const value=error(b,reference,target);if(value<score){best=clone(b);score=value;}};
  if(!s||championshipEligibility(null,id,reference,false).eligible)consider(reference);
  for(const engineType of engines)for(const body of CAR_BODIES.map(b=>b.id))for(const tyre of ['medium','soft','hard','wet'])for(let stage=0;stage<=7;stage++){
    consider({engineType,body,tyre,bodyBuild:null,works:false,equipped:Object.fromEntries(Object.keys(PARTS).map(k=>[k,stage]))});
  }
  for(let pass=0;pass<8;pass++){
    const before=score,base=clone(best);
    for(const key of Object.keys(PARTS))for(const delta of [-1,1]){const b=clone(base);b.equipped[key]+=delta;if(normalizeBuild(b))consider(b);}
    if(score===before)break;
  }
  return best;
}
export function enterChampionship(p,id) {
  const previous=p.competitive.championships[id];
  if(previous?.active)return championshipEligibility(p,id,previous.build).eligible?previous:null;
  const build=buildSnapshot(p);if(!championshipEligibility(p,id,build).eligible)return null;
  const opponents=CHAMPIONSHIPS[id].maps.map((_,round)=>{
    const [low,high]=championshipTargets(id,round);
    return Array.from({length:5},(_,i)=>matchBuild(build,id,low+(high-low)*i/4));
  });
  const state={id:globalThis.crypto.randomUUID(),active:true,build:clone(build),opponents,results:[],paid:previous?.paid??0};
  p.competitive.championships[id]=state;return state;
}
export function championshipStandings(s) {
  return Array.from({length:6},(_,driver)=>({driver,points:s.results.reduce((a,o)=>a+SERIES_POINTS[o.indexOf(driver)],0),wins:s.results.filter(o=>o[0]===driver).length,final:s.results.at(-1)?.indexOf(driver)??driver}))
    .sort((a,b)=>b.points-a.points||b.wins-a.wins||a.final-b.final);
}
