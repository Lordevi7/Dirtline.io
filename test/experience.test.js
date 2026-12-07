import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizeProfile, EVENTS, resetCareerProgress, vehicleTune } from '../src/profile.js';
import { averageWear, enduranceEvent, enduranceGrip, enduranceReward, ENDURANCE_EVENTS } from '../src/endurance.js';
import { DEFAULT_GARAGE_STYLE, garageAwards, setGarageStyle } from '../src/experience.js';
import { makeRace, stepRace } from '../src/race.js';
import { Circuit, COURSES } from '../src/track.js';
import { photoFilename } from '../src/photo-mode.js';
const idle={throttle:0,brake:0,steer:0,reverse:0};
const endurance=(course=0)=>makeRace(new Circuit(COURSES[course]),{modifiers:{endurance:true,wearPerLap:.12},laps:6});
test('new experience fields migrate without resetting the saved driver build',()=>{
  const p=normalizeProfile({credits:1500,owned:{handling:3},equipped:{handling:2},team:{name:'Gravel Works'}});
  assert.equal(p.credits,1500);assert.equal(p.equipped.handling,2);assert.deepEqual(p.garageStyle,DEFAULT_GARAGE_STYLE);assert.equal(Object.keys(p.enduranceRecords).length,3);assert.deepEqual(normalizeProfile(p),p);
  const bad=normalizeProfile({garageStyle:{brightness:Infinity,lighting:'bad',decor:'bad'},garageTrophies:['bad','season-1','season-1']});
  assert.deepEqual(bad.garageStyle,DEFAULT_GARAGE_STYLE);assert.deepEqual(bad.garageTrophies,['season-1']);
});
test('endurance events are longer, reward separate records and pay first-win trophy bonuses once',()=>{
  assert.deepEqual(ENDURANCE_EVENTS.map(e=>e.laps),[6,9,12]);const p=normalizeProfile(null);
  for(const args of [['bad',1,100],['ridge-6',0,100],['ridge-6',7,100],['ridge-6',1,-1]])assert.equal(enduranceReward(p,...args),null);
  const first=enduranceReward(p,'ridge-6',1,600);assert.equal(first.credits,2250);assert.equal(first.firstWin,true);
  const repeat=enduranceReward(p,'ridge-6',3,630);assert.equal(repeat.firstWin,false);assert.equal(p.enduranceRecords['ridge-6'].rank,1);assert.equal(p.enduranceRecords['ridge-6'].time,600);
  assert.equal(p.records[0],null);assert.ok(garageAwards(p,EVENTS).some(a=>a.id==='ridge-6'));assert.deepEqual(normalizeProfile(p),p);
});
test('garage appearance is free, validates atomic changes and champion banners require an earned trophy',()=>{
  const p=normalizeProfile(null);assert.equal(setGarageStyle(p,{banner:'champion'},EVENTS),false);
  for(const patch of [{brightness:0},{brightness:141},{lighting:'missing'},{trophies:'yes'},JSON.parse('{"__proto__":"bad"}')])assert.equal(setGarageStyle(p,patch,EVENTS),false);
  assert.ok(setGarageStyle(p,{lighting:'sunset',brightness:125,banner:'team',decor:'lounge'},EVENTS));assert.equal(p.credits,0);assert.equal(p.garageStyle.brightness,125);
  enduranceReward(p,'coast-12',1,1600);assert.ok(setGarageStyle(p,{banner:'champion'},EVENTS));p.garageTrophies=garageAwards(p,EVENTS).map(a=>a.id);resetCareerProgress(p);
  assert.ok(garageAwards(normalizeProfile(p),EVENTS).some(a=>a.id==='coast-12'));assert.equal(p.garageStyle.decor,'lounge');
});
test('Career season trophies require all ten goals and persist as earned decorations',()=>{
  const p=normalizeProfile(null);for(let i=0;i<9;i++)p.records[i]={rank:1,time:100,course:EVENTS[i].course,stars:7};assert.equal(garageAwards(p,EVENTS).length,0);
  p.records[9]={rank:1,time:100,course:EVENTS[9].course,stars:7};p.garageTrophies=garageAwards(p,EVENTS).map(a=>a.id);resetCareerProgress(p);assert.equal(garageAwards(p,EVENTS)[0].id,'season-1');
});
test('endurance grip falls sharply on worn tyres and compound choice changes wear over equal distance',()=>{
  assert.ok(enduranceGrip(.9)<enduranceGrip(.5)*.65);
  function stint(tyre){const r=makeRace(new Circuit(COURSES[0]),{tune:vehicleTune({tyre}),modifiers:{endurance:true,wearPerLap:.12},laps:6});r.player.recovery=100;for(const other of r.cars.slice(1))other.recovery=100;for(let tick=0;tick<200;tick++)stepRace(r,{...idle,throttle:1});return averageWear(r.player);}
  assert.ok(stint('soft')>stint('hard')*2);
});
test('endurance uses reduced boost refills and weather cycles without changing ordinary races',()=>{
  const r=endurance(3),standard=makeRace(new Circuit(COURSES[3]));r.time=374;standard.time=374;stepRace(r,idle);stepRace(standard,idle);assert.ok(r.conditions.wetness>standard.conditions.wetness+.3);
  const mp=makeRace(new Circuit(COURSES[0]),{modifiers:{endurance:true},multiplayer:true,laps:4});assert.equal(mp.modifiers.endurance,false);assert.equal(mp.player.wearPerMeter,0);
});
test('photo download names are safe portable PNG names',()=>{assert.equal(photoFilename(new Date('2026-12-06T14:00:00.000Z')),'dirtline-photo-2026-12-06T14-00-00.png');});

