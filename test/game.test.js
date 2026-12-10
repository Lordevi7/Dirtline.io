import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRaceEffects } from '../src/effects.js';
import { frontWheelAngles, poseCar } from '../src/car.js';
import { ENGINES, stagePowertrain } from '../src/engines.js';
import { angleDelta, heading } from '../src/math.js';
import { careerReward, careerUnlocked, challengeComplete, EVENTS, KMPH, normalizeProfile, PARTS, resetCareerProgress, scoreStars, setEngine, setPart, timeGoal, vehicleTune } from '../src/profile.js';
import { botInput, makeRace, MAX_JOUNCE, minimumChassisHeight, PERFECT_START_WINDOW, recover, STEP, stepRace, WHEELS } from '../src/race.js';
import { Circuit, COURSES, rutIndex, WALL_EDGE } from '../src/track.js';

const tracks = COURSES.map((course) => new Circuit(course));
const forward = { throttle: 1, reverse: 0, steer: 0, brake: 0, handbrake: true };

test('front tires follow steering with correct Ackermann direction at low and high speed', () => {
  const left = frontWheelAngles(-1, 9);
  const right = frontWheelAngles(1, 9);
  assert.ok(left[0] > left[1] && left[1] > 0);
  assert.ok(right[1] < right[0] && right[0] < 0);
  assert.ok(Math.abs(frontWheelAngles(-1, 42)[0]) < Math.abs(left[0]));
  assert.deepEqual(frontWheelAngles(0, 20), [0, 0]);
});

test('garage preview poses work without separate suspension samples', () => {
  const vector = () => ({ x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } });
  const wheels = Array.from({ length: 4 }, () => ({
    carrier: { position: { y: 0 }, scale: { y: 1 }, rotation: { y: 0 } },
    spin: { rotation: { x: 0 } },
  }));
  const view = {
    root: { position: vector(), rotation: { y: 0 } },
    body: { position: { y: 0 }, rotation: { x: 0, z: 0, set(x, y, z) { this.x = x; this.z = z; } } },
    wheels,
    shadow: { position: { y: 0 }, rotation: { set() {} } },
    grime: { opacity: 0 }, grimePanels: [], brakeMaterial: { emissiveIntensity: 0 },
  };
  const garagePose = { x: 1, z: 2, yaw: 0.2, point: { y: 0 }, wheels: [0, 0, 0, 0], speed: 0, steer: 0, dirt: 0, braking: false };
  assert.doesNotThrow(() => poseCar(view, garagePose, 0, true));
  assert.equal(view.root.position.x, 1);
  assert.equal(view.root.position.z, 2);
});

test('owned upgrade stages can be swapped without paying twice', () => {
  const profile = normalizeProfile({ credits: 600 });
  assert.equal(setPart(profile, 'aero', 2), false);
  assert.equal(setPart(profile, 'aero', 1), true);
  assert.equal(profile.credits, 200);
  assert.equal(setPart(profile, 'aero', 2), false);
  assert.equal(setPart(profile, 'aero', 0), true);
  assert.equal(setPart(profile, 'aero', 1), true);
  assert.equal(profile.credits, 200);
  assert.deepEqual(normalizeProfile(JSON.parse(JSON.stringify(profile))), profile);
  assert.ok(vehicleTune({ aero: 3 }).width > vehicleTune(profile.equipped).width);
});

test('every upgrade can be owned through stage 7 and high stages strengthen the tune', () => {
  const profile = normalizeProfile({ credits: 2_000_000 });
  for (const key of Object.keys(PARTS)) {
    for (let level = 1; level <= 7; level++) assert.equal(setPart(profile, key, level), true);
    assert.equal(profile.owned[key], 7);
    assert.equal(profile.equipped[key], 7);
  }
  const stageThree = vehicleTune({ handling: 3, engine: 3, acceleration: 3, aero: 3, turbo: 3, nitro: 3, supercharger: 3 });
  const stageSeven = vehicleTune(profile.equipped);
  assert.ok(stageSeven.torque > stageThree.torque);
  assert.ok(stageSeven.grip > stageThree.grip);
  assert.ok(stageSeven.width > stageThree.width);
  assert.ok(stageSeven.turbo > stageThree.turbo);
});

test('fresh garage owns only the base engine; priced powertrains can be bought once', () => {
  const profile = normalizeProfile(null);
  assert.deepEqual(profile.ownedEngines, ['inline']);
  assert.equal(profile.engineType, 'inline');
  for (const id of Object.keys(ENGINES).filter((id) => id !== 'inline')) {
    assert.equal(setEngine(profile, id), false, 'starter credits cannot buy a paid engine');
    assert.equal(profile.credits, 0);
    assert.equal(profile.engineType, 'inline');
  }
  profile.credits = ENGINES.v.price + 150;
  assert.equal(setEngine(profile, 'v'), true);
  assert.equal(profile.credits, 150);
  assert.equal(setEngine(profile, 'electric'), false);
  const flatBuyer = normalizeProfile({ credits: ENGINES.flat.price + 50 });
  assert.equal(setEngine(flatBuyer, 'flat'), true);
  assert.equal(flatBuyer.credits, 50);
  const unownedCost = Object.entries(ENGINES).filter(([id]) => !profile.ownedEngines.includes(id))
    .reduce((sum, [, engine]) => sum + engine.price, 0);
  profile.credits = unownedCost + 150;
  const startingCredits = profile.credits;
  for (const id of Object.keys(ENGINES)) {
    assert.equal(setEngine(profile, id), true);
    const tune = vehicleTune(profile.equipped, profile.engineType);
    assert.equal(tune.powertrain.id, id);
    assert.equal(tune.induction.turbo, Boolean(ENGINES[id].factoryTurbo));
    assert.equal(tune.turbo > 0, Boolean(ENGINES[id].factoryTurbo));
    assert.deepEqual(profile.equipped, normalizeProfile(null).equipped);
  }
  assert.equal(profile.credits, startingCredits - unownedCost);
  const saved = normalizeProfile(JSON.parse(JSON.stringify(profile)));
  assert.deepEqual(saved.ownedEngines, Object.keys(ENGINES));
  assert.equal(saved.engineType, 'rotary');
  assert.equal(setEngine(saved, 'v'), true);
  assert.equal(saved.credits, profile.credits);
});

test('race rules set reverse grid, reduced grip, one compound, and limited boost', () => {
  const normal = makeRace(tracks[0]);
  const rules = { reverseGrid: true, reducedGrip: true, oneCompound: true, limitedBoost: true };
  const modified = makeRace(tracks[0], { tune: vehicleTune({ tyre: 'soft' }), modifiers: rules });
  assert.ok(modified.cars[5].progress > modified.cars[4].progress);
  assert.ok(modified.player.grip < normal.player.grip);
  assert.equal(modified.player.nitroFuel, modified.player.tune.nitroCapacity * 0.5);
  assert.ok(modified.cars.slice(1).every((car) => car.tune.tyre.name === 'SOFT'));
});

test('rain grip worsens as the shower builds and recovers after it clears', () => {
  const race = makeRace(tracks[3]);
  const start = race.conditions.wetness;
  race.time = 74;
  stepRace(race, { ...forward, throttle: 0 });
  const heavier = race.conditions.wetness;
  race.time = 180;
  stepRace(race, { ...forward, throttle: 0 });
  assert.ok(heavier > start);
  assert.ok(race.conditions.wetness < start);
  assert.equal(race.conditions.raining, false);
});

test('qualifying supports a single lap and feature grids use qualifying order', () => {
  const qualifying = makeRace(tracks[0], { laps: 1 });
  const feature = makeRace(tracks[0], { gridOrder: [5, 4, 3, 2, 1, 0] });
  assert.equal(qualifying.laps, 1);
  assert.ok(feature.cars[5].progress > feature.cars[4].progress);
});

test('slipstream and door-to-door proximity are detected during races', () => {
  const track = tracks[0];
  const race = makeRace(track);
  const behind = track.sample(40, 0);
  const ahead = track.sample(50, 0);
  Object.assign(race.player, { x: behind.x, z: behind.z, point: behind, progress: 40, speed: 24, vx: behind.tx * 24, vz: behind.tz * 24 });
  Object.assign(race.cars[1], { x: ahead.x, z: ahead.z, point: ahead, progress: 50, speed: 22, vx: ahead.tx * 22, vz: ahead.tz * 22 });
  stepRace(race, { ...forward, throttle: 0 });
  assert.ok(race.player.drafting);
  const alongside = track.sample(41, 3.6);
  Object.assign(race.cars[1], { x: alongside.x, z: alongside.z, point: alongside, progress: 41 });
  stepRace(race, { ...forward, throttle: 0 });
  assert.ok(race.player.battling);
});

test('dirt racing grooves accumulate through repeated laps of a rough sector', () => {
  const track = tracks[0];
  const race = makeRace(track);
  const sector = track.course.sectors.find(({ surface }) => surface === 'dirt');
  const point = track.sample(sector.since * track.length + 4, 0);
  Object.assign(race.player, { x: point.x, z: point.z, point, progress: point.s, furthest: point.s });
  const index = rutIndex(track, point.s, point.lane);
  for (let i = 0; i < 50; i++) stepRace(race, { ...forward, throttle: 0 });
  assert.ok(race.ruts[index] > 0);
  assert.ok(race.player.rutDepth > 0);
});

test('career event challenges pay once and record tour points', () => {
  const profile = normalizeProfile(null);
  const metrics = { contactCount: 0, offTrackTime: 0, overtakes: 3, tyreWear: 0.1, standings: [0, 1, 2, 3, 4, 5] };
  assert.equal(challengeComplete(EVENTS[0].challenge, metrics), true);
  const reward = careerReward(profile, 0, 1, 310, false, metrics);
  assert.equal(reward.challenge, true);
  assert.equal(reward.points, 100);
  const replay = careerReward(profile, 0, 1, 309, false, metrics);
  assert.equal(replay.challenge, false);
  assert.equal(replay.challengeBonus, 0);
  assert.equal(profile.careerPoints[0], 100);
  assert.deepEqual(profile.championshipPoints, [100, 75, 60, 50, 40, 30]);
});

test('V wheelspin and W launch control retain distinct traction and acceleration', () => {
  const v = makeRace(tracks[0], { tune: vehicleTune({}, 'v') });
  const w = makeRace(tracks[0], { tune: vehicleTune({}, 'w') });
  let vSlip = 0;
  let wSlip = 0;
  for (let i = 0; i < 110; i++) {
    stepRace(v, forward);
    stepRace(w, forward);
    vSlip = Math.max(vSlip, v.player.wheelspin);
    wSlip = Math.max(wSlip, w.player.wheelspin);
  }
  assert.ok(vSlip > 0.25 && wSlip < 0.05);
  assert.ok(w.player.speed > v.player.speed);
});

test('staging the rotary with its clutch released on green improves its launch', () => {
  const tune = vehicleTune({}, 'rotary');
  const staged = makeRace(tracks[0], { tune });
  const cold = makeRace(tracks[0], { tune });
  for (let i = 0; i < 90; i++) stagePowertrain(staged.player, true, true, STEP);
  assert.ok(staged.player.power.rpm > tune.powertrain.staged * .95);
  assert.ok(staged.player.power.rpm < tune.powertrain.redline);
  assert.equal(staged.player.speed, 0);
  assert.equal(staged.player.power.coupling, 0);
  for (let i = 0; i < 72; i++) {
    stepRace(staged, forward);
    stepRace(cold, forward);
  }
  assert.ok(staged.player.speed > cold.player.speed * 1.10);
});

test('a manual transmission waits for a shift request and cuts torque during the shift', () => {
  const automatic = makeRace(tracks[0]);
  const manual = makeRace(tracks[0]);
  manual.player.power.manual = true;
  for (let i = 0; i < 150; i++) {
    stepRace(automatic, forward);
    stepRace(manual, forward);
  }
  assert.ok(automatic.player.power.gear > 1);
  assert.equal(manual.player.power.gear, 1);
  stepRace(manual, { ...forward, gearShift: 1 });
  assert.equal(manual.player.power.gear, 2);
  assert.ok(manual.player.power.shiftTime > 0);
});

test('Career unlocks all ten events in order and pays the first-clear bonus once', () => {
  const profile = normalizeProfile(null);
  assert.equal(careerReward(profile, 1, 1, 300), null);
  for (const [index, event] of EVENTS.entries()) {
    const missed = careerReward(profile, index, 6, 340);
    assert.ok(missed.credits > 0 && !missed.passed);
    assert.equal(careerUnlocked(profile), index);
    const first = careerReward(profile, index, event.goal, 310);
    assert.equal(first.firstClear, true);
    assert.equal(careerUnlocked(profile), index + 1);
    const replay = careerReward(profile, index, event.goal, 315);
    assert.equal(first.credits - replay.credits, event.bonus);
    const target = timeGoal(COURSES[event.course], index);
    assert.deepEqual(profile.records[index], { rank: event.goal, time: 310, course: event.course, stars: scoreStars(event.goal, 310, target, false) });
  }
});

test('Career contains six ten-race seasons with five unique finale circuits', () => {
  assert.equal(EVENTS.length, 60);
  const finales = EVENTS.filter((event) => event.round === 10);
  assert.equal(finales.length, 6);
  assert.deepEqual(finales.slice(1).map((event) => event.course), [7, 8, 9, 10, 11]);
  assert.equal(new Set(finales.slice(1).map((event) => COURSES[event.course].name)).size, 5);
  const profile = normalizeProfile(null);
  for (let level = 0; level < EVENTS.length; level++) careerReward(profile, level, 1, 300);
  assert.equal(careerUnlocked(profile), 60);
  assert.equal(EVENTS.at(-1).season, 6);
  assert.equal(EVENTS.at(-1).goal, 1);
});

test('stars accumulate across replays and old course changes retain Career unlocks', () => {
  const profile = normalizeProfile(null);
  const target = timeGoal(COURSES[0], 0);
  careerReward(profile, 0, 1, target + 18);
  assert.equal(profile.records[0].stars, 1);
  careerReward(profile, 0, 2, target - 1);
  assert.equal(profile.records[0].stars, 3);
  careerReward(profile, 0, 4, target + 7, true);
  assert.equal(profile.records[0].stars, 7);
  assert.deepEqual(normalizeProfile(JSON.parse(JSON.stringify(profile))), profile);
  assert.equal(scoreStars(2, target, target, false), 0);

  const migrated = normalizeProfile({ credits: 809, records: [{ rank: 1, time: 310 }, { rank: 2, time: 330 }, { rank: 2, time: 300 }] });
  assert.equal(careerUnlocked(migrated), 3);
  assert.equal(migrated.credits, 809);
  assert.equal(migrated.records[0].time, 310);
  assert.deepEqual(migrated.records[2], { rank: 2, time: null, course: 2, stars: 0 });
});

test('Career reset clears event records and keeps credits and garage setup', () => {
  const profile = normalizeProfile(null);
  careerReward(profile, 0, 1, 300);
  profile.credits = 1234;
  profile.owned.engine = 2;
  profile.equipped.engine = 1;
  profile.palette = 3;
  profile.number = '08';
  profile.engineType = 'rotary';

  resetCareerProgress(profile);

  assert.deepEqual(profile.records, Array(EVENTS.length).fill(null));
  assert.deepEqual(profile.careerPoints, Array(EVENTS.length).fill(0));
  assert.deepEqual(profile.challengeCompleted, Array(EVENTS.length).fill(false));
  assert.deepEqual(profile.championshipResults, Array(EVENTS.length).fill(null));
  assert.deepEqual(profile.championshipPoints, Array(6).fill(0));
  assert.equal(careerUnlocked(profile), 0);
  assert.equal(profile.credits, 1234);
  assert.equal(profile.owned.engine, 2);
  assert.equal(profile.equipped.engine, 1);
  assert.equal(profile.palette, 3);
  assert.equal(profile.number, '08');
  assert.equal(profile.engineType, 'rotary');
});

test('a fresh W press on green adds a launch burst; holding or pressing late does not', () => {
  const quick = makeRace(tracks[0]);
  const held = makeRace(tracks[0]);
  stepRace(quick, { ...forward, launch: true });
  stepRace(held, forward);
  assert.equal(quick.perfectStart, true);
  assert.ok(quick.player.speed > held.player.speed);
  assert.equal(held.perfectStart, false);
  held.time = PERFECT_START_WINDOW + STEP;
  stepRace(held, { ...forward, launch: true });
  assert.equal(held.perfectStart, false);
});

test('a bump stop keeps each wheel inside its arch clearance at full compression and roll', () => {
  const contacts = [12.02, 12.33, 11.86, 11.96];
  const origin = 12;
  const pitch = 0.038;
  const roll = 0.061;
  const width = 1.13;
  const height = minimumChassisHeight(contacts, origin, pitch, roll, width);
  const compression = WHEELS.map(([x, z], i) => contacts[i] - origin - height
    - Math.cos(pitch) * Math.sin(roll) * x * width + Math.sin(pitch) * z);
  assert.ok(compression.every((delta) => delta <= MAX_JOUNCE + 1e-8));
  assert.ok(Math.abs(Math.max(...compression) - MAX_JOUNCE) < 1e-8);
});

test('moving tyres emit spray from wet road contacts', () => {
  const race = makeRace(tracks[3]);
  const effects = createRaceEffects();
  effects.reset(race.cars);
  for (let i = 0; i < 100; i++) {
    stepRace(race, forward);
    effects.step(race, STEP);
  }
  const spray = effects.root.children.find((object) => object.isPoints);
  assert.ok(spray.geometry.drawRange.count > 0);
});

test('advanced opponents spot and execute a pass before the rookie lookahead', () => {
  function setPosition(car, s, track, speed) {
    const point = track.sample(s);
    Object.assign(car, { x: point.x, z: point.z, point, progress: s, furthest: s, yaw: heading(point.tx, point.tz),
      vx: point.tx * speed, vz: point.tz * speed, speed, line: 0, targetLine: 0, nextDecision: 0 });
  }
  const track = tracks[0];
  for (const level of [0, 9]) {
    const race = makeRace(track, { opponents: EVENTS[level] });
    const challenger = race.cars[1];
    setPosition(challenger, 36, track, 31);
    setPosition(race.player, 72, track, 16);
    botInput(race, challenger, STEP);
    assert.equal(challenger.passTarget, level === 9 ? 0 : null);
    if (level === 9) {
      assert.ok(Math.abs(challenger.targetLine) >= 4);
      for (let i = 0; i < 285; i++) stepRace(race, { ...forward, throttle: 0.1 });
      assert.ok(challenger.progress > race.player.progress + 5);
    }
  }
});

test('turbo spools from 40 percent of redline; nitro burns charge and braking cancels it', () => {
  const race = makeRace(tracks[0]);
  const { player } = race;
  for (let tick = 0; !player.turboOn && tick < 90; tick++) {
    stepRace(race, forward);
    if (player.turboOn) assert.ok(player.power.rpm >= player.tune.powertrain.redline*.40);
  }
  assert.equal(player.turboOn, true);
  const startFuel = player.nitroFuel;
  stepRace(race, { ...forward, nitro: true });
  assert.equal(player.boosting, true);
  stepRace(race, forward);
  assert.equal(player.boosting, true);
  assert.ok(player.nitroFuel < startFuel);
  const fuelBeforeBraking = player.nitroFuel;
  stepRace(race, { ...forward, throttle: 0, brake: 1 });
  assert.equal(player.boosting, false);
  recover(race);
  assert.equal(player.nitroFuel, fuelBeforeBraking);
});

test('an upgraded car can still steer away from a head-on rail hit', () => {
  const track = tracks[0];
  const race = makeRace(track, { tune: vehicleTune({ aero: 3 }) });
  const point = track.sample(48, 9.05);
  const yaw = heading(point.nx, point.nz);
  const { player } = race;
  Object.assign(player, { x: point.x, z: point.z, point, yaw, progress: 48, furthest: 48, started: true });
  for (let tick = 0; tick < 180; tick++) stepRace(race, { ...forward, steer: -1 });
  assert.ok(Math.abs(angleDelta(yaw, player.yaw)) > 0.55);
  assert.ok(Math.hypot(player.x - point.x, player.z - point.z) > 2);
  assert.ok(Math.abs(player.point.lane) < WALL_EDGE);
});

for (const track of tracks) {
  test(`${track.course.name} takes at least one minute even with maxed upgrades`, () => {
    const tune = vehicleTune({ handling: 3, engine: 3, acceleration: 3, aero: 3, turbo: 3, nitro: 3, supercharger: 2 });
    const race = makeRace(track, { tune, opponents: EVENTS.at(-1) });
    const { player } = race;
    for (let tick = 0; tick < 150 / STEP && player.lap === 0; tick++) {
      const input = botInput(race, player, STEP);
      input.nitro = tick % 450 === 0 && input.throttle > 0.5 && player.speed > 20;
      stepRace(race, input);
    }
    assert.equal(player.lap, 1);
    assert.ok(player.bestLap >= 60);
  });
}
