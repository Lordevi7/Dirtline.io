import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Circuit, COURSES } from '../src/track.js';
import { STEP } from '../src/race.js';
import { advanceMultiplayerRace, createSnapshotBuffer, makeMultiplayerRace, receiveDrivingInput, snapshotRace } from '../src/multiplayer-race.js';
import { createLocalPrediction } from '../src/multiplayer-prediction.js';
import { decodeRacePacket, encodeInput, encodeSnapshot, MAX_INPUT_COMMANDS } from '../src/multiplayer-packets.js';
import { sanitizeInput } from '../src/multiplayer-rules.js';

const track = new Circuit(COURSES[0]);
const roster = (count) => Array.from({ length: count }, (_, index) => ({ slot: index + 1, connected: true }));
function running(count = 2, slot = 1) {
  const race = makeMultiplayerRace(track, roster(count), slot);
  race.countdown = 0; race.simTime = 5; race.time = 2; return race;
}

test('binary snapshots preserve car state and exact finishes within quantization tolerances', () => {
  const race = running(10);
  for (const car of race.cars) {
    Object.assign(car, { yaw: Math.PI - 0.01, vx: 16.128, vz: -38.453, speed: 41.71, steer: -0.63,
      damage: 0.3, dirt: 0.82, lastInputSequence: 150, lastShiftSequence: 12, nitroBurst: 0.57 });
    Object.assign(car.power, { rpm: 5682, gear: 3, manual: true, coupling: 0.85, pressure: 0.65, throttle: 0.72 });
  }
  race.cars[0].finished = true; race.cars[0].finishTime = 123.456789123;
  const snapshot = snapshotRace(race, 5, 42), encoded = encodeSnapshot(snapshot);
  assert.equal(encoded.byteLength, 974);
  const decoded = decodeRacePacket(encoded);
  assert.equal(decoded.round, 5); assert.equal(decoded.sequence, 42); assert.equal(decoded.cars.length, 10);
  for (let car = 0; car < 10; car++) for (let field = 0; field < 34; field++) {
    const expected = snapshot.cars[car][field], actual = decoded.cars[car][field];
    if (expected === null) assert.equal(actual, null);
    else assert.ok(Math.abs(actual - expected) < 0.009, `car ${car}, field ${field}: ${actual} vs ${expected}`);
  }
  assert.equal(decoded.cars[0][12], race.cars[0].finishTime);
  assert.equal(decoded.prediction[5][1], 150); assert.equal(decoded.prediction[5][2], 12);
  const padded = new Uint8Array(encoded.byteLength + 8); padded.set(new Uint8Array(encoded), 4);
  assert.ok(decodeRacePacket(padded.subarray(4, -4)), 'typed array byte offsets work');
  assert.ok(encoded.byteLength < JSON.stringify(snapshot).length * 0.5);
});

test('binary decoding rejects corrupt, truncated, incompatible, and duplicate car packets', () => {
  const original = encodeSnapshot(snapshotRace(running(), 1, 1));
  for (let length = 0; length < original.byteLength; length++) assert.equal(decodeRacePacket(original.slice(0, length)), null);
  for (const offset of [0, 2, 3, 23]) {
    const corrupted = original.slice(0); new Uint8Array(corrupted)[offset] = 255;
    assert.equal(decodeRacePacket(corrupted), null);
  }
  const duplicate = original.slice(0); new Uint8Array(duplicate)[24 + 95] = 1;
  assert.equal(decodeRacePacket(duplicate), null);
  const nonfinite = original.slice(0); new DataView(nonfinite).setFloat32(12, NaN);
  assert.equal(decodeRacePacket(nonfinite), null);
});

test('binary input batches bound redundancy and preserve one-time actions and shift IDs', () => {
  const commands = Array.from({ length: 40 }, (_, index) => ({ sequence: index + 1,
    input: { throttle: 1, steer: -0.5, brake: 0.3, manual: true, gearShift: -1, shiftSequence: 13, nitro: index === 39 } }));
  const packet = encodeInput(3, 15, {}, commands), decoded = decodeRacePacket(packet);
  assert.equal(packet.byteLength, 13 + MAX_INPUT_COMMANDS * 13);
  assert.equal(decoded.commands.length, MAX_INPUT_COMMANDS);
  assert.equal(decoded.commands[0].sequence, 17); assert.equal(decoded.commands.at(-1).sequence, 40);
  assert.equal(decoded.input.shiftSequence, 13); assert.equal(decoded.input.gearShift, -1);
  assert.equal(decoded.input.nitro, true); assert.equal(decoded.input.manual, true);
  assert.ok(Math.abs(decoded.input.steer + 0.5) < 0.005);
  assert.equal(decodeRacePacket(packet.slice(0, -1)), null);
});

test('local throttle, brake and shifts predict before any host response, without changing race rules', () => {
  const host = running(), client = running(2, 2), prediction = createLocalPrediction(client);
  prediction.reconcile(snapshotRace(host, 1, 1), 1000);
  const start = { x: client.player.x, z: client.player.z };
  prediction.advance(1012, { throttle: 1 }); prediction.render(1012);
  assert.ok(client.player.speed > 0);
  assert.ok(Math.hypot(client.player.x - start.x, client.player.z - start.z) > 0);
  assert.equal(host.cars[1].speed, 0); assert.equal(client.time, 2); assert.equal(client.player.lap, 0);
  prediction.advance(1024, { throttle: 1, manual: true, gearShift: 1, shiftSequence: 1 }); prediction.render(1024);
  assert.equal(client.player.power.gear, 2);
  prediction.reconcile(snapshotRace(host, 1, 2), 1025); prediction.render(1025);
  assert.equal(client.player.power.gear, 2, 'unacknowledged shifts replay exactly once');
  const inputs = new Map();
  receiveDrivingInput(host, inputs, 2, {}, 1025, prediction.commands);
  advanceMultiplayerRace(host, STEP * 2, inputs, 1025);
  prediction.reconcile(snapshotRace(host, 1, 3), 1030); prediction.render(1030);
  assert.equal(prediction.stats.pendingInputs, 0); assert.equal(prediction.stats.acknowledged, 2);
  assert.equal(client.player.power.gear, host.cars[1].power.gear);
  assert.ok(Math.hypot(client.player.x - host.cars[1].x, client.player.z - host.cars[1].z) < 0.02);
  assert.equal(client.time, 2, 'only snapshot playback changes the race clock');
  const fast = running(); fast.cars[1].vx = fast.cars[1].point.tx * 20; fast.cars[1].vz = fast.cars[1].point.tz * 20; fast.cars[1].speed = 20;
  prediction.reconcile(snapshotRace(fast, 1, 4), 1040);
  prediction.advance(1140, { brake: 1 }); prediction.render(1140);
  assert.ok(client.player.speed < 20 && client.player.braking);
});

test('input redundancy is deduplicated at the host and acknowledged only after physics consumes it', () => {
  const host = running(), inputs = new Map();
  const commands = [1, 2, 3].map((sequence) => ({ sequence, input: { throttle: 1, manual: true, gearShift: 1, shiftSequence: 1 } }));
  receiveDrivingInput(host, inputs, 2, {}, 1000, commands);
  receiveDrivingInput(host, inputs, 2, {}, 1001, commands);
  assert.equal(snapshotRace(host, 1, 1).prediction[1][1], 0);
  advanceMultiplayerRace(host, STEP * 3, inputs, 1001);
  assert.equal(host.cars[1].power.gear, 2); assert.equal(host.cars[1].lastInputSequence, 3);
  receiveDrivingInput(host, inputs, 2, {}, 1020, commands);
  assert.equal(inputs.get(2).commands.length, 0);
});

test('snapshot playback buffers remote cars by 120 ms and authoritative finishes stop prediction', () => {
  const host = running(), client = running(2, 2), prediction = createLocalPrediction(client);
  const buffer = createSnapshotBuffer(client, { prediction });
  host.simTime = 1; host.cars[0].x = 10; buffer.push(snapshotRace(host, 1, 1), 1000);
  host.simTime = 1.14; host.cars[0].x = 24; buffer.push(snapshotRace(host, 1, 2), 1140);
  buffer.render(1140); assert.ok(Math.abs(client.cars[0].x - 12) < 0.001);
  buffer.terminal({ slot: 2, time: 12.345678, rank: 1, status: 'finished' });
  prediction.advance(1200, { throttle: 1 }); buffer.render(1200);
  assert.equal(client.player.finished, true); assert.equal(client.player.finishTime, 12.345678);
});

test('120 ms interpolation reduces pauses after isolated 20 Hz packet drops with 20 ms of arrival jitter', () => {
  function playback(delay) {
    const host = running(), client = running(2, 2), buffer = createSnapshotBuffer(client, delay === undefined ? {} : { delay });
    const deliveries = [];
    for (let sequence = 1; sequence <= 80; sequence++) {
      const sent = sequence * 50;
      host.simTime = sent / 1000; host.cars[0].x = host.simTime * 20;
      if (sequence % 8 !== 4) deliveries.push({ at: sent + [75, 75, 75, 65, 75, 85, 75, 75][sequence % 8],
        snapshot: decodeRacePacket(encodeSnapshot(snapshotRace(host, 1, sequence))) });
    }
    let previous, latestX = 0, frozenMs = 0;
    for (let now = 0; now <= 3900; now += 5) {
      while (deliveries.length && deliveries[0].at <= now) {
        const { snapshot } = deliveries.shift(); latestX = snapshot.cars[0][1]; buffer.push(snapshot, now);
      }
      buffer.render(now);
      const x = client.cars[0].x;
      if (now > 500) {
        assert.ok(x >= previous - 1e-8, 'remote motion never rewinds');
        assert.ok(x <= latestX + 1e-8, 'remote motion never extrapolates');
        if (Math.abs(x - previous) < 1e-8) frozenMs += 5;
      }
      previous = x;
    }
    return frozenMs;
  }
  const prior = playback(0.1), tuned = playback();
  assert.ok(prior > 0, 'the original buffer starves after isolated drops');
  assert.equal(tuned, 0, 'extra jitter headroom absorbs the drop without freezing');
});

test('a multi-second host stall has bounded work and retains a fractional fixed-step accumulator', () => {
  const host = running(10);
  const before = host.simTime;
  advanceMultiplayerRace(host, 2, new Map(), 2000);
  assert.equal(host.performance.steps, 12);
  assert.ok(host.simTime - before <= STEP * 12 + 1e-8);
  assert.ok(host.accumulator >= 0 && host.accumulator < STEP);
  assert.ok(host.performance.droppedSeconds > 1.8);
});

test('reliable lap timing survives stale snapshots, interpolation and local reconciliation', () => {
  const host = running(), client = running(2, 2), prediction = createLocalPrediction(client);
  const buffer = createSnapshotBuffer(client, { prediction });
  buffer.push(snapshotRace(host, 1, 1), 0);
  for (const slot of [1, 2]) {
    const event = { slot, lap: 1, lastLapAt: 12.3456789123, lapSplit: 11.123456789, bestLap: 11.123456789 };
    assert.equal(buffer.lap(event), true);
    assert.equal(buffer.lap({ ...event, lastLapAt: 99 }), false, 'duplicates cannot replace exact times');
    assert.equal(buffer.lap({ ...event, lap: 0 }), false);
    assert.equal(buffer.lap({ ...event, lap: 5 }), false);
    assert.equal(buffer.lap({ ...event, lap: 2, bestLap: NaN }), false);
  }
  assert.equal(buffer.lap({ slot: 99, lap: 1, lastLapAt: 1, lapSplit: 1, bestLap: 1 }), false);
  host.simTime += 0.05; buffer.push(snapshotRace(host, 1, 2), 50);
  buffer.render(75);
  for (const car of client.cars) {
    assert.equal(car.lap, 1); assert.equal(car.lastLapAt, 12.3456789123);
    assert.equal(car.lapSplit, 11.123456789); assert.equal(car.bestLap, 11.123456789);
  }
  for (const car of host.cars) Object.assign(car, { lap: 2, lastLapAt: 24, bestLap: 10 });
  host.simTime += 0.05; buffer.push(snapshotRace(host, 1, 3), 100); buffer.render(250);
  for (const car of client.cars) {
    assert.equal(car.lap, 2, 'a newer snapshot can advance beyond the confirmed lap');
    assert.equal(car.lastLapAt, 24); assert.equal(car.bestLap, 10);
  }
});

test('prediction reconciles delayed, jittered, and lost packets through throttle, shifts, and braking', () => {
  const host = running(), client = running(2, 2), prediction = createLocalPrediction(client);
  const buffer = createSnapshotBuffer(client, { prediction });
  buffer.push(snapshotRace(host, 1, 1), 0);
  let sequence = 1, peakCorrection = 0;
  let nextInput = 50, nextState = 50, inputPackets = 0, statePackets = 0;
  const incomingInputs = [], incomingStates = [], inputs = new Map();
  for (let tick = 1; tick <= 360; tick++) {
    const now = tick * 1000 / 90;
    const input = sanitizeInput({ throttle: tick < 180 ? 1 : 0, brake: tick >= 180 ? 1 : 0,
      manual: true, gearShift: tick >= 70 ? 1 : 0, shiftSequence: tick >= 70 ? 1 : 0 });
    prediction.advance(now, input);
    // About 100 ms of latency per direction, varying delivery order, and loss.
    if (now + 1e-9 >= nextInput) {
      nextInput += 50;
      if (++inputPackets % 7 !== 0) incomingInputs.push({ due: tick + 8 + tick % 3, input,
        commands: prediction.commands.map((command) => structuredClone(command)) });
    }
    for (let index = incomingInputs.length - 1; index >= 0; index--) if (incomingInputs[index].due <= tick) {
      const message = incomingInputs.splice(index, 1)[0]; receiveDrivingInput(host, inputs, 2, message.input, now, message.commands);
    }
    advanceMultiplayerRace(host, STEP, inputs, now);
    if (now + 1e-9 >= nextState) {
      nextState += 50;
      if (++statePackets % 9 !== 0) incomingStates.push({ due: tick + 8 + tick % 5,
        state: decodeRacePacket(encodeSnapshot(snapshotRace(host, 1, ++sequence))) });
    }
    for (let index = incomingStates.length - 1; index >= 0; index--) if (incomingStates[index].due <= tick) buffer.push(incomingStates.splice(index, 1)[0].state, now);
    buffer.render(now); peakCorrection = Math.max(peakCorrection, prediction.stats.correction);
    assert.ok(Number.isFinite(client.player.x) && prediction.stats.pendingInputs <= 120);
  }
  assert.ok(peakCorrection < 1, 'ordinary latency/loss does not cause large reconciliation jumps');
  assert.ok(Math.hypot(client.player.x - host.cars[1].x, client.player.z - host.cars[1].z) < 0.05);
  assert.equal(client.player.power.gear, 2); assert.equal(host.cars[1].power.gear, 2);
  assert.equal(client.player.lap, host.cars[1].lap);
});
