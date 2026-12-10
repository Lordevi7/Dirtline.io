import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeProfile,vehicleTune} from '../src/profile.js';
import {Circuit} from '../src/track.js';
import {makeRace,stepRace,botInput,STEP,recover,standings} from '../src/race.js';
import {COMPETITIVE_MAPS,COMPETITIVE_EVENTS,CHAMPIONSHIPS,ENGINE_SERIES,championshipOpponents} from '../src/competitive-events.js';
import {buildSnapshot,buildValue,buildTune,championshipEligibility,enterChampionship,championshipStandings,performanceRatio} from '../src/competitive-builds.js';
import {initCompetitiveRace,stepCompetitiveCar,stepVertical,prepareCompetitiveCar} from '../src/competitive-rules.js';
import {localWeek,syncWeek,weeklyGoals} from '../src/competitive-state.js';
import {snapshotResultContext,completedResult,applyCompletedResult} from '../src/competitive-results.js';
import {ENGINES,createPowertrain,rpmSpecification,stagePowertrain} from '../src/engines.js';
import {puristTune} from '../src/purist.js';
import {dragBotInput} from '../src/drag-race.js';
const date=new Date(2026,11,8,12);
const input={throttle:1,brake:0,reverse:0,steer:0};
const create=(id='drag201')=>{const e=COMPETITIVE_EVENTS[id],track=new Circuit(COMPETITIVE_MAPS.find(m=>m.id===e.maps[0])),race=makeRace(track,{laps:e.laps??99999,drivers:id.startsWith('drag')?undefined:undefined});initCompetitiveRace(race,e);if(e.mode==='drag')race.cars=race.cars.slice(0,2);return race;};
test('old saves receive independent competitive defaults without losing inventory or credits',()=>{
 const p=normalizeProfile({credits:9876,owned:{engine:4},equipped:{engine:3}});assert.equal(p.credits,9876);assert.equal(p.equipped.engine,3);assert.equal(p.competitive.championships.budget.active,false);assert.equal(p.competitive.weekly.finishes,0);
});
test('valuation counts fitted catalogue stages and packages, excluding inventory and cosmetics',()=>{
 const p=normalizeProfile({owned:{engine:7},equipped:{engine:1}}),b=buildSnapshot(p);assert.equal(buildValue(b).total,900);
 b.body='fastback';b.bodyBuild='drag';assert.equal(buildValue(b).total,12700);b.works=true;assert.equal(buildValue(b).total,Infinity);
 b.works=false;b.tyre='rally';assert.equal(championshipEligibility(p,'budget',b).eligible,false);
 const base=buildValue(buildSnapshot(p));assert.equal(base.items.find(i=>i.label.startsWith('Engine')).value,700);
});
test('budget uses inclusive boundary and engine series require owned corresponding engines',()=>{
 const p=normalizeProfile();assert.equal(championshipEligibility(p,'budget').eligible,true);assert.equal(championshipEligibility(p,'rotary').eligible,false);
 const b=buildSnapshot(p);b.engineType='rotary';assert.equal(championshipEligibility(p,'rotary',b).eligible,false);
 p.ownedEngines.push('rotary');assert.equal(championshipEligibility(p,'rotary',b).eligible,true);
 b.engineType='w';assert.equal(championshipEligibility(null,'rotary',b,false).eligible,false);
});
for(const id of Object.keys(CHAMPIONSHIPS))test(id+' saves locked builds and legal progressively equipped opponents',()=>{
 const p=normalizeProfile({engineType:id==='budget'?'inline':id,ownedEngines:Object.keys(ENGINES),owned:{engine:2,handling:2,acceleration:2,aero:2,turbo:2,nitro:2,supercharger:2},equipped:{engine:1,handling:1,acceleration:1,aero:1,turbo:1,nitro:1,supercharger:1}});
 const s=enterChampionship(p,id);assert.ok(s);const locked=structuredClone(s.build);p.equipped.engine=2;p.engineType='w';assert.deepEqual(enterChampionship(p,id).build,locked);
 let previous=0;for(const round of s.opponents){assert.equal(round.length,5);const average=round.reduce((a,b)=>{assert.equal(championshipEligibility(null,id,b,false).eligible,true);return a+performanceRatio(b,locked)},0)/5;assert.ok(average>=previous-.005);previous=average;}
 assert.ok(Math.abs(previous-1)<.06);assert.deepEqual(normalizeProfile(p).competitive.championships[id].build,locked);
 assert.equal(s.opponents.length,CHAMPIONSHIPS[id].maps.length);
});

test('each engine has five distinct three-lap rounds with its dedicated fifth-race finale',()=>{
 const finales=['Loire Valley Straight','Temple of Speed','Crimson Hill Circuit','Rising Sun Crossover','Black Forest Gauntlet'];
 assert.deepEqual([...ENGINE_SERIES].sort(),Object.keys(ENGINES).sort());
 for(const [index,id] of ENGINE_SERIES.entries()){
  const event=COMPETITIVE_EVENTS[id];assert.equal(event.engine,id);assert.equal(event.maps.length,5);assert.equal(event.laps,3);assert.equal(new Set(event.maps).size,5);
  assert.equal(COMPETITIVE_MAPS.find(map=>map.id===event.maps[4]).name,finales[index]);
  for(let round=0;round<5;round++){const opponent=championshipOpponents(id,round);assert.ok(Number.isFinite(opponent.skill)&&Number.isFinite(opponent.cornering));}
 }
});

test('engine unlocks and fitting are enforced for every family including resumed entries',()=>{
 for(const id of ENGINE_SERIES){
  const p=normalizeProfile(),build={...buildSnapshot(p),engineType:id};
  assert.equal(championshipEligibility(p,id,build).eligible,id==='inline');
  if(id!=='inline')p.ownedEngines.push(id);
  assert.equal(championshipEligibility(p,id).eligible,id==='inline');
  p.engineType=id;assert.ok(championshipEligibility(p,id).eligible);
  assert.ok(enterChampionship(p,id));
  p.engineType=id==='inline'?'rotary':'inline';assert.ok(enterChampionship(p,id),'saved build is restored');
  p.ownedEngines=p.ownedEngines.filter(engine=>engine!==id);assert.equal(enterChampionship(p,id),null);
 }
});

test('five-round runs resume across saves and pay their podium only after the finale',()=>{
 let p=normalizeProfile();let s=enterChampionship(p,'inline');const run=s.id;
 for(let round=0;round<5;round++){
  const result={id:'engine-round-'+round,mode:'championship',completed:true,rank:1,series:'inline',seriesRun:run,round,order:[0,1,2,3,4,5],metrics:{time:200}};
  assert.ok(applyCompletedResult(p,result,date));assert.equal(applyCompletedResult(p,result,date),null);
  p=normalizeProfile(p);s=p.competitive.championships.inline;
  assert.equal(s.results.length,round+1);assert.equal(s.active,round<4);assert.equal(s.paid,round<4?0:3000);
 }
 assert.equal(p.credits,4075);assert.equal(enterChampionship(p,'inline').paid,3000);
});

test('legacy three-round engine saves retain their results, opponents and paid prizes',()=>{
 for(const id of ['rotary','w'])for(const active of [true,false]){
  let p=normalizeProfile({ownedEngines:['inline',id],engineType:id});const s=enterChampionship(p,id);
  s.opponents=s.opponents.slice(0,3);s.results=Array.from({length:active?2:3},()=>[0,1,2,3,4,5]);s.active=active;s.paid=active?0:3000;
  const saved=structuredClone(s);p=normalizeProfile(p);const restored=p.competitive.championships[id];
  assert.equal(restored.active,active);assert.deepEqual(restored.results,saved.results);assert.equal(restored.paid,saved.paid);
  assert.equal(restored.opponents.length,5);assert.deepEqual(restored.opponents.slice(0,3),saved.opponents);assert.equal(restored.id,saved.id);
  assert.deepEqual(normalizeProfile(p),p);
 }
});

test('crossover branches stay separated in height and projection without advancing to the other branch',()=>{
 const track=new Circuit(COMPETITIVE_MAPS.find(map=>map.id==='inline-rising'));
 const upper=track.project(0,0,track.length*.2725),lower=track.project(0,0,track.length*.7627);
 assert.ok(upper.y-lower.y>8);assert.ok(Math.abs(upper.s-lower.s)>track.length*.4);
 assert.ok(track.groundHeight(0,0,upper)<lower.y+.5);
 const r=makeRace(track,{laps:3});initCompetitiveRace(r,COMPETITIVE_EVENTS.inline);
 r.player.point=upper;stepCompetitiveCar(r,r.player,r.player.progress,STEP);assert.equal(r.player.verticalY,upper.y);
 for(const [index,point] of [upper,lower].entries()){
  const car=r.cars[index];Object.assign(car,{point,x:point.x,z:point.z,progress:point.s,furthest:point.s,vx:0,vz:0,speed:0,recovery:0});
 }
 for(const car of r.cars.slice(2)){car.finished=true;car.finishTime=100;}
 stepRace(r,{throttle:0,brake:0,reverse:0,steer:0});
 assert.equal(r.cars[0].collisionSerial,0);assert.equal(r.cars[1].collisionSerial,0);
});
test('standings use points, then wins, then the final round',()=>{
 const s={results:[[0,1,2,3,4,5],[1,0,2,3,4,5]]};assert.equal(championshipStandings(s)[0].driver,1);
});
test('weekly local Mondays, rollback protection and deterministic presentation',()=>{
 assert.equal(localWeek(new Date(2026,11,6,23,59)),'2026-11-30');assert.equal(localWeek(new Date(2026,11,7,0,0)),'2026-12-07');
 const p=normalizeProfile();syncWeek(p,date);p.competitive.weekly.finishes=4;syncWeek(p,new Date(2026,10,1));assert.equal(p.competitive.weekly.week,'2026-12-07');assert.equal(p.competitive.weekly.finishes,4);
 assert.deepEqual(weeklyGoals(p,date),weeklyGoals(p,date));syncWeek(p,new Date(2026,11,14));assert.equal(p.competitive.weekly.finishes,0);
});
test('completed results count simultaneous goals once, preserve start engine, and reject week changes and excluded modes',()=>{
 const p=normalizeProfile();syncWeek(p,date);
 const result=i=>({id:'race-'+i,mode:'race',completed:true,rank:1,engine:'inline',week:localWeek(date),nitroUsed:false,metrics:{time:40}});
 for(let i=0;i<5;i++)applyCompletedResult(p,result(i),date);assert.equal(p.credits,3500);assert.deepEqual(p.competitive.weekly.paid.sort(),['finishes','inline','noNitro']);
 assert.equal(applyCompletedResult(p,result(1),date),null);assert.equal(p.credits,3500);
 for(const mode of ['ghost','pursuit','drift','timeTrial'])applyCompletedResult(p,{...result(mode),mode},date);
 applyCompletedResult(p,result('late'),new Date(2026,11,14));assert.equal(p.competitive.weekly.finishes,0);
 assert.equal(applyCompletedResult(p,{...result('qualifying'),qualifying:true},date),null);
});
test('series results resume and award completion and podium improvements once',()=>{
 const p=normalizeProfile(),s=enterChampionship(p,'budget');
 for(let round=0;round<3;round++){const r={id:'series-'+round,mode:'championship',completed:true,rank:1,series:'budget',seriesRun:s.id,round,order:[0,1,2,3,4,5],metrics:{time:40}};applyCompletedResult(p,r,date);assert.equal(applyCompletedResult(p,r,date),null);}
 assert.equal(s.active,false);assert.equal(s.paid,3000);assert.equal(p.credits,3645);const next=enterChampionship(p,'budget');assert.equal(next.paid,3000);
});
test('drag false starts lose immediately and clutch revving does not complete burnout',()=>{
 const race=create();for(let i=0;i<1500&&!race.player.finished;i++)stepRace(race,input);assert.equal(race.player.falseStart,true);assert.equal(race.complete,true);
 const staged=create();for(let i=0;i<200;i++)stepRace(staged,{...input,clutch:true});assert.equal(staged.player.falseStart,undefined);assert.equal(staged.player.burnoutSeconds,0);assert.ok(staged.player.power.rpm>1000);
 const close=create();close.drag.phase='racing';close.drag.greenAt=0;close.time=10;const p=close.player;p.progress=199.5;p.reaction=.2;p.speed=40;stepCompetitiveCar(close,p,197.5,.1);assert.ok(Math.abs(p.finishTime-9.95)<1e-10);assert.ok(Math.abs(p.elapsed-9.75)<1e-10);
});
for(const id of ['drag201','drag402'])test(`${id} is a playable two-lane race with an AI finish`,()=>{
 const r=create(id);let playerFalseStart=false;
 for(let i=0;i<12000&&!r.cars.every(c=>c.finished);i++){
   stepRace(r,{...dragBotInput(r,r.player),steer:1});
   playerFalseStart ||= Boolean(r.player.falseStart);
 }
 assert.equal(playerFalseStart,false);assert.ok(r.cars.every(c=>c.finished),r.cars.map(c=>c.progress));
 assert.ok(r.cars.every(c=>c.finishSpeed>0));assert.ok(new Set(r.cars.map(c=>c.dragLane)).size===2);
});
test('rallycross stays on one continuous circuit without special lap state',()=>{
 const r=create('rallycross');
 assert.equal(r.player.route,undefined);
 assert.equal(r.player.checkpoint,undefined);
});
test('airborne vertical state lands and physics cannot apply wheel traction or braking in flight',()=>{
 const r=create('rallycross'),c=r.player;c.grounded=false;c.verticalY=c.point.y+3;c.verticalVelocity=0;c.vx=20;c.vz=0;c.speed=20;
 const vx=c.vx;stepRace(r,{...input,brake:1});assert.equal(c.vx,vx);assert.equal(c.grip,0);
 for(let i=0;i<300;i++)stepVertical(c,STEP,c.point.y);assert.equal(c.grounded,true);assert.equal(c.verticalY,c.point.y);
});
test('idle, induction-specific gauges and redlines follow the engine with immediate supercharger torque',()=>{
 for(const id of Object.keys(ENGINES)){const t=vehicleTune({},id),car={tune:t,power:createPowertrain(t.powertrain)};assert.equal(car.power.rpm,1000);stagePowertrain(car,false,false,1);assert.equal(car.power.rpm,1000);assert.ok(t.powertrain.gaugeMax>t.powertrain.redline);assert.equal(puristTune(t).powertrain.redline,rpmSpecification(id,false).redline);
   const na=vehicleTune({turbo:0,supercharger:0},id),turbo=vehicleTune({turbo:1},id),supercharged=vehicleTune({turbo:0,supercharger:1},id);
   assert.equal(na.powertrain.redline,rpmSpecification(id,Boolean(ENGINES[id].factoryTurbo)).redline);
   assert.equal(turbo.induction.turbo,true);assert.equal(supercharged.induction.supercharger,true);
   assert.equal(supercharged.powertrain.redline,rpmSpecification(id,true).redline);assert.ok(supercharged.superTorque>0);
 }
});
for(const map of COMPETITIVE_MAPS.filter(m=>!m.drag))test(map.name+' is playable by the player controller and all AI entrants',()=>{
 const event=Object.values(COMPETITIVE_EVENTS).find(event=>event.maps.includes(map.id));
 const track=new Circuit(map),tune=vehicleTune({engine:2,handling:2},event.engine??'inline');
 const r=makeRace(track,{laps:event.laps,opponents:{pace:1,skill:.85,cornering:16},tune,opponentTunes:Array.from({length:5},()=>tune)});
 initCompetitiveRace(r,event);
 for(let tick=0;tick<90*600&&!r.cars.every(c=>c.finished);tick++){
   stepRace(r,botInput(r,r.player,STEP));
 }
 assert.ok(r.cars.every(c=>c.finished),JSON.stringify(r.cars.map(c=>({i:c.index,lap:c.lap,progress:c.progress}))));
});
