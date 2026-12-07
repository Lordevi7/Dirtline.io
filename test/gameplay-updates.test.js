import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ENGINES } from '../src/engines.js';
import { heading, wrap } from '../src/math.js';
import { normalizeProfile, ownsTyre, setTyre, TYRE_COMPOUNDS, vehicleTune } from '../src/profile.js';
import { DRIVERS, makeRace, STEP, stepRace } from '../src/race.js';

const coast = { throttle: 0, reverse: 0, steer: 0, brake: 0 };
const forward = { ...coast, throttle: 1 };

// A level straight isolates drivetrain and grip changes from bends, hills, and traffic.
function straightRace(tune = vehicleTune(), surface = 'asphalt') {
  const sample = (distance, lane = 0) => ({ s: wrap(distance, 20_000), lane,
    x: lane, y: 0, z: -wrap(distance, 20_000), tx: 0, tz: -1, nx: 1, nz: 0, curve: 0 });
  const track = { length: 20_000, course: { weather: 'clear' }, weather: {}, sample,
    project: (x, z) => sample(-z, x), surfaceAt: () => surface };
  const race = makeRace(track, { tune, drivers: [{ ...DRIVERS[0], lane: 0, row: 0 }] });
  const point = sample(100);
  Object.assign(race.player, { point, x: point.x, z: point.z, yaw: heading(point.tx, point.tz),
    progress: 100, furthest: 100, started: true });
  race.player.tyreTemp.fill(tune.tyre.optimum);
  return race;
}

test('standard tyre purchases charge exactly 200 DC once and owned compounds refit for free', () => {
  const profile = normalizeProfile({ credits: 199 });
  assert.deepEqual(profile.ownedTyres, ['medium']);
  assert.equal(setTyre(profile, 'medium'), true);
  assert.equal(profile.credits, 199);
  assert.equal(setTyre(profile, 'soft'), false);
  assert.equal(profile.tyre, 'medium');
  assert.equal(profile.credits, 199);
  profile.credits = 600;
  for (const id of ['soft', 'hard', 'wet']) {
    assert.equal(TYRE_COMPOUNDS[id].price, 200);
    const before = profile.credits;
    assert.equal(setTyre(profile, id), true);
    assert.equal(profile.credits, before - 200);
  }
  const saved = normalizeProfile(JSON.parse(JSON.stringify(profile)));
  for (const id of ['soft', 'medium', 'hard', 'wet']) {
    assert.equal(ownsTyre(saved, id), true);
    assert.equal(setTyre(saved, id), true);
    assert.equal(saved.credits, 0);
  }
});

test('tyre ownership migrates the fitted legacy compound and rejects unowned or locked saved tyres', () => {
  const legacy = normalizeProfile({ credits: 550, tyre: 'wet' });
  assert.deepEqual(legacy.ownedTyres, ['medium', 'wet']);
  assert.equal(legacy.tyre, 'wet');
  assert.equal(legacy.credits, 550);
  const profile = normalizeProfile({ credits: 600, tyre: 'soft', ownedTyres: ['medium', 'invalid', 'rally', 'medium', null] });
  assert.deepEqual(profile.ownedTyres, ['medium']);
  assert.equal(profile.tyre, 'medium');
  for (const id of ['rally', 'endurance', 'invalid', '__proto__']) assert.equal(setTyre(profile, id), false);
  assert.equal(profile.credits, 600);
  profile.unlockedTyres.push('rally');
  assert.equal(setTyre(profile, 'rally'), true);
  assert.equal(profile.credits, 600);
  const saved = normalizeProfile(JSON.parse(JSON.stringify(profile)));
  assert.equal(saved.tyre, 'rally');
  assert.equal(ownsTyre(saved, 'rally'), true);
});

test('torque uses Nm consistently and gearing changes do not inflate engine torque', () => {
  for (const id of Object.keys(ENGINES)) {
    const stock = vehicleTune({}, id);
    assert.equal(stock.torqueNm, ENGINES[id].torque);
    assert.ok(stock.torqueNm >= 250 && stock.torqueNm <= 500);
    assert.equal(vehicleTune({ engine: 1 }, id).torqueNm, stock.torqueNm + 25);
    assert.equal(vehicleTune({ acceleration: 7 }, id).torqueNm, stock.torqueNm);
    assert.equal(vehicleTune({ supercharger: 1 }, id).torqueNm, stock.torqueNm + 50);
  }
});

test('every aerodynamic stage improves actual straight-line speed even with a stage 7 engine', () => {
  for (const id of Object.keys(ENGINES)) {
    let previous = null;
    for (let aero = 0; aero <= 7; aero++) {
      const tune = vehicleTune({ engine: 7, aero }, id);
      const race = straightRace(tune);
      for (let tick = 0; tick < 50 / STEP; tick++) stepRace(race, forward);
      if (previous) {
        assert.ok(tune.topSpeed > previous.tune.topSpeed, `${id} aero ${aero} must raise the speed cap`);
        assert.ok(race.player.speed > previous.speed + 0.15,
          `${id} aero ${aero}: ${race.player.speed} must exceed ${previous.speed}`);
        assert.ok(tune.drag < previous.tune.drag);
        assert.ok(tune.downforce > previous.tune.downforce);
      }
      assert.equal(race.player.power.limiter, false, `${id} aero ${aero} hit the old redline`);
      previous = { tune, speed: race.player.speed };
    }
  }
});

test('each handling stage recovers lateral sliding faster on asphalt, dirt, and ice', () => {
  for (const surface of ['asphalt', 'dirt', 'ice']) {
    let previousSlip = Infinity;
    for (let handling = 0; handling <= 7; handling++) {
      const race = straightRace(vehicleTune({ handling }), surface);
      Object.assign(race.player, { vx: 6, vz: -25, speed: 25, lateral: 6 });
      for (let tick = 0; tick < 30; tick++) stepRace(race, coast);
      const slip = Math.abs(race.player.lateral);
      assert.ok(slip < previousSlip, `${surface} stage ${handling}: ${slip} must be below ${previousSlip}`);
      previousSlip = slip;
    }
  }
});

test('maximum handling retains intentional handbrake slides', () => {
  const race = straightRace(vehicleTune({ handling: 7 }), 'dirt');
  Object.assign(race.player, { vz: -30, speed: 30 });
  let drifted = false;
  for (let tick = 0; tick < 40; tick++) {
    stepRace(race, { ...forward, steer: 0.75, brake: 0.4, handbrake: true });
    drifted ||= race.player.drifting;
  }
  assert.ok(drifted);
});

test('a short brake tap carries a powered drift after release in either direction', () => {
  for (const surface of ['asphalt', 'dirt']) {
    for (const handling of [0, 7]) {
      for (const direction of [-1, 1]) {
        const race = straightRace(vehicleTune({ handling }), surface);
        Object.assign(race.player, { vz: -30, speed: 30 });
        for (let tick = 0; tick < 18; tick++) {
          stepRace(race, { ...forward, steer: direction * 0.8, brake: 1, drift: true });
        }
        const entryLateral = race.player.lateral;
        for (let tick = 0; tick < 9; tick++) stepRace(race, { ...forward, steer: direction * 0.45 });
        assert.ok(race.player.drifting, `${surface}, handling ${handling}, direction ${direction}`);
        assert.equal(race.player.rearLocked, false, 'the drift continues with rolling rear wheels');
        assert.equal(Math.sign(race.player.lateral), Math.sign(entryLateral));
        assert.ok(race.player.speed > 24, 'a brief initiation preserves cornering momentum');
      }
    }
  }
});

test('countersteering catches a slide and lifting throttle restores grip sooner', () => {
  function slide(input) {
    const race = straightRace();
    Object.assign(race.player, { vx: 8, vz: -30, speed: 30, lateral: 8 });
    for (let tick = 0; tick < 30; tick++) stepRace(race, input);
    return race.player;
  }
  const powered = slide(forward);
  const lifted = slide(coast);
  const caught = slide({ ...forward, steer: 0.6 });
  const extended = slide({ ...forward, steer: -0.6 });
  assert.ok(Math.abs(lifted.lateral) < Math.abs(powered.lateral));
  assert.ok(Math.abs(caught.lateral) < Math.abs(extended.lateral) * 0.3);
  assert.equal(caught.drifting, false);
  assert.equal(extended.drifting, true);
});

test('straight braking, low speed, and reverse do not activate drift assistance', () => {
  const race = straightRace();
  Object.assign(race.player, { vz: -30, speed: 30 });
  for (let tick = 0; tick < 30; tick++) stepRace(race, { ...coast, brake: 1, drift: true });
  assert.ok(race.player.speed < 24);
  assert.equal(race.player.rearLocked, false);
  assert.equal(race.player.drifting, false);
  for (const speed of [5, -10]) {
    const slow = straightRace();
    Object.assign(slow.player, { vx: 3, vz: -speed, speed, lateral: 3 });
    stepRace(slow, { ...coast, steer: 1, brake: 1, drift: true });
    assert.equal(slow.player.rearLocked, false);
    assert.equal(slow.player.drifting, false);
  }
});

test('legacy damage has no effect on speed, power delivery, grip, or steering', () => {
  const clean = straightRace(vehicleTune({ handling: 3, engine: 3, aero: 3 }));
  const legacy = straightRace(clean.player.tune);
  legacy.player.damage = 0.88;
  for (let tick = 0; tick < 120; tick++) {
    const input = { ...forward, steer: tick < 90 ? 0 : 0.15 };
    stepRace(clean, input);
    stepRace(legacy, input);
  }
  for (const key of ['speed', 'acceleration', 'grip', 'frontGrip', 'rearGrip', 'turnRate', 'yaw', 'x', 'z']) {
    assert.equal(legacy.player[key], clean.player[key], `legacy damage changed ${key}`);
  }
});

test('wall and car collisions retain impact feedback without accumulating damage', () => {
  const wall = straightRace();
  const point = wall.track.sample(100, 10.5);
  Object.assign(wall.player, { point, x: point.x, z: point.z, yaw: -Math.PI / 2, vx: 25, speed: 25 });
  stepRace(wall, forward);
  assert.ok(wall.player.impact > 0);
  assert.equal(wall.player.damage, 0);
  const collision = straightRace();
  const other = straightRace().player;
  other.index = 1;
  other.x = collision.player.x + 1.8;
  other.point = collision.track.project(other.x, other.z);
  Object.assign(collision.player, { yaw: -Math.PI / 2, vx: 25, speed: 25 });
  collision.cars.push(other);
  collision.inputsByIndex = [forward, coast];
  stepRace(collision, forward);
  assert.ok(collision.cars.every((car) => car.impact > 0));
  assert.ok(collision.cars.every((car) => car.damage === 0));
});
