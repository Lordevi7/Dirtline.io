import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {vehicleTune} from '../src/profile.js';
import {stagePowertrain} from '../src/engines.js';
import * as currentRace from '../src/race.js';
import {Circuit,COURSES} from '../src/track.js';

// Reconstruct these two modules before this change without mutating the worktree.
const root=path.resolve('src');
const moduleFrom=async (file,undo)=>{
  let source=undo(fs.readFileSync(path.join(root,file),'utf8'));
  source=source.replace(/(from\s+['"])(\.\/[^'"]+)(['"])/g,(_,start,relative,end)=>start+pathToFileURL(path.resolve(root,relative)).href+end);
  source=source.replace("from 'three'",`from '${import.meta.resolve('three')}'`);
  return import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
};
const beforeRace=await moduleFrom('race.js',source=>source.replace("    if(race.competitive?.mode==='championship')car.verticalY=car.point.y;\n",''));
const beforeTrack=await moduleFrom('track.js',source=>source
  .replace(' + this.bridgeHeight(s);',';')
  .replace(' - this.bridgeHeight(closest.s)',''));
function launch(race,Track){
  const track=new Track(COURSES[0]),tune=vehicleTune({},'rotary');
  const staged=race.makeRace(track,{tune}),cold=race.makeRace(track,{tune});
  for(let tick=0;tick<90;tick++)stagePowertrain(staged.player,true,true,race.STEP);
  for(let tick=0;tick<72;tick++)for(const run of [staged,cold])race.stepRace(run,{throttle:1,reverse:0,steer:0,brake:0,handbrake:true});
  return {staged:staged.player.speed,cold:cold.player.speed,ratio:staged.player.speed/cold.player.speed};
}
const report={before:launch(beforeRace,beforeTrack.Circuit),after:launch(currentRace,Circuit),requiredRatio:1.10};
assert.deepEqual(report.after,report.before);
assert.ok(report.before.ratio<report.requiredRatio);
fs.writeFileSync('artifacts/engine-series-launch-baseline.json',JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
