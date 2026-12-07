import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizeProfile, vehicleTune, setPart, setEngine, careerReward } from '../src/profile.js';
import { enterPuristSpec, restorePuristSetup, puristEligibility, puristTune,
  PURIST_ENGINES, PURIST_LEAGUE, puristReward } from '../src/purist.js';
import { makeRace, stepRace, STEP, botInput, recover } from '../src/race.js';
import { Circuit, COURSES } from '../src/track.js';

const maxParts = { handling: 7, engine: 7, acceleration: 7, aero: 7, turbo: 7, nitro: 7, supercharger: 7 };
const legal = (equipped = { handling: 1, aero: 1 }, engineType = 'inline') => normalizeProfile({
  owned: maxParts, equipped, engineType, ownedEngines: [...PURIST_ENGINES],
});

test('Purist allows every combustion swap and requires two combined fitted chassis tiers', () => {
  for (const engine of PURIST_ENGINES) {
    for (const [handling, aero] of [[2, 0], [1, 1], [0, 2], [7, 7]]) {
      assert.ok(puristEligibility(legal({ handling, aero }, engine)).eligible);
    }
  }
  for (const equipped of [{}, { handling: 1 }, { aero: 1 }]) {
    assert.equal(puristEligibility(legal(equipped)).eligible, false, 'owned but unfitted tiers do not qualify');
  }
  assert.equal(puristEligibility({ ...legal({ handling: 7, aero: 7 }), engineType: 'unknown' }).eligible, false);
  for (const key of ['turbo', 'supercharger', 'nitro']) {
    const status = puristEligibility(legal({ handling: 2, [key]: 1 }));
    assert.equal(status.eligible, false);
    assert.equal(status.checks.find((check) => check.key === key).pass, false);
  }
});

test('Purist setup preserves purchases and restores the previous boosted loadout after save/reload', () => {
  let profile = legal(maxParts, 'rotary');
  profile.credits = 250;
  const inventory = { ...profile.owned };
  const equipped = { ...profile.equipped };
  assert.ok(enterPuristSpec(profile).eligible);
  assert.equal(profile.engineType, 'rotary');
  assert.deepEqual(profile.owned, inventory);
  assert.equal(profile.credits, 250);
  enterPuristSpec(profile); // Repeated clicks must not overwrite the original backup.
  profile = normalizeProfile(JSON.parse(JSON.stringify(profile)));
  assert.ok(puristEligibility(profile).eligible);
  assert.ok(restorePuristSetup(profile));
  assert.equal(profile.engineType, 'rotary');
  assert.deepEqual(profile.equipped, equipped);
  assert.deepEqual(profile.owned, inventory);
  assert.equal(restorePuristSetup(profile), false);
  assert.ok(setPart(profile, 'turbo', 0));
  assert.ok(setPart(profile, 'turbo', 7), 'owned upgrades still refit freely');
  assert.ok(setEngine(profile, 'w'));
  assert.equal(profile.credits, 250);
});

test('Purist setup fits only available chassis upgrades and never buys parts or claims missing tiers', () => {
  const profile = normalizeProfile({ credits: 1000, owned: { handling: 1, aero: 1 } });
  assert.ok(enterPuristSpec(profile).eligible);
  assert.equal(profile.equipped.handling + profile.equipped.aero, 2);
  assert.equal(profile.credits, 1000);
  const rookie = normalizeProfile(null);
  assert.equal(enterPuristSpec(rookie).eligible, false);
  assert.equal(rookie.equipped.handling + rookie.equipped.aero, 0);
  assert.equal(rookie.credits, 0);
});

test('Purist race entry rejects unknown engines, fitted boost tiers, and insufficient chassis tiers', () => {
  const track = new Circuit(COURSES[PURIST_LEAGUE.course]);
  const invalidEngine = vehicleTune({ handling: 2 });
  invalidEngine.powertrain.id = 'unknown';
  for (const tune of [invalidEngine, vehicleTune({ handling: 2, turbo: 1 }),
    vehicleTune({ handling: 2, nitro: 1 }), vehicleTune({ handling: 2, supercharger: 1 }), vehicleTune()]) {
    assert.throws(() => makeRace(track, { tune, modifiers: { purist: true } }), /Purist/);
  }
});

test('Purist removes base boost and Inline surge from the whole grid, including after recovery', () => {
  const track = new Circuit(COURSES[PURIST_LEAGUE.course]);
  const tune = vehicleTune({ handling: 1, aero: 1 });
  const original = structuredClone(tune);
  const race = makeRace(track, { tune, modifiers: { purist: true }, opponents: PURIST_LEAGUE.opponents });
  assert.deepEqual(tune, original, 'race restrictions do not change the garage tune');
  for (let tick = 0; tick < 8 / STEP; tick++) {
    stepRace(race, { throttle: 1, steer: 0, brake: 0, reverse: 0, nitro: true });
    for (const car of race.cars) {
      assert.ok(puristEligibility({ engineType: car.tune.powertrain.id, equipped: car.tune.upgrades }).eligible);
      assert.equal(car.tune.turbo, 0);
      assert.equal(car.tune.superTorque, 0);
      assert.equal(car.tune.powertrain.surge, 0);
      assert.equal(car.tune.nitroPower, 0);
      assert.equal(car.nitroCapacity, 0);
      assert.equal(car.nitroFuel, 0);
      assert.equal(car.boosting, false);
      assert.equal(car.turboOn, false);
      assert.equal(car.power.pressure, 0);
    }
  }
  recover(race);
  for (let tick = 0; tick < 7 / STEP; tick++) stepRace(race, { throttle: 0, steer: 0, brake: 0, reverse: 0 });
  assert.equal(race.player.nitroFuel, 0);
  assert.ok(vehicleTune().turbo > 0, 'ordinary races retain their base turbo');
  assert.ok(vehicleTune().nitroCapacity > 0, 'ordinary races retain their base nitro');
  assert.throws(() => puristTune({ ...vehicleTune(), powertrain: { id: 'unknown' } }), /combustion/);
});

test('Purist rewards pay a premium for winning and save separate results without clearing Stock Series events', () => {
  const profile = legal();
  const ordinary = careerReward(legal(), 0, 1, 180);
  const reward = puristReward(profile, 1, 180);
  assert.ok(reward.credits > ordinary.credits);
  assert.equal(reward.credits, 2500);
  assert.equal(profile.credits, 2500);
  assert.ok(profile.records.every((record) => record === null));
  assert.ok(profile.championshipPoints.every((points) => points === 0));
  puristReward(profile, 3, 200);
  const reloaded = normalizeProfile(JSON.parse(JSON.stringify(profile)));
  assert.deepEqual(reloaded.puristRecord, { races: 2, wins: 1, bestRank: 1, bestTime: 180 });
  assert.equal(puristReward(profile, 0, 180), null);
  assert.equal(puristReward(profile, 1, NaN), null);
  profile.equipped.turbo = 1;
  assert.equal(puristReward(profile, 1, 180), null);
});

test('a complete Purist race finishes with compliant opponents and no nitro refills on lap crossings', () => {
  const race = makeRace(new Circuit(COURSES[PURIST_LEAGUE.course]), {
    tune: vehicleTune({ handling: 2 }), modifiers: { purist: true }, opponents: PURIST_LEAGUE.opponents,
  });
  race.player.pace = race.player.tune.topSpeed;
  for (let tick = 0; tick < 400 / STEP && race.cars.some((car) => !car.finished); tick++) {
    stepRace(race, botInput(race, race.player, STEP));
  }
  for (const car of race.cars) {
    assert.ok(car.finished, `${car.driver.name} must complete the Purist race`);
    assert.equal(car.nitroFuel, 0);
    assert.equal(car.tune.boostDisabled, true);
  }
});
