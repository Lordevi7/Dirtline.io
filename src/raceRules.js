import { maximumVehicleSpeed } from './multiplayer-build.js';
import { startingGridSlot } from './track.js';
export const RACE_LAPS = 3;
export const DNF_DURATION = 20000;
export const RESPAWN_PENALTY = 1500;
export const CHECKPOINT_COUNT = 32;
export function createRaceReferee(track, players, { now = () => Date.now(), onLap = () => {}, onFinish = () => {}, onFlag = () => {} } = {}) {
  const racers = new Map(); let startTimestamp = Infinity, deadline = 0;
  for (const player of players) {
    const grid = startingGridSlot(player.slot), point = track.sample(grid.progress, grid.lane);
    racers.set(player.slot, { slot: player.slot, name: player.name, lastS: point.s, next: 0, lap: 0, lapStart: 0, bestLap: null,
      started: false, invalid: false, lastAt: 0, position: [point.x, point.y, point.z], cleared: grid.progress,
      penaltyUntil: 0, flags: 0, sequence: -1, result: null, splits: [], maxSpeed: maximumVehicleSpeed(player.loadout) * 1.25 });
  }
  const gap = track.length / CHECKPOINT_COUNT;
  function respawn(slot, penalize = true) {
    const state = racers.get(slot); if (!state || state.result) return null;
    const point = track.sample(state.cleared - 2, 0);
    state.position = [point.x, point.y, point.z]; state.lastS = point.s; state.lastAt = now();
    if (penalize) state.penaltyUntil = now() + RESPAWN_PENALTY;
    return { slot, x: point.x, y: point.y, z: point.z, yaw: Math.atan2(-point.tx, -point.tz), s: point.s, until: state.penaltyUntil };
  }
  function flag(state, reason) {
    state.invalid = true; state.flags++;
    const correction = respawn(state.slot); onFlag({ slot: state.slot, reason, correction }); return false;
  }
  function finish(state, status, at = now()) {
    if (state.result) return;
    const rank = status === 'finished' ? [...racers.values()].filter(r => r.result?.status === 'finished').length + 1 : null;
    state.result = { slot: state.slot, name: state.name, status, rank, time: status === 'finished' ? Math.max(0, at - startTimestamp) / 1000 : null,
      bestLapMs: state.bestLap === null ? null : Math.round(state.bestLap), verified: true, flags: state.flags };
    if (rank === 1) deadline = at + DNF_DURATION;
    onFinish(state.result);
  }
  function observe(slot, packet, sequence) {
    const s = racers.get(slot), at = now();
    if (!s || s.result || !packet || packet.length !== 13 || !packet.every(Number.isFinite) || sequence <= s.sequence) return false;
    s.sequence = sequence;
    if (at < startTimestamp || at < s.penaltyUntil) return false;
    const elapsed = s.lastAt ? Math.max(0.001, (at - s.lastAt) / 1000) : Math.max(0.001, (at - startTimestamp) / 1000);
    const dx = packet[0] - s.position[0], dy = packet[1] - s.position[1], dz = packet[2] - s.position[2];
    const maxSpeed = s.maxSpeed;
    const point = track.project(packet[0], packet[2], s.lastS);
    let distance = point.s - s.lastS;
    if (distance < -track.length / 2) distance += track.length;
    if (distance > track.length / 2) distance -= track.length;
    if (Math.hypot(packet[7], packet[8], packet[9]) > maxSpeed + 1 || Math.hypot(dx, dy, dz) > maxSpeed * elapsed + 6
      || Math.abs(distance) > maxSpeed * elapsed + 8) return flag(s, 'Speed or teleport limit exceeded. Lap invalidated.');
    s.position = [packet[0], packet[1], packet[2]]; s.lastAt = at;
    if (distance > 0 && Math.abs(point.lane) < 18 && Math.abs(packet[1] - point.y) < 8) {
      const gate = s.next * gap;
      const advance = (gate - s.lastS + track.length) % track.length;
      if (advance <= distance + 0.001) {
        const crossedAt = Math.max(startTimestamp, at - (distance - advance) / Math.max(1, distance) * Math.min(elapsed, 1) * 1000);
        if (s.next === 0) {
          if (s.started) {
            const split = crossedAt - s.lapStart;
            if (!s.invalid && split >= track.length / maxSpeed * 1000) {
              s.lap++; s.bestLap = Math.min(s.bestLap ?? Infinity, split);
              onLap({ slot, lap: s.lap, lapSplit: split / 1000, lastLapAt: (crossedAt - startTimestamp) / 1000, bestLap: s.bestLap / 1000 });
              if (s.lap === RACE_LAPS) finish(s, 'finished', crossedAt);
            }
          }
          s.started = true; s.invalid = false; s.lapStart = crossedAt; s.splits = [];
        } else if (!s.started) return flag(s, 'Checkpoint order rejected.');
        s.cleared = gate; s.splits.push(crossedAt - startTimestamp); s.next = (s.next + 1) % CHECKPOINT_COUNT;
      }
    }
    s.lastS = point.s; return true;
  }
  return {
    start(timestamp) { startTimestamp = timestamp; for (const s of racers.values()) { s.lastAt = timestamp; s.lapStart = timestamp; } },
    observe, respawn, disconnect(slot) { const s = racers.get(slot); if (s) finish(s, 'disconnected'); },
    tick() { if (deadline && now() >= deadline) for (const s of racers.values()) if (!s.result) finish(s, 'dnf'); },
    snapshot() { return { startTimestamp, deadline, racers: [...racers.values()].map(s => structuredClone(s)) }; },
    restore(value) {
      if (!value || !Array.isArray(value.racers) || value.racers.length > 8 || !Number.isFinite(value.startTimestamp)) return false;
      startTimestamp = value.startTimestamp; deadline = value.deadline;
      for (const state of value.racers) if (racers.has(state.slot)) racers.set(state.slot, structuredClone(state));
      return true;
    },
    get state() { return racers; }, get deadline() { return deadline; }, get complete() { return [...racers.values()].every(s => s.result); },
  };
}

export function wrongWaySeconds(car, track, delta, previous = 0) {
  const next = track.sample(car.point.s + 20, 0), dx = next.x - car.x, dz = next.z - car.z;
  return Math.hypot(car.vx, car.vz) > 2 && car.vx * dx + car.vz * dz < -1 ? previous + delta : 0;
}
