import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Circuit} from '../src/track.js';
import {COMPETITIVE_EVENTS,COMPETITIVE_MAPS} from '../src/competitive-events.js';
import {makeRace,stepRace,recover,standings,STEP} from '../src/race.js';
import {initCompetitiveRace} from '../src/competitive-rules.js';
import {DRAG,dragBotInput,randomDragDelay,stepDragCrossing} from '../src/drag-race.js';
import {chargeDragEntry,snapshotResultContext,completedResult,applyCompletedResult} from '../src/competitive-results.js';
import {normalizeProfile} from '../src/profile.js';

const create=(id='drag201')=>{
  const r=makeRace(new Circuit(COMPETITIVE_MAPS[0]),{laps:99999});
  initCompetitiveRace(r,COMPETITIVE_EVENTS[id]);r.drag.random=()=>.5;return r;
};
const tickUntil=(race,predicate,max=15000)=>{
  for(let i=0;i<max&&!predicate(race);i++)stepRace(race,dragBotInput(race,race.player));
  assert.ok(predicate(race),JSON.stringify({phase:race.drag,cars:race.cars.map(c=>({s:c.progress,v:c.speed,stage:c.dragStage}))}));
};

test('strip is flat and straight through preparation, racing and shutdown without wrapping',()=>{
 const t=create().track;
 for(const s of [-60,-30,-3,0,201,402,600,750]){
  const p=t.sample(s,2.95);assert.equal(p.x,s);assert.equal(p.z,2.95);assert.equal(p.y,0);assert.equal(p.curve,0);
  assert.equal(t.project(p.x,p.z).s,s);
 }
 assert.equal(t.sample(900).x,750);assert.equal(t.sample(-100).x,-60);
 assert.ok(t.samples.every(p=>p.z===0&&p.tz===0&&p.tx===1));
});

test('burnout requires two seconds of brake and throttle in the box and holds the car',()=>{
 const r=create(),p=r.player;
 for(let i=0;i<90;i++)stepRace(r,{throttle:1,clutch:true,brake:1});
 assert.equal(p.burnoutSeconds,0);
 for(let i=0;i<90;i++)stepRace(r,{throttle:1,brake:1});
 assert.ok(p.burnoutSeconds>.99&&p.burnoutSeconds<1.01);assert.equal(p.progress,-22);assert.equal(p.speed,0);assert.ok(p.wheelspin>.5);
 for(let i=0;i<100;i++)stepRace(r,{throttle:1,brake:1});
 assert.equal(p.burnoutSeconds,2);assert.equal(p.dragStage,'staging');
 const outside=create();outside.player.x=outside.player.progress=-8;
 for(let i=0;i<200;i++)stepRace(outside,{throttle:1,brake:1});
 assert.equal(outside.player.burnoutSeconds,0);
});

test('both cars must park for a full second; randomized start resets when a car backs out',()=>{
 const r=create();tickUntil(r,r=>r.drag.phase==='armed');
 assert.ok(r.cars.every(c=>c.stageHeld>=1&&Math.abs(c.progress-DRAG.stage)<=DRAG.tolerance));
 assert.equal(r.drag.greenAt-r.time,4);
 const prior=r.drag.greenAt;
 for(let i=0;i<100&&r.drag.phase==='armed';i++)stepRace(r,{throttle:0,reverse:1,brake:0});
 assert.equal(r.drag.greenAt,null);assert.equal(r.drag.phase,'staging');
 tickUntil(r,r=>r.drag.phase==='armed');assert.ok(r.drag.greenAt>prior);
});

test('random delay has bounded endpoints and is independently sampled on every arming',()=>{
 assert.equal(randomDragDelay(()=>0),2);assert.equal(randomDragDelay(()=>1),6);
 const values=new Set(Array.from({length:20},()=>randomDragDelay()));
 assert.ok(values.size>1);assert.ok([...values].every(v=>v>=2&&v<=6));
});

test('armed false start disqualifies immediately; a crossing on green is legal',()=>{
 const r=create();tickUntil(r,r=>r.drag.phase==='armed');
 const p=r.player;p.progress=-2.4;
 stepDragCrossing(r,p,-2.6,STEP);
 assert.equal(p.falseStart,true);assert.equal(r.complete,true);assert.equal(standings(r)[0],r.cars[1]);
 const legal=create();legal.drag.greenAt=10;legal.drag.phase='racing';legal.time=10.05;
 legal.player.progress=-2.4;stepDragCrossing(legal,legal.player,-2.6,.1);
 assert.ok(Math.abs(legal.player.reaction)<1e-9);assert.equal(legal.player.falseStart,undefined);
});

test('recovery cannot skip preparation or reposition an armed car',()=>{
 const r=create(),before=r.player.progress;recover(r);assert.equal(r.player.progress,before);assert.equal(r.player.burnoutSeconds,0);
 tickUntil(r,r=>r.drag.phase==='armed');const state=JSON.stringify(r.drag),s=r.player.progress;
 recover(r);assert.equal(r.player.progress,s);assert.equal(JSON.stringify(r.drag),state);
});

for(const id of ['drag201','drag402'])test(id+' completes real preparation and timed finishes with correct fee and prize',()=>{
 const r=create(id),event=COMPETITIVE_EVENTS[id],p=normalizeProfile({credits:1000});
 assert.equal(chargeDragEntry(p,event,r),true);assert.equal(chargeDragEntry(p,event,r),false);
 assert.equal(p.credits,1000-event.entryFee);
 snapshotResultContext(p,r,'drag');tickUntil(r,r=>r.complete);
 assert.ok(r.cars.every(c=>c.finished&&c.elapsed>0&&c.reaction>=0&&c.finishSpeed>0&&!c.falseStart));
 // Set the player as the valid winner to exercise each event's result payout.
 r.player.finishTime=0;const result=completedResult(r,standings(r));
 assert.equal(applyCompletedResult(p,result).credits,event.prize);
 assert.equal(p.credits,1200);assert.equal(applyCompletedResult(p,result),null);
 const retry=create(id);assert.equal(chargeDragEntry(p,event,retry),true);assert.equal(p.credits,1200-event.entryFee);
});

test('insufficient funds, forfeits and disqualification cannot create payouts or records',()=>{
 const r=create(),p=normalizeProfile({credits:199});assert.equal(chargeDragEntry(p,r.competitive,r),false);assert.equal(p.credits,199);
 p.credits=1000;assert.equal(chargeDragEntry(p,r.competitive,r),true);snapshotResultContext(p,r,'drag');
 for(let i=0;i<1500&&!r.complete;i++)stepRace(r,{throttle:1});
 assert.equal(applyCompletedResult(p,completedResult(r,standings(r))),null);assert.equal(p.credits,800);assert.ok(Object.values(p.competitive.records).every(v=>v===null));
});

test('opponent disqualification awards the prize without inventing timing or a record',()=>{
 const r=create(),p=normalizeProfile({credits:1000});chargeDragEntry(p,r.competitive,r);snapshotResultContext(p,r,'drag');
 r.cars[1].progress=-2.4;stepDragCrossing(r,r.cars[1],-2.6,STEP);
 const reward=applyCompletedResult(p,completedResult(r,standings(r)));
 assert.equal(reward.credits,400);assert.equal(p.credits,1200);assert.ok(Object.values(p.competitive.records).every(v=>v===null));assert.equal(p.competitive.weekly.finishes,0);
});
