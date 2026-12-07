import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ENGINES } from '../src/engines.js';
import { heading } from '../src/math.js';
import { vehicleTune } from '../src/profile.js';
import { makeRace, recover, STEP, stepPredictedCar } from '../src/race.js';
import { Circuit, COURSES } from '../src/track.js';
import { makeMultiplayerRace, advanceMultiplayerRace, receiveDrivingInput, snapshotRace } from '../src/multiplayer-race.js';
import { createLocalPrediction } from '../src/multiplayer-prediction.js';
import { encodeInput, decodeRacePacket } from '../src/multiplayer-packets.js';

const track = new Circuit(COURSES[0]);
const throttle = { throttle: 1, reverse: 0, brake: 0, steer: 0 };

// Hold the car on a straight road sample to compare power delivery independently
// of corners, other drivers and the AI's changing racing lines.
function dyno(tune) {
  const race = makeRace(track, { tune });
  race.cars = [race.player];
  const car = race.player;
  car.speed = 15;
  return { race, car, step(input = throttle) {
    const p = track.sample(100), speed = car.speed;
    Object.assign(car, { point: p, x: p.x, z: p.z, yaw: heading(p.tx, p.tz), vx: p.tx * speed, vz: p.tz * speed });
    stepPredictedCar(race, car, input);
  } };
}

for (const id of Object.keys(ENGINES)) {
  test(`${id}: one nitro tap outlasts the old burst, the next tap stops without wasting fuel`, () => {
    const run = dyno(vehicleTune({ nitro: 5 }, id));
    const initial = run.car.nitroFuel;
    run.step({ ...throttle, nitro: true });
    for (let i = 1; i < 270; i++) run.step();
    assert.ok(270 * STEP > run.car.tune.nitroDuration);
    assert.equal(run.car.boosting, true);
    assert.ok(Math.abs(run.car.nitroFuel - (initial - 3)) < 1e-8);
    const remaining = run.car.nitroFuel;
    run.step({ ...throttle, nitro: true });
    assert.equal(run.car.boosting, false);
    for (let i = 0; i < 60; i++) run.step();
    assert.equal(run.car.nitroFuel, remaining);
    run.step({ ...throttle, nitro: true });
    assert.equal(run.car.boosting, true);
    run.step({ ...throttle, brake: 1 });
    assert.equal(run.car.boosting, false);
    run.step();
    assert.equal(run.car.boosting, false, 'releasing the brake must not restart nitro');
    run.step({ ...throttle, nitro: true });
    recover(run.race);
    assert.equal(run.car.nitroBurst, 0);
    assert.equal(run.car.boosting, false);
  });

  test(`${id}: turbo improves acceleration and sustained speed, and upgraded turbo pulls harder`, () => {
    const stock = vehicleTune({}, id);
    const runs = [dyno({ ...stock, turbo: 0 }), dyno(stock), dyno(vehicleTune({ turbo: 7 }, id))];
    const speeds = [];
    for (let i = 0; i < 1800; i++) {
      for (const run of runs) run.step();
      if (i === 269) speeds.push(...runs.map(run => run.car.speed));
    }
    assert.ok(speeds[1] > speeds[0] + 2, 'base turbo should make a measurable difference after three seconds');
    assert.ok(speeds[2] > speeds[1] + 7, 'a stage-seven turbo should deliver stronger acceleration');
    assert.ok(runs[1].car.speed > runs[0].car.speed + 2);
    assert.ok(runs[2].car.speed > runs[1].car.speed + 3);
    runs[2].step({ ...throttle, throttle: 0 });
    assert.equal(runs[2].car.turboOn, false);
    for (let i = 0; i < 45; i++) runs[2].step({ ...throttle, throttle: 0 });
    assert.ok(runs[2].car.power.pressure < .01, 'lifting must vent boost');
  });
}

test('empty tanks stop nitro, and a refill requires a new tap', () => {
  const run = dyno(vehicleTune());
  run.car.nitroFuel = .2;
  run.step({ ...throttle, nitro: true });
  for (let i = 0; i < 30; i++) run.step();
  assert.equal(run.car.nitroFuel, 0); assert.equal(run.car.boosting, false);
  run.car.nitroFuel = 1;
  run.step(); assert.equal(run.car.boosting, false);
  run.step({ ...throttle, nitro: true });
  run.car.nitroFuel += 2;
  for (let i = 0; i < 110; i++) run.step();
  assert.equal(run.car.boosting, true, 'an active toggle continues after a lap refill');
  run.step({ ...throttle, inactive: true }); assert.equal(run.car.boosting, false);
  run.step({ ...throttle, nitro: true });
  run.step({ ...throttle, clutch: true }); assert.equal(run.car.boosting, false);
});

test('multiplayer nitro toggles survive prediction, binary packets and duplicated inputs', () => {
  const roster = [{ slot: 1, connected: true }, { slot: 2, connected: true }];
  const host = makeMultiplayerRace(track, roster), client = makeMultiplayerRace(track, roster, 2);
  host.countdown = client.countdown = 0;
  const prediction = createLocalPrediction(client), inputs = new Map();
  prediction.reconcile(snapshotRace(host, 1, 1), 1000);
  prediction.advance(1012, { ...throttle, nitro: true });
  prediction.render(1012); assert.equal(client.player.boosting, true);
  function send(now) {
    const packet = decodeRacePacket(encodeInput(1, now, throttle, prediction.commands));
    receiveDrivingInput(host, inputs, 2, packet.input, now, packet.commands);
    receiveDrivingInput(host, inputs, 2, packet.input, now, packet.commands);
    advanceMultiplayerRace(host, STEP, inputs, now);
  }
  send(1012);
  assert.equal(host.cars[1].boosting, true);
  for (let i = 0; i < 280; i++) advanceMultiplayerRace(host, STEP, inputs, 1012);
  assert.equal(host.cars[1].boosting, true, 'the host must not end nitro at the old burst timer');
  prediction.reconcile(snapshotRace(host, 1, 2), 1020);
  prediction.render(1020); assert.equal(client.player.boosting, true);
  prediction.advance(1024, { ...throttle, nitro: true });
  const fuel = host.cars[1].nitroFuel;
  send(1024);
  assert.equal(host.cars[1].boosting, false);
  assert.equal(host.cars[1].nitroFuel, fuel);
  send(1036);
  assert.equal(host.cars[1].boosting, false, 'a duplicated toggle must not switch nitro back on');
  prediction.reconcile(snapshotRace(host, 1, 3), 1040); prediction.render(1040);
  assert.equal(client.player.boosting, false);
});
