import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EVENTS, normalizeProfile, raceOpponents, resetCareerProgress, vehicleTune } from '../src/profile.js';
import { botInput, makeRace, STEP, stepRace } from '../src/race.js';
import { Circuit, COURSES } from '../src/track.js';
import { heading } from '../src/math.js';

test('career rival difficulty advances by event while quick races retain experience scaling', () => {
  const profile = normalizeProfile(null);
  const rookie = raceOpponents(profile, 0);
  const quick = raceOpponents(profile);
  profile.racesCompleted = 1;
  assert.ok(raceOpponents(profile).skill > quick.skill);
  profile.racesCompleted = 18;
  const saved = normalizeProfile(JSON.parse(JSON.stringify(profile)));
  assert.equal(saved.racesCompleted, 18);
  assert.equal(raceOpponents(saved, 0).skill, rookie.skill);
  assert.ok(raceOpponents(saved).skill > quick.skill);
  assert.ok(raceOpponents(saved).pace > quick.pace);
  saved.racesCompleted = 1000;
  assert.equal(raceOpponents(saved).skill, 1);
  assert.deepEqual(raceOpponents(saved, 0), rookie);
  assert.ok(EVENTS.every((event, level) => raceOpponents(saved, level).skill === event.skill));
  assert.ok(raceOpponents(saved, 9).pace > raceOpponents(saved, 0).pace);
  assert.ok(raceOpponents(saved, 9).cornering > raceOpponents(saved, 0).cornering);
  assert.equal(raceOpponents(profile, 9).skill, EVENTS[9].skill);
  resetCareerProgress(saved);
  assert.equal(saved.racesCompleted, 0);
  assert.equal(normalizeProfile({ racesCompleted: -2 }).racesCompleted, 0);
  assert.equal(normalizeProfile({ racesCompleted: '18' }).racesCompleted, 0);
});

test('rival builds develop independently of player upgrades and stay below a maximum build', () => {
  const track = new Circuit(COURSES[0]);
  const maximum = vehicleTune({ handling: 3, engine: 3, acceleration: 3, aero: 3, turbo: 3, nitro: 3, supercharger: 2 }, 'w');
  const stock = makeRace(track, { opponents: EVENTS[9] });
  const upgraded = makeRace(track, { opponents: EVENTS[9], tune: maximum });
  const rookie = makeRace(track, { opponents: EVENTS[0] });
  for (const rival of upgraded.cars.slice(1)) {
    const matchedMaximum = vehicleTune({ handling: 3, engine: 3, aero: 3 }, rival.tune.powertrain.id);
    assert.deepEqual(rival.tune, stock.cars[rival.index].tune);
    assert.ok(rival.tune.topSpeed > rookie.cars[rival.index].tune.topSpeed);
    assert.ok(rival.tune.topSpeed < maximum.topSpeed);
    assert.ok(rival.tune.grip < matchedMaximum.grip);
    assert.ok(rival.tune.nitroCapacity < maximum.nitroCapacity);
    assert.equal(rival.tune.aero, 2);
  }
  // Being left behind never changes a rival's equipment or speed ceiling mid-race.
  const rival = stock.cars[1];
  const pace = rival.pace;
  const spec = { ...rival.tune };
  stock.player.progress += track.length;
  stepRace(stock, { throttle: 0, brake: 0, reverse: 0, steer: 0 });
  assert.equal(rival.pace, pace);
  assert.deepEqual(rival.tune, spec);
});

test('rival corner speed accounts for cold tyres as well as wear and rain', () => {
  const track = new Circuit(COURSES[0]);
  const corner = Array.from({ length: 400 }, (_, index) => track.sample(track.length * index / 400))
    .reduce((sharpest, point) => Math.abs(point.curve) > Math.abs(sharpest.curve) ? point : sharpest);
  const plan = (temperature) => {
    const race = makeRace(track, { opponents: EVENTS[9] });
    const car = race.cars[1];
    const point = track.sample(corner.s, 0);
    car.point = point;
    car.x = point.x;
    car.z = point.z;
    car.yaw = heading(point.tx, point.tz);
    car.speed = 25;
    car.vx = -Math.sin(car.yaw) * car.speed;
    car.vz = -Math.cos(car.yaw) * car.speed;
    car.nextDecision = 0;
    race.time = 4;
    car.tyreTemp.fill(temperature);
    return botInput(race, car, STEP);
  };
  const optimal = plan(84);
  const cold = plan(-20);
  assert.ok(cold.brake > optimal.brake);
  assert.ok(cold.throttle < optimal.throttle);
});

test('a maximum player build can pull away from developed rivals using the same driving controller', () => {
  const tune = vehicleTune({ handling: 3, engine: 3, acceleration: 3, aero: 3, turbo: 3, nitro: 3, supercharger: 2 }, 'w');
  const race = makeRace(new Circuit(COURSES[0]), { opponents: EVENTS[9], tune });
  // Let the test driver use the player's available top speed.
  race.player.pace = tune.topSpeed;
  for (let tick = 0; tick < 90 / STEP; tick++) stepRace(race, botInput(race, race.player, STEP));
  assert.ok(race.player.progress > Math.max(...race.cars.slice(1).map((car) => car.progress)) + 100);
});

test('the final Season 6 event equips every rival with stage 7 cars that finish Apex Divide', () => {
  const finale = EVENTS.at(-1);
  const tune = vehicleTune({ handling: 7, engine: 7, acceleration: 7, aero: 7, turbo: 7, nitro: 7, supercharger: 7 }, 'w');
  const race = makeRace(new Circuit(COURSES[finale.course]), { opponents: finale, tune });
  for (const rival of race.cars.slice(1)) {
    assert.deepEqual(rival.tune, vehicleTune({ handling: 7, engine: 7, acceleration: 7, aero: 7,
      turbo: 7, nitro: 7, supercharger: 7, tyre: 'medium' }, rival.tune.powertrain.id));
  }
  const previous = makeRace(new Circuit(COURSES[EVENTS.at(-2).course]), {
    opponents: raceOpponents(normalizeProfile(null), EVENTS.length - 2),
  });
  assert.ok(previous.cars.slice(1).every((rival) => rival.tune.aero === 2));
  const configured = raceOpponents(normalizeProfile(null), EVENTS.length - 1);
  assert.equal(configured.rivalStage, 7);
  assert.equal(configured.elite, true);
  assert.ok(EVENTS.slice(0, -1).every((event) => !event.elite));
  race.player.pace = tune.topSpeed;
  for (let tick = 0; tick < 400 / STEP && race.cars.some((car) => car.finishTime === null); tick++) {
    stepRace(race, botInput(race, race.player, STEP));
  }
  assert.ok(race.player.finishTime !== null, 'the max build should complete the finale');
  assert.ok(race.cars.slice(1).every((rival) => rival.finishTime !== null),
    'every stage 7 rival should complete the finale');
});

for (const gridOrder of [[0, 1, 2, 3, 4, 5], [5, 4, 3, 2, 1, 0]]) {
  test(`elite finale rivals beat a maxed benchmark from grid ${gridOrder.join(',')}`, () => {
    const finale = EVENTS.at(-1);
    const tune = vehicleTune({ handling: 7, engine: 7, acceleration: 7, aero: 7,
      turbo: 7, nitro: 7, supercharger: 7 }, 'w');
    function simulate(elite) {
      const race = makeRace(new Circuit(COURSES[finale.course]), {
        opponents: { ...finale, elite }, tune, gridOrder,
      });
      race.player.pace = tune.topSpeed;
      const boostSteps = Array(race.cars.length).fill(0);
      for (let tick = 0; tick < 400 / STEP && race.cars.some((car) => car.finishTime === null); tick++) {
        // The benchmark uses the ordinary controller and the same maxed W car
        // in both races. The championship profile applies only to its opponents.
        stepRace(race, botInput(race, race.player, STEP));
        for (const car of race.cars) {
          if (car.boosting) boostSteps[car.index]++;
          assert.ok(car.nitroFuel >= 0 && car.nitroFuel <= car.nitroCapacity);
        }
      }
      return { race, boostSteps };
    }
    const ordinary = simulate(false).race;
    const { race, boostSteps } = simulate(true);
    assert.ok(race.player.finishTime !== null);
    for (const rival of race.cars.slice(1)) {
      assert.ok(rival.finishTime !== null, `${rival.driver.name} must finish`);
      assert.ok(rival.finishTime < race.player.finishTime - 8,
        `${rival.driver.name} must beat the maxed benchmark by at least eight seconds`);
      assert.ok(rival.finishTime < ordinary.cars[rival.index].finishTime - 10,
        `${rival.driver.name} must improve over its ordinary stage 7 driving by ten seconds`);
      assert.equal(rival.offTrackTime, 0);
      assert.ok(boostSteps[rival.index] > 0, 'elite drivers must actually use their finite nitro');
    }
  });
}

test('rivals handle an entire three-lap race through the peak shower without wrecking', () => {
  const race = makeRace(new Circuit(COURSES[3]), { opponents: EVENTS[9] });
  race.player.finished = true;
  race.player.recovery = 401;
  for (let tick = 0; tick < 400 / STEP && race.cars.slice(1).some((car) => car.finishTime === null); tick++) {
    stepRace(race, { throttle: 0, brake: 0, reverse: 0, steer: 0 });
  }
  for (const car of race.cars.slice(1)) {
    assert.equal(car.lap, 3);
    assert.ok(car.finishTime !== null);
    assert.ok(car.damage < 0.55, `${car.driver.name} took excessive rain damage: ${car.damage}`);
  }
});

for (const course of COURSES) {
  test(`${course.name}: developed rivals race faster and complete a lap without getting stranded`, () => {
    const track = new Circuit(course);
    function simulate(opponents, seconds) {
      const race = makeRace(track, { opponents });
      // A parked player is kept clear of the racing line.
      race.player.recovery = seconds + 1;
      race.player.finished = true;
      let locks = 0;
      let boosts = 0;
      let driftingLocks = 0;
      for (let tick = 0; tick < seconds / STEP; tick++) {
        const surfaces = race.cars.map((car) => car.surface);
        stepRace(race, { throttle: 0, brake: 0, reverse: 0, steer: 0 });
        for (const car of race.cars.slice(1)) {
          if (car.rearLocked) {
            locks++;
            if (car.drifting) driftingLocks++;
            assert.ok(['dirt', 'mud', 'snow', 'gravel'].includes(surfaces[car.index]));
          }
          if (car.boosting) boosts++;
          assert.ok(car.nitroFuel >= 0 && car.nitroFuel <= car.nitroCapacity);
        }
      }
      return { race, locks, boosts, driftingLocks };
    }
    const rookie = simulate(EVENTS[0], 60);
    const developed = simulate(EVENTS[9], 110);
    const average = (race) => race.cars.slice(1).reduce((sum, car) => sum + car.progress, 0) / 5;
    assert.ok(average(developed.race) / 110 > average(rookie.race) / 60 * 1.12);
    for (const car of developed.race.cars.slice(1)) {
      assert.ok(car.lap >= 1, `${car.driver.name} did not finish a lap`);
      assert.ok(car.damage < 0.65, `${car.driver.name} took excessive damage: ${car.damage}`);
    }
    assert.ok(developed.boosts > 0, 'rivals should use their boost tank');
    if (course === COURSES[0]) {
      assert.ok(developed.locks > 0, 'loose turns should trigger controlled handbrake inputs');
      assert.ok(developed.driftingLocks > 0, 'handbrake inputs must produce physical drifts');
    }
  });
}
