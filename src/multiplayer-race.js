import { angleDelta, clamp, mix, wrap } from './math.js';
import { makeRace, STEP, stepRace } from './race.js';
import { loadoutTune } from './multiplayer-build.js';
import { COAST_INPUT, MULTIPLAYER_LAPS, multiplayerDrivers, multiplayerTune, NEUTRAL_INPUT, RACE_COUNTDOWN, REMOTE_INTERPOLATION_DELAY } from './multiplayer-rules.js';

export function makeMultiplayerRace(track, roster, slot = 1) {
  const drivers = multiplayerDrivers(roster);
  const playerIndex = drivers.findIndex((driver) => driver.slot === slot);
  if (playerIndex < 0 || drivers.length > 8) throw new Error('Invalid multiplayer roster');
  const race = makeRace(track, { drivers, tune: multiplayerTune(), playerIndex, multiplayer: true, laps: MULTIPLAYER_LAPS });
  for (const car of race.cars) {
    const loadout = roster.find(p => p.slot === car.driver.slot)?.loadout;
    if (loadout) {
      const rebuilt = makeRace(track, { drivers: [car.driver], tune: loadoutTune(loadout), multiplayer: true, laps: MULTIPLAYER_LAPS });
      const index = car.index; Object.assign(car, rebuilt.player, { index });
    }
  }
  race.countdown = RACE_COUNTDOWN;
  race.simTime = 0;
  race.accumulator = 0;
  race.results = [];
  race.goalTime = track.course.goalTime;
  race.inputsByIndex = {};
  race.performance = { steps: 0, costMs: 0, droppedSeconds: 0 };
  return race;
}

function remember(car) {
  car.renderPrevious = { x: car.x, y: car.point.y, z: car.z, yaw: car.yaw,
    wheels: Array.from(car.wheels), ride: Array.from(car.ride) };
}

// The host alone calls this fixed 90 Hz simulation. Each step is below 0.05 s.
export function advanceMultiplayerRace(race, seconds, inputs, now, onFinish = () => {}, onLap = () => {}) {
  const started = performance.now();
  const previousLaps = race.cars.map((car) => car.lap);
  race.accumulator += Math.min(Math.max(seconds, 0), 2);
  let steps = 0;
  while (race.accumulator + 1e-9 >= STEP && steps < 12) {
    steps++;
    race.accumulator -= STEP;
    race.simTime += STEP;
    for (const car of race.cars) {
      const record = inputs.get(car.driver.slot);
      if (record?.commands?.length) {
        const command = record.commands.shift();
        record.input = command.input;
        car.lastInputSequence = command.sequence;
      }
      if (record && now - record.at < 500 && !record.input.inactive) car.power.manual = Boolean(record.input.manual);
    }
    if (race.countdown > 0) { race.countdown = Math.max(0, race.countdown - STEP); continue; }
    if (!race.cars.some((car) => !car.finished && !car.disconnected)) break;
    for (const car of race.cars) {
      remember(car);
      const record = inputs.get(car.driver.slot);
      const input = record && now - record.at < 500 ? record.input : COAST_INPUT;
      // Repeat a numbered shift in packets until it arrives; consume it only once.
      // This survives a dropped realtime packet without shifting every physics step.
      const newShift = input.shiftSequence > (car.lastShiftSequence ?? 0);
      race.inputsByIndex[car.index] = { ...input, gearShift: newShift ? input.gearShift : 0 };
      if (newShift) car.lastShiftSequence = input.shiftSequence;
      if (record) record.input = { ...record.input, nitro: false, launch: false };
    }
    stepRace(race, race.inputsByIndex[race.player.index] ?? NEUTRAL_INPUT, STEP);
    for (const [index, car] of race.cars.entries()) {
      if (car.lap <= previousLaps[index]) continue;
      previousLaps[index] = car.lap;
      // Publish crossings before FINISH/END, including the final lap. Movement
      // snapshots can be lost without losing exact lap timing.
      onLap({ slot: car.driver.slot, lap: car.lap, lastLapAt: car.lastLapAt, lapSplit: car.lapSplit, bestLap: car.bestLap });
    }
    const newFinishers = race.cars.filter((car) => car.finished && car.finishTime !== null && !car.finishRank)
      .sort((a, b) => a.finishTime - b.finishTime || a.driver.slot - b.driver.slot);
    for (const car of newFinishers) {
      car.finishRank = race.results.filter((result) => result.status !== 'disconnected').length + 1;
      const result = { slot: car.driver.slot, name: car.driver.name, status: 'finished', rank: car.finishRank, time: car.finishTime };
      race.results.push(result);
      onFinish(result);
    }
  }
  // A suspended tab must not run hundreds of physics steps before it can send
  // another packet. Slow the simulation under overload, never increase dt.
  if (race.accumulator >= STEP) {
    const remainder = race.accumulator % STEP;
    race.performance.droppedSeconds += race.accumulator - remainder;
    race.accumulator = remainder;
  }
  race.performance.steps = steps;
  race.performance.costMs = performance.now() - started;
}

export function receiveDrivingInput(race, inputs, slot, input, at, commands = []) {
  const car = race.cars.find((candidate) => candidate.driver.slot === slot);
  if (!car || car.finished || car.disconnected) return;
  const previous = inputs.get(slot);
  if (!commands.length) { inputs.set(slot, { input, at, commands: [] }); return; }
  const pending = new Map((previous?.commands ?? []).map((command) => [command.sequence, command]));
  for (const command of commands) if (command.sequence > (car.lastInputSequence ?? 0)) pending.set(command.sequence, command);
  const queue = [...pending.values()].sort((a, b) => a.sequence - b.sequence).slice(-45);
  inputs.set(slot, { input: previous?.input ?? COAST_INPUT, at, commands: queue });
}

export function eliminateDriver(race, slot) {
  const car = race.cars.find((candidate) => candidate.driver.slot === slot);
  if (!car || car.disconnected || car.finishTime !== null) return null;
  car.disconnected = true;
  car.finished = true;
  car.vx = car.vz = car.speed = 0;
  car.boosting = false;
  const result = { slot, name: car.driver.name, status: 'disconnected', rank: null, time: null };
  race.results.push(result);
  return result;
}

export function awardDisconnectWin(race, slot) {
  const car = race.cars.find((candidate) => candidate.driver.slot === slot);
  if (!car || car.disconnected || car.finished) return null;
  car.finished = true;
  car.finishTime = race.time;
  car.finishRank = 1;
  const result = { slot, name: car.driver.name, status: 'forfeit-win', rank: 1, time: race.time };
  race.results.push(result);
  return result;
}

const round = (value) => Math.round(value * 1000) / 1000;
// Compact fixed-field car tuples: slot, pose, velocity, progress, flags, HUD, suspension.
export function packCar(car) {
  const flags = Number(car.finished) | Number(car.disconnected) << 1 | Number(car.drifting) << 2
    | Number(car.braking) << 3 | Number(car.boosting) << 4 | Number(car.turboOn) << 5
    | Number(car.power.manual) << 6 | Number(car.power.coupling < 0.23) << 7
    | Number(car.power.shiftTime > 0) << 8 | Number(car.power.limiter) << 9;
  return [car.driver.slot, round(car.x), round(car.z), round(car.yaw), round(car.vx), round(car.vz), round(car.point.s), round(car.point.lane),
    round(car.progress), round(car.speed), round(car.steer), car.lap, car.finishTime, flags, round(car.nitroFuel), round(car.damage), round(car.dirt),
    round(car.grip), Math.round(car.power.rpm), car.power.gear, round(car.power.throttle), round(car.power.pressure), car.lastLapAt, car.bestLap,
    ...Array.from(car.wheels, round), ...Array.from(car.ride, round),
    round(car.tyreTemp.reduce((a, b) => a + b) / 4), round(car.tyreWear.reduce((a, b) => a + b) / 4)];
}

export function snapshotRace(race, roundId, sequence) {
  return { type: 'STATE', round: roundId, sequence, simTime: race.simTime, time: race.time, countdown: race.countdown,
    wetness: race.conditions.wetness, cars: race.cars.map(packCar),
    prediction: race.cars.map((car) => [car.driver.slot, car.lastInputSequence ?? 0, car.lastShiftSequence ?? 0,
      car.turnRate, car.acceleration, car.nitroBurst, car.launchTime, car.power.shiftTime, car.power.coupling]) };
}

export function applyCarState(race, car, state, before = state, alpha = 1) {
  const lerp = (index) => mix(before[index], state[index], alpha);
  car.x = lerp(1); car.z = lerp(2);
  car.yaw = before[3] + angleDelta(before[3], state[3]) * alpha;
  car.vx = lerp(4); car.vz = lerp(5);
  const deltaS = wrap(state[6] - before[6] + race.track.length / 2, race.track.length) - race.track.length / 2;
  car.point = race.track.sample(before[6] + deltaS * alpha, lerp(7));
  car.progress = lerp(8); car.speed = lerp(9); car.steer = lerp(10); car.lap = state[11];
  car.finishTime = state[12];
  car.finished = Boolean(state[13] & 1); car.disconnected = Boolean(state[13] & 2);
  car.drifting = Boolean(state[13] & 4); car.braking = Boolean(state[13] & 8);
  car.boosting = Boolean(state[13] & 16); car.turboOn = Boolean(state[13] & 32);
  car.power.manual = Boolean(state[13] & 64); car.power.coupling = state[13] & 128 ? 0 : 1;
  car.power.shiftTime = state[13] & 256 ? 0.1 : 0; car.power.limiter = Boolean(state[13] & 512);
  car.nitroFuel = state[14]; car.damage = state[15]; car.dirt = state[16]; car.grip = state[17];
  car.power.rpm = lerp(18); car.power.gear = state[19]; car.power.throttle = lerp(20); car.power.pressure = lerp(21);
  car.power.phase += 0.08; car.lastLapAt = state[22]; car.bestLap = state[23];
  for (let i = 0; i < 4; i++) { car.wheels[i] = lerp(24 + i); car.ride[i] = lerp(28 + i); }
  car.tyreTemp.fill(state[32]); car.tyreWear.fill(state[33]);
  car.surface = race.track.surfaceAt(car.point.s, car.point.lane);
  car.renderPrevious = null;
}

// A 120 ms delay leaves jitter headroom after one lost 50 ms snapshot.
// Terminal results are reliable and always take precedence over delayed snapshots.
export function createSnapshotBuffer(race, { prediction = null, delay = REMOTE_INTERPOLATION_DELAY } = {}) {
  const snapshots = [];
  const terminals = new Map();
  const laps = new Map();
  let sequence = -1;
  let playbackTime = -Infinity, lastRenderAt = null, clockOffset = null;
  function restoreLaps() {
    for (const car of race.cars) {
      const lap = laps.get(car.driver.slot);
      if (lap && lap.lap >= car.lap) Object.assign(car, lap);
    }
  }
  return {
    push(snapshot, now) {
      if (!Number.isSafeInteger(snapshot.sequence) || snapshot.sequence <= sequence
        || ![snapshot.simTime, snapshot.time, snapshot.countdown, snapshot.wetness].every(Number.isFinite)
        || !Array.isArray(snapshot.cars) || snapshot.cars.length !== race.cars.length
        || !snapshot.cars.every((tuple) => Array.isArray(tuple) && tuple.length === 34
          && tuple.every((value, index) => Number.isFinite(value) || (value === null && (index === 12 || index === 23))))) return false;
      sequence = snapshot.sequence;
      snapshots.push({ ...snapshot, received: now });
      while (snapshots.length > 16) snapshots.shift();
      // Estimate the host timeline without resetting playback to each packet's
      // arrival time: jitter would otherwise move the desired time backwards.
      const offset = now / 1000 - snapshot.simTime;
      clockOffset = clockOffset === null ? offset : mix(clockOffset, offset, 0.1);
      prediction?.reconcile(snapshot, now);
      restoreLaps();
      return true;
    },
    lap(event) {
      if (!race.cars.some((car) => car.driver.slot === event.slot)
        || !Number.isInteger(event.lap) || event.lap < 1 || event.lap > race.laps
        || ![event.lastLapAt, event.lapSplit, event.bestLap].every((value) => Number.isFinite(value) && value >= 0)
        || event.lap <= (laps.get(event.slot)?.lap ?? 0)) return false;
      laps.set(event.slot, { lap: event.lap, lastLapAt: event.lastLapAt, lapSplit: event.lapSplit, bestLap: event.bestLap });
      restoreLaps();
      return true;
    },
    terminal(result) {
      terminals.set(result.slot, result);
      if (result.slot === race.player.driver.slot) prediction?.stop();
      const car = race.cars.find((candidate) => candidate.driver.slot === result.slot);
      if (car) { car.finished = true; car.disconnected = result.status === 'disconnected'; car.finishTime = result.time; car.finishRank = result.rank; }
    },
    render(now, predict = true) {
      if (!snapshots.length) return;
      const latest = snapshots.at(-1);
      const desired = Math.min(latest.simTime, now / 1000 - clockOffset - delay);
      // Packet arrival jitter must never rewind a car toward its chasing camera.
      // Catch up gradually after a delay rather than jumping on each new packet.
      const elapsed = lastRenderAt === null ? 0 : Math.max(0, (now - lastRenderAt) / 1000);
      playbackTime = Number.isFinite(playbackTime)
        ? Math.min(latest.simTime, Math.max(playbackTime, Math.min(desired, playbackTime + elapsed * 1.12))) : desired;
      lastRenderAt = now;
      const target = playbackTime;
      let before = snapshots[0], after = latest;
      for (const item of snapshots) { if (item.simTime <= target) before = item; if (item.simTime >= target) { after = item; break; } }
      const alpha = before === after ? 1 : clamp((target - before.simTime) / (after.simTime - before.simTime), 0, 1);
      for (const car of race.cars) {
        if (car === race.player && prediction && predict && !terminals.has(car.driver.slot)) continue;
        const state = after.cars.find((tuple) => tuple[0] === car.driver.slot);
        const prior = before.cars.find((tuple) => tuple[0] === car.driver.slot) ?? state;
        if (state) applyCarState(race, car, state, prior, alpha);
        const terminal = terminals.get(car.driver.slot);
        if (terminal) this.terminal(terminal);
      }
      race.time = latest.time;
      race.countdown = latest.countdown;
      race.conditions.wetness = latest.wetness;
      race.conditions.raining = latest.wetness > 0.18;
      if (predict) prediction?.render(now);
      restoreLaps();
    },
  };
}
