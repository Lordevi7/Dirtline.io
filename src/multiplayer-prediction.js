import { angleDelta } from './math.js';
import { STEP, stepPredictedCar } from './race.js';
import { applyCarState } from './multiplayer-race.js';
import { MAX_INPUT_COMMANDS } from './multiplayer-packets.js';
import { sanitizeInput } from './multiplayer-rules.js';

function cloneCar(car) {
  const copy = { ...car, power: { ...car.power }, point: { ...car.point }, renderPrevious: null };
  for (const [key, value] of Object.entries(car)) if (ArrayBuffer.isView(value) && key !== 'ruts') copy[key] = value.slice();
  return copy;
}

export function createLocalPrediction(race) {
  const car = cloneCar(race.player);
  const simulation = { ...race, player: car, cars: race.cars.map((other) => other === race.player ? car : other) };
  let history = [], sequence = 0, acknowledged = 0, lastAt = null, receivedAt = null, accumulator = 0;
  let pending = {}, correction = { x: 0, z: 0, yaw: 0 }, correctionAt = 0;
  let lastSnapshot = -1, ready = false, stopped = false;
  const statistics = { correction: 0, replayedSteps: 0 };
  function step(command) {
    const input = command.input;
    const shift = simulation.countdown <= 0 && input.shiftSequence > (car.lastShiftSequence ?? 0);
    if (shift) car.lastShiftSequence = input.shiftSequence;
    stepPredictedCar(simulation, car, { ...input, gearShift: shift ? input.gearShift : 0 });
    simulation.simTime += STEP;
    if (simulation.countdown > 0) simulation.countdown = Math.max(0, simulation.countdown - STEP);
    else simulation.time += STEP;
  }
  function visible(now) {
    const decay = Math.exp(-Math.max(0, now - correctionAt) / 90);
    return { x: car.x + correction.x * decay, z: car.z + correction.z * decay, yaw: car.yaw + correction.yaw * decay };
  }
  return {
    advance(now, input) {
      const value = sanitizeInput(input);
      pending = { ...value, nitro: Boolean(pending.nitro || value.nitro), launch: Boolean(pending.launch || value.launch) };
      if (lastAt === null) { lastAt = now; return; }
      const elapsed = Math.max(0, (now - lastAt) / 1000); lastAt = Math.max(now, lastAt);
      if (!ready || stopped || car.finished || car.disconnected) return;
      accumulator += Math.min(elapsed, 0.1);
      let steps = 0;
      while (accumulator + 1e-9 >= STEP && steps++ < 9) {
        accumulator -= STEP;
        const command = { sequence: ++sequence, input: { ...pending } };
        history.push(command); pending.nitro = pending.launch = false;
        if (now - receivedAt < 500) step(command);
      }
      if (history.length > 120) history.splice(0, history.length - 120);
    },
    reconcile(snapshot, now) {
      if (stopped || snapshot.sequence <= lastSnapshot) return;
      const state = snapshot.cars.find((tuple) => tuple[0] === car.driver.slot);
      if (!state) return;
      const prior = visible(now);
      const data = snapshot.prediction?.find((tuple) => tuple[0] === car.driver.slot) ?? [car.driver.slot, 0, 0, 0, 0, 0, 0, 0, 1];
      if (data[1] < acknowledged) return;
      acknowledged = data[1]; sequence = Math.max(sequence, acknowledged);
      history = history.filter((command) => command.sequence > acknowledged);
      applyCarState(race, car, state);
      Object.assign(car, { lastShiftSequence: data[2], turnRate: data[3], acceleration: data[4], nitroBurst: data[5], launchTime: data[6] });
      car.power.shiftTime = data[7]; car.power.coupling = data[8];
      car.lateral = Math.cos(car.yaw) * car.vx - Math.sin(car.yaw) * car.vz;
      simulation.simTime = snapshot.simTime; simulation.time = snapshot.time; simulation.countdown = snapshot.countdown;
      simulation.conditions = { wetness: snapshot.wetness, raining: snapshot.wetness > 0.18 }; car.conditions = simulation.conditions;
      for (const command of history) step(command);
      const distance = Math.hypot(prior.x - car.x, prior.z - car.z);
      correction = ready && distance < 8 && !car.finished && !car.disconnected
        ? { x: prior.x - car.x, z: prior.z - car.z, yaw: angleDelta(car.yaw, prior.yaw) } : { x: 0, z: 0, yaw: 0 };
      correctionAt = now; receivedAt = now; lastSnapshot = snapshot.sequence; ready = true;
      if (lastAt === null) lastAt = now;
      statistics.correction = distance; statistics.replayedSteps = history.length;
      // Rules and standings always use the host's latest values.
      Object.assign(race.player, { lap: state[11], progress: state[8], finishTime: state[12], finished: Boolean(state[13] & 1), disconnected: Boolean(state[13] & 2),
        damage: state[15], lastLapAt: state[22], bestLap: state[23] });
    },
    render(now) {
      if (!ready || stopped || race.player.finished || race.player.disconnected) return;
      const pose = visible(now), target = race.player;
      for (const key of ['x', 'z', 'yaw', 'vx', 'vz', 'speed', 'lateral', 'steer', 'turnRate', 'acceleration', 'drifting', 'braking', 'boosting', 'turboOn', 'nitroFuel', 'nitroBurst', 'grip', 'surface', 'dirt']) target[key] = car[key];
      Object.assign(target, pose); Object.assign(target.power, car.power);
      target.point = race.track.project(pose.x, pose.z, car.point.s);
      for (const key of ['wheels', 'ride', 'tyreSpeed', 'tyreSlip', 'tyreTemp', 'tyreWear']) target[key].set(car[key]);
      target.renderPrevious = null;
    },
    stop() { stopped = true; history = []; },
    get commands() { return history.slice(-MAX_INPUT_COMMANDS); },
    get stats() { return { ...statistics, pendingInputs: history.length, acknowledged }; },
  };
}
