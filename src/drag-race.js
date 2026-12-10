// A custom five-light start on a straight drag strip. All times use simulation time.
export const DRAG = Object.freeze({front:2.5, stage:-3, tolerance:.35, hold:1, burnout:2, minDelay:2, maxDelay:6});

export function randomDragDelay(random = () => {
  const word = new Uint32Array(1);
  globalThis.crypto.getRandomValues(word);
  return word[0] / 4294967296;
}) {
  return DRAG.minDelay + Math.max(0, Math.min(1, random())) * (DRAG.maxDelay-DRAG.minDelay);
}

export function initDragRace(race, random) {
  race.cars = race.cars.slice(0,2);
  race.time = 0;
  race.drag = {phase:'burnout', greenAt:null, random, winner:null};
  for (const car of race.cars) {
    const lane = car === race.player ? -2.95 : 2.95, p = race.track.sample(-22,lane);
    Object.assign(car,{x:p.x,z:p.z,point:p,yaw:-Math.PI/2,progress:-22,furthest:-22,
      vx:0,vz:0,speed:0,dragLane:lane,reaction:null,elapsed:null,finishSpeed:null,
      burnoutSeconds:0,burningOut:false,stageHeld:0,dragStage:'burnout'});
  }
}

export function dragBotInput(race, car) {
  if (race.drag.phase === 'racing') return {throttle:race.time-race.drag.greenAt>.18+car.index*.025?1:0,brake:0};
  if (car.dragStage === 'burnout') return {throttle:1,brake:1};
  if (race.drag.phase === 'armed' || car.dragStage === 'staged') return {throttle:0,brake:1};
  const error = DRAG.stage-car.progress;
  const target = Math.max(-1.5,Math.min(3,error*1.5));
  if (Math.abs(error)<.12 && Math.abs(car.speed)<.4) return {throttle:0,brake:1};
  return {throttle:Number(target>0 && car.speed<target-.08),
    reverse:Number(target<0 && car.speed>target+.08),
    brake:Number(target>=0?car.speed>target:car.speed<target)};
}

export function prepareDragInput(race,car,input,dt) {
  const controls = {throttle:0,reverse:0,brake:0,clutch:false,...input,steer:0,handbrake:false,drift:false};
  car.burningOut = car.dragStage==='burnout' && car.progress>=-30 && car.progress<=-10
    && controls.throttle>0 && controls.brake>0 && !controls.clutch && !controls.reverse;
  if (car.burningOut) {
    car.burnoutSeconds = Math.min(DRAG.burnout,car.burnoutSeconds+dt);
    // Rev freely while the front brakes hold the car and driven tires spin.
    controls.clutch=true;
  }
  if (race.drag.phase!=='racing') {controls.nitro=false;controls.ability=false;controls.launch=false;}
  return controls;
}

export function disqualifyDrag(race,car) {
  car.falseStart=true;car.finished=true;car.finishTime=1000000;
  const other=race.cars.find(c=>c!==car);
  other.finished=true;other.finishTime=0;other.winByDisqualification=true;
  race.drag.winner=other.index;race.drag.phase='results';race.complete=true;
}

export function stepDragCrossing(race,car,oldProgress,dt) {
  const oldFront=oldProgress+DRAG.front, front=car.progress+DRAG.front;
  const delta=front-oldFront;
  if (car.reaction===null && oldFront<0 && front>=0) {
    const crossedAt=race.time-dt+dt*(-oldFront/delta);
    if (race.drag.greenAt===null || crossedAt<race.drag.greenAt) {disqualifyDrag(race,car);return;}
    car.reaction=crossedAt-race.drag.greenAt;
  }
  const distance=race.competitive.distance;
  if (car.reaction!==null && oldFront<distance && front>=distance) {
    car.finishTime=race.time-dt+dt*((distance-oldFront)/delta)-race.drag.greenAt;
    car.elapsed=car.finishTime-car.reaction;car.finishSpeed=car.speed*3.6;car.finished=true;
  }
}

export function stepDragStaging(race,dt) {
  if (race.drag.phase==='racing' || race.drag.phase==='results') return;
  for (const car of race.cars) {
    if (car.burnoutSeconds>=DRAG.burnout && car.dragStage==='burnout') car.dragStage='staging';
    if (car.dragStage==='burnout') continue;
    const parked=Math.abs(car.progress-DRAG.stage)<=DRAG.tolerance && Math.abs(car.speed)<.3;
    car.stageHeld=parked?car.stageHeld+dt:0;
    car.dragStage=car.stageHeld>=DRAG.hold?'staged':'staging';
  }
  const ready=race.cars.every(c=>c.dragStage==='staged');
  if (ready && race.drag.phase!=='armed') {
    race.drag.phase='armed';race.drag.greenAt=race.time+randomDragDelay(race.drag.random);
  } else if (!ready) {
    race.drag.greenAt=null;
    race.drag.phase=race.cars.some(c=>c.dragStage==='burnout')?'burnout':'staging';
  }
}

export function dragPrompt(race) {
  const car=race.player;
  if (race.drag.phase==='armed') return ['HOLD POSITION','Wait for all five lights to turn green.'];
  if (race.drag.phase==='racing') return ['GO!','Full throttle • first across the finish wins'];
  if (car.dragStage==='burnout') return ['HEAT YOUR TIRES',car.progress < -30 || car.progress > -10
    ? 'Return to the burnout box behind the start.' : 'Hold W + Space for 2 seconds • release clutch'];
  if (car.dragStage==='staged') return ['STAGED','Hold the brake • waiting for the other lane'];
  const error=DRAG.stage-car.progress;
  return ['PARK AT THE START',Math.abs(error)<=DRAG.tolerance
    ? 'Space: brake and hold still for 1 second' : error>0 ? `W: move forward ${error.toFixed(1)} m • Space: brake` : `S: reverse ${(-error).toFixed(1)} m • Space: brake`];
}
