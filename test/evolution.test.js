import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ENGINE_STAGE_PRICES, PARTS, normalizeProfile, setPart, careerReward, resetCareerProgress, timeGoal, vehicleTune } from '../src/profile.js';
import { CAREER_LAPS, objectiveComplete } from '../src/career-objectives.js';
import { Circuit, COURSES } from '../src/track.js';
import { DRIVERS, makeRace, stepRace, recover, standings } from '../src/race.js';
import { BODY_CHARACTER, bodySurfaceGrip, stepBodyAbility, selectBodyBuild, applyBodyResult, masteryLevel, bodyLoadout, worksUnlocked } from '../src/body-career.js';
import { initSoloMode, stepSoloMode, soloRaceOptions, applySoloRecord, sampleGhost, GHOST_SAMPLE_LIMIT } from '../src/solo-modes.js';
import { validGhost, createGhostStore } from '../src/ghost-store.js';
import { createPowertrain, updatePowertrain } from '../src/engines.js';

const track=new Circuit(COURSES[0]);
const controls={throttle:0,steer:0,brake:0,reverse:0,clutch:false};
function mode(id) {const race=makeRace(track,soloRaceOptions(id,DRIVERS));initSoloMode(race,id,'stock / inline / medium');return race;}
function position(car,progress,lane=0,speed=0){const p=track.sample(progress,lane);Object.assign(car,{x:p.x,z:p.z,point:p,progress,furthest:progress,yaw:Math.atan2(-p.tx,-p.tz),vx:p.tx*speed,vz:p.tz*speed,speed});}
test('incremental upgrade prices use the exact engine curve and rounded category percentages',()=>{
  assert.deepEqual(ENGINE_STAGE_PRICES,[700,2200,5200,10000,16000,24000,34000]);
  for(const [key,ratio]of Object.entries({handling:.45,aero:.60,acceleration:.75,turbo:.9,nitro:.7,supercharger:1.05}))assert.deepEqual(PARTS[key].prices,ENGINE_STAGE_PRICES.map(p=>Math.round(p*ratio/50)*50));
  const p=normalizeProfile({credits:18100});for(let stage=1;stage<=4;stage++)assert.equal(setPart(p,'engine',stage),true);assert.equal(p.credits,0);
  setPart(p,'engine',0);setPart(p,'engine',4);assert.equal(p.credits,0);
  const short=normalizeProfile({credits:699});assert.equal(setPart(short,'engine',1),false);assert.equal(short.credits,699);
});
test('first-clear Career earnings put engine stage 4 in early Season 2 without season locks',()=>{
  const p=normalizeProfile();let affordable=0;
  for(let i=0;i<14;i++){
    careerReward(p,i,1,180,false,{contactCount:0,offTrackTime:0,overtakes:3,tyreWear:.1,completed:true,objective:'clean',cleanLaps:2});
    if(p.credits>=18100&&!affordable)affordable=i+1;
    if(i===3)assert.ok(p.credits<18100);
  }
  assert.equal(affordable,12);
  const rich=normalizeProfile({credits:200000});for(let i=1;i<=7;i++)assert.ok(setPart(rich,'engine',i));assert.ok(rich.records.every(r=>r===null));
});
test('legacy inventory and all records survive normalization with bounded new defaults',()=>{
  const before=normalizeProfile({credits:7891,owned:{engine:7,aero:3,turbo:4},equipped:{engine:5,aero:2},ownedBodies:['stock','fastback'],records:[{rank:1,time:280,course:0,stars:7}],quickRecords:[{bestTime:220,bestLap:70,wins:2,finishes:3}]});
  const after=normalizeProfile(JSON.parse(JSON.stringify(before)));assert.deepEqual(after,before);
  assert.equal(after.credits,7891);assert.equal(after.owned.engine,7);assert.equal(after.records[0].time,280);
  assert.equal(Object.hasOwn(after,'cameraView'),false);assert.ok(after.objectiveAwarded.every(v=>v===false));assert.equal(after.soloRecords.ghost.length,COURSES.length);
  const malformed=normalizeProfile({bodyCareer:{coupe:{branches:{},series:{},wins:Infinity}},soloRecords:{ghost:[{best:-1,medal:'platinum'}]}});
  assert.equal(malformed.bodyCareer.coupe.wins,0);assert.deepEqual(malformed.bodyCareer.coupe.branches,[]);assert.equal(malformed.soloRecords.ghost[0].best,null);
});
test('Career uses 2-lap targets while standard targets remain unchanged',()=>{
  assert.equal(CAREER_LAPS,2);assert.equal(timeGoal(COURSES[0]),COURSES[0].goalTime);
  assert.equal(timeGoal(COURSES[0],0),Math.round(COURSES[0].goalTime*2/3*1.047));
  assert.equal(makeRace(track).laps,3);assert.equal(makeRace(track,{laps:1}).laps,1);
});
test('each optional objective pays 100 once only on the first completed Career event',()=>{
  for(const [id,metrics]of Object.entries({clean:{cleanLaps:1},slipstream:{slipstreamSeconds:5},noNitro:{nitroUsed:false}})){
    const p=normalizeProfile();const r=careerReward(p,0,1,180,false,{...metrics,objective:id,completed:true});assert.equal(r.objectiveBonus,100);assert.equal(p.objectiveAwarded[0],true);
    const r2=careerReward(p,0,1,170,false,{...metrics,objective:id,completed:true});assert.equal(r2.objectiveBonus,0);
    resetCareerProgress(p);assert.equal(careerReward(p,0,1,180,false,{...metrics,objective:id,completed:true}).objectiveBonus,0);
    for(const flag of [{qualifying:true},{replay:true},{completed:false}]){
      const n=normalizeProfile();assert.equal(careerReward(n,0,1,180,false,{...metrics,objective:id,completed:true,...flag}).objectiveBonus,0);
    }
  }
  assert.equal(objectiveComplete('slipstream',{slipstreamSeconds:4.9}),false);assert.equal(objectiveComplete('noNitro',{nitroUsed:true}),false);
  const p=normalizeProfile({records:[{rank:4,time:350,course:0,stars:0}]});assert.equal(careerReward(p,0,1,180,false,{objective:'clean',cleanLaps:2,completed:true}).objectiveBonus,0);
});
test('real lap crossings track clean laps, recovery validity, nitro and slipstream independently',()=>{
  const race=makeRace(track),p=race.player;position(p,track.length-.1,0,20);p.started=true;p.lastLapAt=0;race.time=100;
  stepRace(race,controls,.02);assert.equal(p.lap,1);assert.equal(p.cleanLaps,1);assert.equal(p.lastGhostLapValid,true);
  recover(race);assert.equal(p.lapValid,false);assert.equal(p.ghostLapValid,false);
  p.recovery=0;position(p,2*track.length-.1,0,20);stepRace(race,controls,.02);assert.equal(p.lap,2);assert.equal(p.cleanLaps,1);assert.equal(p.lastGhostLapValid,false);assert.equal(p.ghostLapValid,true);
  const other=makeRace(track),q=other.player;position(q,100,0,20);position(other.cars[1],110,0,20);stepRace(other,{...controls,throttle:1,nitro:true},.02);
  assert.equal(q.nitroUsed,true);assert.ok(q.slipstreamSeconds>0);
});
test('drift formula, link multiplier, banking, chain loss and 90-second completion',()=>{
  const r=mode('drift'),p=r.player;position(p,100,0,20);p.lateral=6;
  for(let i=0;i<30;i++){r.time+=.1;stepSoloMode(r,.1);}assert.equal(r.solo.multiplier,1.25);assert.ok(r.solo.chain>230);
  p.lateral=0;for(let i=0;i<11;i++){r.time+=.1;stepSoloMode(r,.1);}assert.equal(r.solo.chain,0);assert.ok(r.solo.score>230);
  const bank=r.solo.score;p.lateral=6;r.time++;stepSoloMode(r,1);assert.ok(r.solo.chain>0);p.contactCount++;stepSoloMode(r,.1);assert.equal(r.solo.chain,0);assert.equal(r.solo.score,bank);
  p.contactCount=0;p.point.lane=10;stepSoloMode(r,1);assert.equal(r.solo.chain,0);
  p.point.lane=0;p.speed=-20;stepSoloMode(r,1);assert.equal(r.solo.chain,0);
  r.time=90;stepSoloMode(r,.01);assert.equal(r.solo.done,true);assert.equal(p.finished,true);
});
test('ghost laps recover validity after a spoiled lap and samples stay bounded',()=>{
  const r=mode('ghost'),p=r.player;p.started=true;p.lastLapAt=0;
  for(let i=1;i<=4000;i++){r.time=i/15;p.x=i;stepSoloMode(r,1/15);}
  assert.ok(r.solo.samples.length<=GHOST_SAMPLE_LIMIT);
  p.point.lane=10;stepSoloMode(r,.01);p.point.lane=0;p.lap=1;p.lapSplit=r.time;p.lastLapAt=r.time;p.lastGhostLapValid=false;stepSoloMode(r,.01);
  assert.equal(r.solo.bestLap,null);assert.equal(r.solo.invalid,false);
  r.time+=1;stepSoloMode(r,1);p.lap=2;p.lapSplit=60;p.lastGhostLapValid=true;p.lastLapAt+=60;r.time=p.lastLapAt;stepSoloMode(r,.01);
  assert.equal(r.solo.bestLap,60);assert.equal(validGhost(r.solo.bestGhost),true);
  const sampled=sampleGhost({time:2,samples:[[0,0,0,0,3.1],[2,10,4,6,-3.1]]},1);assert.equal(sampled[0],5);assert.ok(Math.abs(sampled[3])>3);assert.equal(sampleGhost(r.solo.bestGhost,61),null);
});
test('ghost storage is optional and validates bounded monotonic samples',async()=>{
  assert.equal(await createGhostStore(null).get(0),null);
  assert.equal(await createGhostStore({open(){throw Error('storage disabled')}}).get(0),null);
  assert.equal(validGhost({time:1,setup:'x',samples:[[0,0,0,0,0],[1,1,1,1,1]]}),true);
  assert.equal(validGhost({time:1,setup:'x',samples:[[0,0,0,0,0],[0,1,1,1,1]]}),false);
  assert.equal(validGhost({time:1,setup:'x',samples:Array(2000).fill([0,0,0,0,0])}),false);
});
test('elimination uses progress, breaks ties by starting grid and removes physics/collisions',()=>{
  const r=mode('elimination');for(const c of r.cars)c.progress=100;
  const last=[...r.cars].sort((a,b)=>b.gridRank-a.gridRank)[0];r.time=60;stepSoloMode(r,.01);assert.equal(last.eliminated,true);assert.equal(last.finishRank,6);assert.equal(r.solo.done,last===r.player);
  const survivor=mode('elimination');survivor.player.progress=10000;
  for(const t of [60,90,120,150,180]){survivor.time=t;stepSoloMode(survivor,.01);}
  assert.equal(survivor.solo.done,true);assert.equal(survivor.player.finishRank,1);assert.equal(survivor.solo.remaining,1);
  assert.equal(standings(survivor)[0],survivor.player);
  const eliminated=survivor.cars[1],x=eliminated.x;stepRace(survivor,controls,.1);assert.equal(eliminated.x,x);
});
test('pursuit wins at the checkpoint, busts when pinned and recedes after breaking free',()=>{
  const r=mode('pursuit'),p=r.player;position(p,100,0,0);position(r.cars[1],101,1,0);
  for(let i=0;i<40;i++){r.time+=.1;stepSoloMode(r,.1);}assert.ok(r.solo.bust>.5);assert.equal(r.solo.done,false);
  p.speed=15;for(let i=0;i<30;i++){r.time+=.1;stepSoloMode(r,.1);}assert.ok(r.solo.bust<.4);
  p.speed=0;for(let i=0;i<100;i++){r.time+=.1;stepSoloMode(r,.1);}assert.equal(r.solo.message,'BUSTED');assert.equal(p.finished,true);
  const escape=mode('pursuit');position(escape.player,escape.solo.distance+1,0,30);stepSoloMode(escape,.01);assert.equal(escape.solo.escaped,true);
  const off=mode('pursuit');position(off.player,off.solo.distance+1,10,30);stepSoloMode(off,.01);assert.equal(off.solo.done,false);
  const block=mode('pursuit');position(block.player,block.solo.blocks[0].progress,-5,20);stepSoloMode(block,.01);assert.ok(block.player.contactCount>0);assert.ok(block.solo.bust>0);
  const gap=mode('pursuit');position(gap.player,gap.solo.blocks[0].progress,gap.solo.blocks[0].gap,20);stepSoloMode(gap,.01);assert.equal(gap.player.contactCount,0);
});
test('all mode results pay nothing and save medals and PBs without touching other progress',()=>{
  for(const id of ['drift','ghost','elimination','pursuit']){
    const r=mode(id),profile=normalizeProfile({credits:1234,activeContract:'finish',racesCompleted:8});r.solo.done=true;r.solo.score=6500;r.solo.bestLap=COURSES[0].goalTime/3;r.solo.escaped=true;r.time=100;r.player.finishRank=1;
    const before=structuredClone(profile),result=applySoloRecord(profile,r,0);assert.equal(result.newBest,true);assert.equal(result.medal,'gold');
    const saved=profile.soloRecords;profile.soloRecords=before.soloRecords;assert.deepEqual(profile,before);profile.soloRecords=saved;
    assert.equal(applySoloRecord(profile,r,0),null);assert.deepEqual(normalizeProfile(profile).soloRecords,saved);
  }
});
test('body traits respect the fitted engine and the starter has no signature ability',()=>{
  const stock=vehicleTune({},'rotary'),comet=vehicleTune({body:'fastback'},'rotary'),apex=vehicleTune({body:'coupe'},'rotary'),rx=vehicleTune({body:'ravager'},'rotary');
  assert.ok(comet.torque>stock.torque&&comet.topSpeed>stock.topSpeed&&comet.steering<stock.steering);assert.equal(comet.powertrain.id,'rotary');assert.ok(comet.powertrain.launchGrip<stock.powertrain.launchGrip);
  assert.ok(apex.steering>stock.steering);assert.ok(bodySurfaceGrip(apex,'asphalt')>1&&bodySurfaceGrip(apex,'mud')<1);
  assert.ok(rx.stability>stock.stability&&rx.steering<stock.steering);assert.ok(bodySurfaceGrip(rx,'mud',true)>bodySurfaceGrip(rx,'mud'));
  assert.equal(BODY_CHARACTER.stock.ability,null);
});
test('body abilities have cooldowns and rapid shift removes actual manual and automatic torque cuts',()=>{
  for(const body of ['fastback','coupe','ravager']){
    const race=makeRace(track,{tune:vehicleTune({body})}),p=race.player;stepBodyAbility(p,{ability:true},.01);assert.equal(p.ability.uses,1);assert.ok(p.ability.active>0);
    stepBodyAbility(p,{ability:true},1);assert.equal(p.ability.uses,1);stepBodyAbility(p,{},30);stepBodyAbility(p,{ability:true},.01);assert.equal(p.ability.uses,2);
    p.tune = { ...p.tune, boostDisabled: true };
    stepBodyAbility(p,{ability:true},.01);assert.equal(p.ability.active,0);
  }
  for(const manual of [false,true]){
    const active=makeRace(track,{tune:vehicleTune({body:'coupe'})}).player;active.power=createPowertrain(active.tune.powertrain);active.power.manual=manual;active.power.throttle=1;
    const regular=structuredClone(active),speed=active.tune.powertrain.gears[0]*.96,input={...controls,throttle:1,gearShift:1};
    active.ability={active:4,cooldown:20,uses:1};const a=updatePowertrain(active,input,speed,.01),b=updatePowertrain(regular,input,speed,.01);
    assert.equal(active.power.gear,2);assert.equal(regular.power.gear,2);assert.ok(a>b*5);assert.equal(active.power.lastShift,1);
  }
});
test('mastery, exclusive series, two purchased branches and works upgrades persist without duplicate result awards',()=>{
  const p=normalizeProfile({credits:9000,ownedBodies:['stock','fastback'],body:'fastback'});
  assert.equal(selectBodyBuild(p,'fastback','drag'),true);assert.equal(p.credits,7200);assert.equal(selectBodyBuild(p,'fastback','touring'),true);assert.equal(p.credits,5400);selectBodyBuild(p,'fastback','drag');assert.equal(p.credits,5400);assert.equal(bodyLoadout(p).bodyBuild,'drag');
  for(const league of ['comet-1','comet-2','comet-duel']){
    const r=makeRace(track,{tune:vehicleTune({body:'fastback'})});r.league=league;r.player.finished=true;r.player.cleanLaps=2;r.player.ability={uses:4};applyBodyResult(p,r,1);assert.deepEqual(applyBodyResult(p,r,1),[]);
  }
  assert.equal(masteryLevel(p,'fastback'),5);assert.equal(worksUnlocked(p,'fastback'),true);p.bodyCareer.fastback.works=true;assert.equal(bodyLoadout(p).works,true);
  const old=structuredClone(p.bodyCareer),solo=mode('drift');solo.player.tune.body='fastback';solo.player.finished=true;applyBodyResult(p,solo,1);assert.deepEqual(p.bodyCareer,old);assert.deepEqual(normalizeProfile(p).bodyCareer,old);
});
