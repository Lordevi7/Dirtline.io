import fs from 'node:fs';
import { makeRace, botInput, stepRace, STEP } from '../src/race.js';
import { Circuit, COURSES } from '../src/track.js';
import { vehicleTune } from '../src/profile.js';
import { ENDURANCE_EVENTS, averageWear } from '../src/endurance.js';
const report=[];
for(const event of ENDURANCE_EVENTS.filter(event=>!process.argv[2]||event.id===process.argv[2])){
  const race=makeRace(new Circuit(COURSES[event.course]),{tune:vehicleTune({tyre:'hard'}),modifiers:{endurance:true,wearPerLap:event.wearPerLap},laps:event.laps});
  race.player.pace=race.player.tune.topSpeed;
  for(let tick=0;tick<event.laps*300/STEP&&race.cars.some(car=>car.finishTime===null);tick++)stepRace(race,botInput(race,race.player,STEP));
  const cars=race.cars.map(car=>({name:car.driver.name,lap:car.lap,time:car.finishTime,wear:averageWear(car)}));
  const passed=race.cars.every(car=>car.finishTime!==null&&car.tyreWear.every(wear=>Number.isFinite(wear)));
  report.push({event:event.id,passed,cars});console.log(JSON.stringify({event:event.id,passed,cars}));
}
fs.writeFileSync(process.argv[2]?'artifacts/endurance-'+process.argv[2]+'-report.json':'artifacts/endurance-race-report.json',JSON.stringify({passed:report.every(event=>event.passed),report},null,2));if(report.some(event=>!event.passed))process.exitCode=1;
