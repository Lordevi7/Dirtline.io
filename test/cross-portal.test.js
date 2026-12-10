import test from 'node:test';
import assert from 'node:assert/strict';
import { createNetwork, encodeCarPacket, decodeCarPacket, TRYSTERO_APP_ID } from '../src/network.js';
import { createNetRoom } from '../src/netRoom.js';
import { createRaceReferee, wrongWaySeconds } from '../src/raceRules.js';
import { normalizeProfile, setEngine, setPart } from '../src/profile.js';
import { awardMultiplayer, compatibleBuild, loadoutTune } from '../src/multiplayer-build.js';
import { cleanDisplayName } from '../src/player-identity.js';
import { createMatchmaking } from '../src/matchmaking.js';
import { fakeTrystero, until } from './helpers/fake-trystero.js';
const build = stage => ({ body: 'stock', engineType: 'inline', tyre: 'medium', equipped: Object.fromEntries(['engine', 'aero', 'handling', 'acceleration', 'turbo', 'supercharger', 'nitro'].map(k => [k, stage])) });
const state = x => new Float32Array([x, 0, 0, 0, 0, 0, 1, 10, 0, 0, 0, 0, 0]);
test('cross-portal friend rooms share app ID, preserve names/builds, toggle ready, and migrate host', async () => {
  const fake = fakeTrystero(), messages = [], migrations = [];
  const host = createNetwork({}, { join: fake.join, identity: () => ({ name: 'Host123', portal: 'crazygames', loadout: build(3) }) });
  host.openHost(); await until(() => host.slot === 1);
  const guest = createNetwork({ onCarState: (slot, packet) => messages.push([slot, packet[0]]), onMigration: role => migrations.push(role) },
    { join: fake.join, identity: () => ({ name: 'Guest123', portal: 'poki', loadout: build(1) }) });
  guest.join(host.roomCode); await until(() => guest.slot === 2);
  assert.equal(host.roster.length, 2); assert.equal(guest.roster[0].portal, 'crazygames'); assert.equal(guest.roster[1].name, 'Guest123');
  host.setPlayerReady(2, true); await until(() => guest.roster[1].ready);
  host.sendCarState(state(12), 1, 1); await until(() => messages.length === 1); assert.deepEqual(messages[0], [1, 12]);
  host.sendCarState(state(1), 1, 0); await new Promise(r => setTimeout(r, 20)); assert.equal(messages.length, 1);
  host.leave(); await until(() => guest.role === 'host'); assert.ok(migrations.includes('host')); assert.equal(guest.slot, 2);
  assert.ok([...fake.rooms.keys()].every(key => key.startsWith(TRYSTERO_APP_ID)));
  guest.leave();
});
test('room admission rejects excessive upgrades and eight is the maximum human/bot grid', async () => {
  const fake = fakeTrystero(), status = [];
  const host = createNetwork({}, { join: fake.join, identity: () => ({ name: 'Host123', loadout: build(0) }) }); host.openHost(); await until(() => host.slot);
  const guest = createNetwork({ onStatus: s => status.push(s) }, { join: fake.join, identity: () => ({ name: 'Guest123', loadout: build(3) }) });
  guest.join(host.roomCode); await until(() => status.length); assert.match(status[0], /two stages/); assert.equal(host.roster.length, 1);
  host.fillBots(); assert.equal(host.activeSlots.length, 8); host.fillBots(); assert.equal(host.activeSlots.length, 8); host.leave(); guest.leave();
});
test('placement payouts are exact, persistent, and awarded only once for verified finishes', () => {
  for (let rank = 1; rank <= 8; rank++) {
    const p = normalizeProfile(null), result = { verified: true, status: 'finished', rank, bestLapMs: 42000 };
    assert.equal(awardMultiplayer(p, result, 'one', 0).coins, [400, 350, 300][rank - 1] ?? 100);
    const restored = normalizeProfile(JSON.parse(JSON.stringify(p)));
    assert.equal(awardMultiplayer(restored, result, 'one', 0), null); assert.equal(restored.bestLapTimesByMap[0], 42000);
    assert.equal(awardMultiplayer(restored, { ...result, verified: false }, 'two', 0), null);
    assert.equal(awardMultiplayer(restored, { ...result, status: 'dnf' }, 'two', 0), null);
  }
  assert.ok(compatibleBuild(build(2), build(4))); assert.ok(!compatibleBuild(build(2), build(5)));
  assert.ok(loadoutTune(build(4)).torqueNm > loadoutTune(build(0)).torqueNm);
});
const length = 640, radius = length / (2 * Math.PI);
const track = { length,
  sample(s) { s = (s % length + length) % length; const a = s / radius; return { s, x: radius * Math.sin(a), y: 0, z: radius * Math.cos(a), lane: 0, tx: Math.cos(a), tz: -Math.sin(a) }; },
  project(x, z) { return this.sample(Math.atan2(x, z) * radius); },
};
function pose(s, speed = 20) { const p = track.sample(s); return [p.x, 0, p.z, 0, 0, 0, 1, p.tx * speed, 0, p.tz * speed, 0, 0, 0]; }
test('host verifies three ordered laps, rejects false start/teleports, respawns with penalty, and expires DNF', () => {
  let at = 10000, sequence = 0; const laps = [], results = [], flags = [];
  const ref = createRaceReferee(track, [{ slot: 1, name: 'One' }, { slot: 2, name: 'Two' }], { now: () => at, onLap: l => laps.push(l), onFinish: r => results.push(r), onFlag: f => flags.push(f) });
  ref.start(at + 3000); assert.equal(ref.observe(1, pose(0), ++sequence), false);
  at += 3000;
  for (let s = -6; s <= length * 3 + 4; s += 4) { at += 200; ref.observe(1, pose(s), ++sequence); }
  assert.equal(laps.length, 3); assert.equal(results[0].rank, 1); assert.equal(results[0].verified, true); assert.equal(ref.complete, false);
  const snap = ref.snapshot(), migrated = createRaceReferee(track, [{ slot: 1 }, { slot: 2 }], { now: () => at }); assert.ok(migrated.restore(snap));
  at += 20001; ref.tick(); assert.equal(results[1].status, 'dnf'); assert.ok(ref.complete);
  const bad = createRaceReferee(track, [{ slot: 1 }], { now: () => at, onFlag: f => flags.push(f) }); bad.start(at);
  at += 40; bad.observe(1, pose(250), 1); assert.ok(flags.length); assert.ok(bad.state.get(1).invalid);
  const reset = bad.respawn(1); assert.equal(reset.until, at + 1500); assert.equal(bad.observe(1, pose(0), 2), false);
  assert.ok(wrongWaySeconds({ point: { s: 0 }, x: 0, z: radius, vx: -10, vz: 0 }, track, 2.1) > 2);
});
test('datagrams reject malformed state; names reject blanks/profanity/punctuation', () => {
  assert.equal(decodeCarPacket(encodeCarPacket(state(2), 1, 1, 9)).state[0], 2);
  const invalid = state(1); invalid[0] = NaN; assert.equal(encodeCarPacket(invalid, 1, 1, 1), null);
  assert.equal(decodeCarPacket(new Uint8Array(4)), null);
  for (const name of ['', 'a', 'fuck123', 'sh1t123', 'Hi<bad>']) assert.equal(cleanDisplayName(name), '');
  assert.equal(cleanDisplayName('Drifter42'), 'Drifter42');
});
test('Quick Play discovers compatible cross-portal rooms and cancels searches without leftover rooms', async () => {
  const fake = fakeTrystero(); let fire; const intervals = new Map(); let id = 0;
  const options = { join: fake.join, schedule: fn => { const key = ++id; intervals.set(key, fn); return key; }, cancel: key => intervals.delete(key),
    delay: fn => { fire = fn; return 1; }, cancelDelay() {} };
  const host = createMatchmaking(options), search = createMatchmaking(options);
  host.advertise(() => ({ roomCode: 'K7P2X', hostName: 'Host123', portal: 'poki', mapId: 0, playerCount: 2, maxPlayers: 8, state: 'lobby', build: build(3) }));
  const promise = search.find(build(1)); await new Promise(resolve => setTimeout(resolve, 10)); fire();
  assert.equal((await promise).roomCode, 'K7P2X');
  const blocked = search.find(build(0)); await new Promise(resolve => setTimeout(resolve, 10)); fire(); assert.equal(await blocked, null);
  const cancelled = search.find(build(1)); search.stop(); assert.deepEqual(await cancelled, { cancelled: true });
  host.stop(); assert.equal(intervals.size, 0);
});
