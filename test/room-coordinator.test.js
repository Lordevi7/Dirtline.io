import test from 'node:test';
import assert from 'node:assert/strict';
import { createMultiplayerSession } from '../src/gameLoop.js';
import { Circuit, COURSES } from '../src/track.js';
import { fakeTrystero, until } from './helpers/fake-trystero.js';
const tracks = COURSES.map(course => new Circuit(course));
const build = { body: 'stock', engineType: 'inline', tyre: 'medium', equipped: { engine: 0, aero: 0, handling: 0, acceleration: 0, turbo: 0, supercharger: 0, nitro: 0 } };
test('async maps gate GO; physics runs at display rate and every car send belongs to the 40ms timer', async () => {
  const fake = fakeTrystero(), intervals = new Map(); let time = 100000, id = 0, release;
  const held = new Promise(resolve => { release = resolve; });
  const options = { join: fake.join, now: () => time,
    identity: () => ({ name: 'Driver123', loadout: build }),
    setInterval(fn, ms) { assert.equal(ms, 40); const key = ++id; intervals.set(key, fn); return key; }, clearInterval(key) { intervals.delete(key); },
  };
  const host = createMultiplayerSession({ tracks, readInput: () => ({ throttle: 1 }) }, options);
  const guest = createMultiplayerSession({ tracks, readInput: () => ({ throttle: 1 }), onInstallRace: () => held }, options);
  const tick = () => { time += 40; for (const fn of [...intervals.values()]) fn(); };
  try {
    host.host(); await until(() => host.phase === 'lobby'); guest.join(host.room.roomCode); await until(() => guest.phase === 'lobby');
    assert.equal(host.beginVoting(), false); guest.setReady(true); await until(() => host.room.roster[1].ready);
    assert.ok(host.beginVoting()); await until(() => guest.phase === 'voting');
    time += 10000; tick(); await until(() => host.race && guest.race);
    assert.equal(host.phase, 'loading'); const car = guest.race.player, x = car.x, z = car.z;
    guest.render(0); guest.render(1000); assert.equal(car.x, x); assert.equal(car.z, z);
    release(); await until(() => guest.phase === 'racing' && host.phase === 'racing');
    assert.equal(guest.race.laps, 3); assert.equal(guest.race.cars[0].tune.upgrades.engine, 0);
    guest.render(1000); time += 2500; guest.render(3500); assert.equal(car.speed, 0);
    time += 600; tick(); guest.render(3600); guest.render(3620); assert.ok(car.speed > 0);
    const before = guest.room.traffic.sentBytes;
    for (let frame = 1; frame <= 30; frame++) { time += 16; guest.render(3620 + frame * 16); }
    assert.equal(guest.room.traffic.sentBytes, before, 'render must not send poses');
    tick(); assert.ok(guest.room.traffic.sentBytes > before);
    host.leave(); await until(() => guest.role === 'host'); assert.equal(guest.phase, 'racing');
  } finally { host.leave(); guest.leave(); }
  assert.equal(intervals.size, 0);
});
test('solo host AI fill creates eight fitted cars and drives bots through the shared physics/referee loop', async () => {
  const fake = fakeTrystero(); let time = 100000, tick;
  const warnings = [];
  const host = createMultiplayerSession({ tracks, readInput: () => ({ throttle: 0 }), onBanner: text => warnings.push(text) }, {
    join: fake.join, now: () => time, identity: () => ({ name: 'Host123', loadout: build }),
    setInterval(fn) { tick = fn; return 1; }, clearInterval() { tick = null; },
  });
  try {
    host.host(); await until(() => host.phase === 'lobby'); assert.ok(host.fillBots());
    time += 10001; tick(); await until(() => host.phase === 'racing');
    assert.equal(host.race.cars.length, 8); const initial = host.race.cars.map(c => [c.x, c.z]);
    time += 3001; let nextNetwork = time; host.render(time);
    for (let frame = 0; frame < 900; frame++) {
      time += 1000 / 90; host.render(time);
      if (time >= nextNetwork) { tick(); nextNetwork = time + 40; }
    }
    for (const car of host.race.cars.filter(c => c.driver.bot)) {
      assert.ok(Math.hypot(car.x - initial[car.index][0], car.z - initial[car.index][1]) > 10);
      assert.equal(car.tune.upgrades.engine, 0);
    }
    assert.equal(warnings.some(w => /limit exceeded|order rejected/.test(w)), false);
  } finally { host.leave(); }
});
