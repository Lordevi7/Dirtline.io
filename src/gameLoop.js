import { createNetRoom } from './netRoom.js';
import { createCarInterpolation } from './carInterpolation.js';
import { makeMultiplayerRace } from './multiplayer-race.js';
import { COAST_INPUT, sanitizeInput } from './multiplayer-rules.js';
import { STEP, WHEEL_RADIUS, stepPredictedCar, botInput } from './race.js';
import { wrap, clamp, smoothstep } from './math.js';
import { wrongWaySeconds } from './raceRules.js';

// Local 90 Hz fixed physics is consumed every render frame. The independent
// 40 ms room timer reads the latest pose; physics never waits for that timer.
export function createMultiplayerSession(hooks, options = {}) {
  const now = options.now ?? (() => Date.now());
  let race = null, remote = null, lastFrame = null, accumulator = 0, generation = 0;
  let active = !globalThis.document?.hidden, wheelSpin = 0, pendingNitro = false, pendingLaunch = false;
  let debug = false, debugAt = 0, respawnUntil = 0, wrongWay = 0;
  const botPackets = new Map();
  const emit = (event, ...args) => hooks[event]?.(...args);
  function reset() {
    generation++; remote?.clear(); remote = null; race = null; lastFrame = null; accumulator = 0;
    pendingNitro = pendingLaunch = false; wheelSpin = 0; respawnUntil = wrongWay = 0; botPackets.clear();
  }
  function result(result) {
    if (!race) return;
    const car = race.cars.find(c => c.driver.slot === result.slot);
    if (!car) return;
    car.finished = true; car.disconnected = result.status === 'disconnected';
    car.finishTime = result.time; car.finishRank = result.rank;
    const index = race.results.findIndex(r => r.slot === result.slot);
    if (index < 0) race.results.push(result); else race.results[index] = result;
    emit('onResults', race.results, room.phase === 'ended');
    emit('onBanner', result.status === 'disconnected' ? `Player ${result.slot} lost connection.` : `Player ${result.slot} finished #${result.rank}!`);
  }
  const room = createNetRoom({
    onPhase(phase) { if (phase === 'voting') reset(); emit('onPhase', phase); },
    onHostOpen: code => emit('onHostOpen', code), onWelcome: value => emit('onWelcome', value),
    onRoster: value => emit('onRoster', value), onStatus: value => emit('onStatus', value),
    onVotes: value => emit('onVotes', value),
    async onPrepare(message) {
      const ticket = ++generation;
      try {
        // Track projection/collision data exists before the scene hook. The hook
        // may asynchronously load additional colliders/assets; await all of it.
        const track = await (hooks.loadMap?.(message.mapId) ?? hooks.tracks[message.mapId]);
        if (ticket !== generation || room.phase !== 'loading') return;
        race = makeMultiplayerRace(track, message.players, room.slot);
        await hooks.onInstallRace?.(race);
        if (ticket !== generation || room.phase !== 'loading') return;
        remote = createCarInterpolation(track, { now, onRemove: (slot, car, view) => emit('onRemoveCar', slot, car, view) });
        const activeSlots = room.transport.activeSlots;
        for (const car of race.cars) {
          if (car.driver.bot) botPackets.set(car.driver.slot, new Float32Array(13));
          if (!activeSlots.includes(car.driver.slot)) {
            car.disconnected = car.finished = true;
            const view = hooks.getCarView?.(car); view?.root.removeFromParent(); emit('onRemoveCar', car.driver.slot, car, view);
          } else if (car !== race.player && !car.disconnected) remote.add(car.driver.slot, car, hooks.getCarView?.(car));
        }
        lastFrame = null; accumulator = 0; room.mapReady(message.round, message.mapId, track);
      } catch (error) { if (ticket === generation) room.loadingFailed(error); }
    },
    onGo() { lastFrame = null; accumulator = 0; },
    onMigration(role) { emit('onMigration', role); },
    onChat: (p, text) => emit('onChat', p, text),
    onFinishCountdown: seconds => emit('onFinishCountdown', seconds),
    onCorrection(event) {
      if (!race || !event.correction) return;
      const car = race.cars.find(c => c.driver.slot === event.slot);
      if (!car) return;
      if (car === race.player || car.driver.bot && room.role === 'host') {
        const c = event.correction;
        Object.assign(car, { x: c.x, z: c.z, yaw: c.yaw, vx: 0, vz: 0, speed: 0, verticalY: c.y, point: race.track.sample(c.s, 0), renderPrevious: null });
        car.respawnUntil = c.until; if (car === race.player) { respawnUntil = c.until; wrongWay = 0; }
      }
      if (event.reason) emit('onBanner', event.reason);
    },
    onCarState(slot, packet) { remote?.receive(slot, packet); },
    onPeerLeave(slot) {
      const car = race?.cars.find(c => c.driver.slot === slot);
      if (car) { car.disconnected = true; car.finished = true; }
      remote?.remove(slot);
    },
    onLap(event) {
      const car = race?.cars.find(c => c.driver.slot === event.slot);
      if (car && event.lap >= car.lap) Object.assign(car, { lap: event.lap, lastLapAt: event.lastLapAt, lapSplit: event.lapSplit, bestLap: event.bestLap });
    },
    onFinish: result,
    onEnd(results, raceId, mapId) { emit('onResults', race?.results ?? [], true); emit('onComplete', results, raceId, mapId, room.slot); },
    onReset() { reset(); emit('onRoster', room.transport.roster); },
    onLost(message) { generation++; remote?.clear(); if (race) for (const car of race.cars) car.finished = true; emit('onLost', message); },
    readCarState(out) {
      if (!race || race.player.disconnected) return false;
      const car = race.player, halfYaw = car.yaw / 2;
      out[0] = car.x; out[1] = car.verticalY ?? car.point.y; out[2] = car.z;
      out[3] = 0; out[4] = Math.sin(halfYaw); out[5] = 0; out[6] = Math.cos(halfYaw);
      out[7] = car.vx; out[8] = 0; out[9] = car.vz;
      const steer = clamp(car.steer * car.tune.steering * (1 - car.tune.powerSteerLoss * car.power.throttle), -1, 1);
      out[10] = -steer * (0.49 - 0.27 * smoothstep(0, 48, Math.abs(car.speed)));
      out[11] = wheelSpin; out[12] = Number(car.drifting); return true;
    },
    readBotStates() {
      if (!race || room.role !== 'host') return [];
      const packets = [];
      for (const car of race.cars) {
        if (!car.driver.bot || car.finished) continue;
        const out = botPackets.get(car.driver.slot), half = car.yaw / 2;
        out.set([car.x, car.verticalY ?? car.point.y, car.z, 0, Math.sin(half), 0, Math.cos(half), car.vx, 0, car.vz, car.steer, car.botWheelSpin ?? 0, Number(car.drifting)]);
        packets.push([car.driver.slot, out]);
      }
      return packets;
    },
  }, options);
  function stepLocal(input, dt) {
    const car = race.player, previousS = car.point.s, oldProgress = car.progress;
    const shift = input.shiftSequence > (car.lastShiftSequence ?? 0);
    if (shift) car.lastShiftSequence = input.shiftSequence;
    input.gearShift = shift ? input.gearShift : 0;
    stepPredictedCar(race, car, input, dt);
    wheelSpin = (wheelSpin - car.tyreSpeed[0] / WHEEL_RADIUS * dt) % (Math.PI * 2);
    const delta = wrap(car.point.s - previousS + race.track.length / 2, race.track.length) - race.track.length / 2;
    car.progress += delta; car.furthest = Math.max(car.furthest, car.progress);
    if (!car.started && oldProgress < 0 && car.progress >= 0) {
      car.started = true; car.lastLapAt = race.time - dt + dt * -oldProgress / delta;
    }
    wrongWay = wrongWaySeconds(car, race.track, dt, wrongWay);
    emit('onWrongWay', wrongWay > 2);
  }
  function render(timestamp = now()) {
    const elapsed = lastFrame === null ? 0 : Math.max(0, (timestamp - lastFrame) / 1000);
    lastFrame = timestamp;
    if (!race || !['loading', 'racing', 'ended'].includes(room.phase)) return;
    if (room.phase === 'racing') {
      const timeline = (room.hostNow() - room.startTimestamp) / 1000;
      race.countdown = Math.max(0, -timeline); race.time = Math.max(0, timeline);
      const input = sanitizeInput(active ? hooks.readInput() : COAST_INPUT);
      pendingNitro ||= input.nitro; pendingLaunch ||= input.launch;
      if (race.countdown <= 0 && !race.player.disconnected) {
        accumulator += Math.min(elapsed, 0.05);
        const timelineTime = race.time;
        let steps = 0;
        while (accumulator + 1e-9 >= STEP && steps < 5) {
          accumulator -= STEP; steps++; race.time = Math.max(0, timelineTime - accumulator);
          input.nitro = pendingNitro; input.launch = pendingLaunch;
          if (!race.player.finished && room.hostNow() >= respawnUntil) stepLocal(input, STEP);
          if (room.role === 'host') for (const car of race.cars) {
            if (!car.driver.bot || car.finished || room.hostNow() < (car.respawnUntil ?? 0)) continue;
            stepPredictedCar(race, car, botInput(race, car, STEP), STEP);
            car.botWheelSpin = (car.botWheelSpin ?? 0) - car.speed / WHEEL_RADIUS * STEP;
          }
          pendingNitro = pendingLaunch = false;
        }
        race.time = timelineTime; race.performance.steps = steps;
      } else accumulator = 0;
    }
    remote?.update(elapsed, room.role === 'host');
    if (debug && timestamp >= debugAt) { debugAt = timestamp + 200; emit('onDebug', metrics()); }
  }
  function metrics() { return { ...room.metrics, packetAges: remote?.packetAges ?? {} }; }
  return {
    get room() { return room.transport; },
    host: () => { reset(); room.host(); }, join: code => { reset(); return room.join(code); },
    beginVoting: () => room.beginVoting(), setReady: value => room.setReady(value), vote: course => room.vote(course),
    fillBots() { room.transport.fillBots(); return room.beginVoting(); }, respawn: () => room.respawn(), chat: text => room.chat(text),
    redo: () => room.redo(), leave() { reset(); room.leave(); emit('onLeave'); }, offline: () => room.offline(),
    setActive(value) { active = value; if (!value) pendingNitro = pendingLaunch = false; },
    // UI-only work may run on a background clock; car sends belong to netRoom.
    tick() {}, render, poseRemote: slot => remote?.pose(slot),
    toggleDebug() { debug = !debug; emit('onDebug', debug ? metrics() : null); return debug; },
    get phase() { return room.phase; }, get role() { return room.role; }, get race() { return race; },
    get slot() { return room.slot; }, get round() { return room.round; }, get roomGone() { return room.roomGone; },
    get renderAlpha() { return 1; }, get performance() { return { physics: race?.performance, network: metrics() }; },
  };
}

// This small render adapter keeps the multiplayer frame out of the application
// menu/solo loop and applies the smoothed full quaternion after the common pose.
export function renderMultiplayerFrame(session, race, views, delta, poseCar, effects) {
  for (const car of race.cars) {
    const view = views[car.index];
    if (!view || car.disconnected) continue;
    poseCar(view, car, Math.min(delta, 0.05), false, 1);
    if (car !== race.player && !(car.driver.bot && session.role === 'host')) session.poseRemote(car.driver.slot);
  }
  effects.step(race, Math.min(delta, 0.05));
}
