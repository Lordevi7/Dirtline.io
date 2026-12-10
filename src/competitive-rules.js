import { initDragRace, stepDragCrossing } from './drag-race.js';
export function initCompetitiveRace(race,event) {
  race.competitive=event;
  for(const car of race.cars){
    car.verticalY=car.point.y;car.verticalVelocity=0;car.grounded=true;
  }
  race.complete=false;
  if(event.mode==='drag')initDragRace(race);
}
export function prepareCompetitiveCar(race,car,input) {
  if(!race.competitive)return input;
  if(race.competitive.mode==='drag')return {...input,steer:0,handbrake:false,drift:false};
  return input;
}
export function stepVertical(car,dt,ground) {
  if(car.grounded){
    if(car.verticalY-ground>.18&&car.speed>7){car.grounded=false;car.verticalVelocity=Math.max(0,car.speed*car.grade);}
    else {car.verticalVelocity=0;car.verticalY=ground;}
  }
  if(!car.grounded){car.verticalVelocity-=9.81*dt;car.verticalY+=car.verticalVelocity*dt;
    if(car.verticalY<=ground){car.verticalY=ground;car.verticalVelocity=0;car.grounded=true;car.landingSerial=(car.landingSerial||0)+1;}}
}
export function stepCompetitiveCar(race,car,oldProgress,dt) {
  const event=race.competitive;if(!event)return;
  if(event.mode==='championship')car.verticalY=car.point.y;
  const delta=car.progress-oldProgress;
  if(event.mode==='drag'){
    stepDragCrossing(race,car,oldProgress,dt);
  } else if(event.mode==='rallycross'){
    const valid=delta>0&&delta<Math.max(5,car.speed*dt*3)&&car.recovery===0;
    const jump=race.track.course.jump,jumpGate=jump?.since*race.track.length;
    if(valid&&jump&&oldProgress<jumpGate&&car.progress>=jumpGate){car.grounded=false;car.verticalVelocity=Math.sqrt(2*9.81*jump.height);}
    stepVertical(car,dt,car.point.y);
  }
}
export function competitiveComplete(race) {
  if(!race.competitive)return race.player.finished;
  race.complete=race.cars.every(c=>c.finished);return race.complete;
}
