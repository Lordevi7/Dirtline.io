import assert from 'node:assert/strict';
import { test } from 'node:test';
import { configureRealtimeChannels, makeMultiplayer, makeRoomCode, normalizeRoomCode } from '../src/multiplayer.js';
import { multiplayerPeerOptions } from '../src/multiplayer-network.js';
import { COAST_INPUT, DEFAULT_MAP_INDICES, NETWORK_VERSION, NEUTRAL_INPUT, ROOM_PREFIX, ordinal, packInput, pickVotedMap, sanitizeInput, unpackInput } from '../src/multiplayer-rules.js';
import { decodeRacePacket, encodeInput, encodeSnapshot } from '../src/multiplayer-packets.js';
import { advanceMultiplayerRace, createSnapshotBuffer, makeMultiplayerRace, snapshotRace } from '../src/multiplayer-race.js';
import { createMultiplayerSession } from '../src/multiplayer-session.js';
import { angleDelta, heading } from '../src/math.js';
import { Circuit, COURSES, GRID_ROWS, GRID_LANE, startingGridSlot } from '../src/track.js';
import { STEP } from '../src/race.js';
import { fakePeerNetwork } from './helpers/fake-peers.js';
import { fakeRelayNetwork } from './helpers/fake-relays.js';

const tracks = COURSES.map((course) => new Circuit(course));
const roster = (count) => Array.from({ length: count }, (_, index) => ({ slot: index + 1, name: `Player ${index + 1}`, connected: true }));

test('host, client, retries, and room-code collisions all receive the configured relay', () => {
  const options = multiplayerPeerOptions({
    VITE_TURN_URLS: 'turn:relay.example.com:3478?transport=udp, turns:relay.example.com:443?transport=tcp',
    VITE_TURN_USERNAME: 'test-driver', VITE_TURN_CREDENTIAL: 'test-password',
  });
  assert.equal(options.secure, true);
  assert.deepEqual(options.config.iceServers.at(-1), {
    urls: ['turn:relay.example.com:3478?transport=udp', 'turns:relay.example.com:443?transport=tcp'],
    username: 'test-driver', credential: 'test-password',
  });
  const network = fakePeerNetwork();
  const peers = [];
  class Peer extends network.Peer {
    constructor(id, config) {
      // Reserve the first requested code to exercise the collision-retry path.
      if (!peers.length && id) new network.Peer(id);
      super(id, config); peers.push(this);
    }
  }
  const host = makeMultiplayer(Peer, {}, { peerOptions: options });
  const client = makeMultiplayer(Peer, {}, { peerOptions: options });
  host.openHost(); network.flush();
  assert.equal(peers.length, 2);
  client.join(host.roomCode); network.flush();
  assert.equal(client.slot, 2);
  client.leave(); network.flush();
  client.join(host.roomCode); network.flush();
  assert.equal(client.slot, 3);
  assert.equal(peers.length, 4);
  assert.ok(peers.every((peer) => peer.options === options));
  host.leave(); client.leave(); network.flush();
});

test('direct joins replace dead PeerJS defaults; incomplete relay settings fail clearly', () => {
  const network = fakePeerNetwork();
  const host = makeMultiplayer(network.Peer);
  const client = makeMultiplayer(network.Peer);
  host.openHost(); network.flush(); client.join(host.roomCode); network.flush();
  assert.equal(client.slot, 2);
  for (const peer of network.peers.values()) {
    assert.equal(peer.options.secure, true);
    assert.ok(peer.options.config.iceServers.length >= 2);
    assert.ok(peer.options.config.iceServers.every((server) => server.urls.startsWith('stun:')));
  }
  assert.throws(() => multiplayerPeerOptions({ VITE_TURN_URLS: 'turn:relay.example.com:3478' }), /relay.*configured/i);
  assert.throws(() => multiplayerPeerOptions({ VITE_TURN_URLS: 'https://relay.example.com', VITE_TURN_USERNAME: 'u', VITE_TURN_CREDENTIAL: 'p' }), /relay.*configured/i);
  host.leave(); client.leave(); network.flush();
});

test('codes are five unambiguous uppercase characters; compact inputs are bounded', () => {
  assert.equal(makeRoomCode(() => 0), 'AAAAA');
  for (let index = 0; index < 200; index++) assert.match(makeRoomCode(), /^[A-HJ-NP-Z2-9]{5}$/);
  assert.equal(normalizeRoomCode(' a-b2 c '), 'AB2C');
  const safe = sanitizeInput({ throttle: 5, reverse: -2, steer: 9, brake: 0.24, drift: false });
  assert.equal(safe.throttle, 1); assert.equal(safe.reverse, 0); assert.equal(safe.steer, 1); assert.equal(safe.brake, 0.24);
  assert.deepEqual(unpackInput(packInput(safe)), safe);
  assert.deepEqual(unpackInput(packInput({ throttle: 1, inactive: true })), COAST_INPUT);
  assert.deepEqual(unpackInput(packInput({ manual: true, gearShift: 90, shiftSequence: 42 })), sanitizeInput({ manual: true, gearShift: 1, shiftSequence: 42 }));
  assert.deepEqual(unpackInput(packInput({ manual: true, gearShift: -2, shiftSequence: -3 })), sanitizeInput({ manual: true, gearShift: -1 }));
  assert.equal(unpackInput([Infinity, 0, 0, 0, 0]), null);
  assert.equal(ordinal(2), '2nd'); assert.equal(ordinal(3), '3rd'); assert.equal(ordinal(10), '10th'); assert.equal(ordinal(11), '11th');
});

test('ten fixed seats; the eleventh gets an explicit rejection; clients only connect to the host', () => {
  const network = fakePeerNetwork(); let now = 0;
  const host = makeMultiplayer(network.Peer, {}, { now: () => now }); host.openHost(); network.flush();
  const clients = [], statuses = [];
  for (let index = 0; index < 10; index++) {
    const client = makeMultiplayer(network.Peer, { onStatus: (text) => statuses.push(text) }, { now: () => now });
    client.join(host.roomCode); network.flush(); clients.push(client);
  }
  assert.equal(host.activeSlots.length, 10);
  assert.deepEqual(host.roster.map((player) => player.name), roster(10).map((player) => player.name));
  assert.deepEqual(clients.slice(0, 9).map((client) => client.slot), [2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.ok(statuses.includes('Lobby is full (10/10)'));
  for (const peer of [...network.peers.values()].filter((peer) => !peer.id.startsWith(ROOM_PREFIX))) {
    assert.equal(peer.connections.length, 2);
    assert.ok(peer.connections.every((connection) => connection.peer === `${ROOM_PREFIX}${host.roomCode}`));
    assert.equal(peer.connections[0].reliable, true); assert.equal(peer.connections[1].reliable, false);
  }
  const departed = clients[4].slot;
  clients[4].leave(); network.flush();
  assert.equal(host.activeSlots.length, 9);
  const replacement = makeMultiplayer(network.Peer, {}, { now: () => now });
  replacement.join(host.roomCode); network.flush(); assert.equal(replacement.slot, departed);
  host.leave(); for (const client of clients) client.leave(); replacement.leave(); network.flush();
});

test('a valid room stays joinable while WebRTC takes longer than a heartbeat timeout', () => {
  const network = fakePeerNetwork({ deferConnections: true });
  let timestamp = 0;
  const clock = { now: () => timestamp };
  const host = makeMultiplayer(network.Peer, {}, clock);
  const client = makeMultiplayer(network.Peer, {}, clock);
  host.openHost(); network.flush();
  client.join(host.roomCode); network.flush();

  for (timestamp = 1000; timestamp <= 9000; timestamp += 1000) {
    host.tick(); client.tick(); network.flush();
  }
  network.openConnections('control'); network.flush();
  network.openConnections('realtime'); network.flush();
  assert.equal(client.slot, 2);
  assert.equal(host.roster.find(player => player.slot === 2)?.ready, true);
  host.leave(); client.leave(); network.flush();
});

test('a stalled join times out and the same client can retry the active room', () => {
  const network = fakePeerNetwork({ deferConnections: true });
  let timestamp = 0;
  const clock = { now: () => timestamp };
  const host = makeMultiplayer(network.Peer, {}, clock);
  const status = [];
  const client = makeMultiplayer(network.Peer, { onStatus: message => status.push(message) }, clock);
  host.openHost(); network.flush();
  client.join(host.roomCode); network.flush();
  timestamp = 120000;
  client.tick(); host.tick(); network.flush();
  assert.equal(client.role, null);
  assert.match(status.at(-1), /timed out|could not connect|couldn.t connect|could not reach|couldn.t reach/i);
  assert.doesNotMatch(status.at(-1), /invalid code|check the code|room not found/i);

  client.join(host.roomCode); network.flush();
  network.openConnections('control'); network.flush();
  network.openConnections('realtime'); network.flush();
  assert.equal(client.slot, 2);
  assert.deepEqual(host.activeSlots, [1, 2]);
  host.leave(); client.leave(); network.flush();
});

test('blocked WebRTC automatically joins through the relay without creating a duplicate seat', () => {
  const direct = fakePeerNetwork({ deferConnections: true });
  const relay = fakeRelayNetwork();
  let timestamp = 0;
  const options = { now: () => timestamp, relayFactory: relay.relayFactory };
  const messages = [];
  const host = makeMultiplayer(direct.Peer, { onControl: (message) => messages.push(message) }, options);
  const client = makeMultiplayer(direct.Peer, {}, options);
  host.openHost(); direct.flush(); relay.flush();
  client.join(host.roomCode); direct.flush();
  // A half-open direct pair must not claim a seat before fallback succeeds.
  direct.openConnections('control'); direct.flush();
  assert.equal(client.slot, 0); assert.deepEqual(host.activeSlots, [1]);
  timestamp = 3500; client.tick(); relay.flush(); direct.flush();
  assert.equal(client.slot, 2); assert.deepEqual(host.activeSlots, [1, 2]);
  assert.equal(relay.sessions.find((session) => !session.host).retained, 'relay:0');
  direct.openConnections('realtime'); direct.flush(); relay.flush();
  assert.deepEqual(host.activeSlots, [1, 2]);
  client.sendControl({ type: 'VOTE', course: 1 }); relay.flush();
  assert.equal(messages.at(-1).type, 'VOTE');
  client.leave(); relay.flush(); direct.flush();
  assert.deepEqual(host.activeSlots, [1]);
  assert.ok(relay.sessions.filter((session) => !session.host).every((session) => session.closed));
  host.leave(); relay.flush(); assert.ok(relay.sessions.every((session) => session.closed));
});

test('a direct connection winning the fallback race closes the unused relay attempt', () => {
  const direct = fakePeerNetwork({ deferConnections: true });
  const relay = fakeRelayNetwork();
  let timestamp = 0;
  const options = { now: () => timestamp, relayFactory: relay.relayFactory };
  const host = makeMultiplayer(direct.Peer, {}, options), client = makeMultiplayer(direct.Peer, {}, options);
  host.openHost(); direct.flush(); relay.flush(); client.join(host.roomCode); direct.flush();
  timestamp = 3500; client.tick();
  direct.openConnections(); direct.flush(); relay.flush();
  assert.equal(client.slot, 2); assert.deepEqual(host.activeSlots, [1, 2]);
  assert.ok(relay.sessions.find((session) => !session.host).closed);
  assert.equal(relay.sessions.find((session) => session.host).closed, false);
  client.leave(); host.leave(); direct.flush(); relay.flush();
});

test('track loading tolerates a blocked browser while racing keeps the four-second timeout', () => {
  const network = fakePeerNetwork();
  let timestamp = 0;
  const clock = { now: () => timestamp };
  const host = makeMultiplayer(network.Peer, {}, clock), client = makeMultiplayer(network.Peer, {}, clock);
  host.openHost(); network.flush(); client.join(host.roomCode); network.flush();
  host.setLoading(true); client.setLoading(true);
  timestamp = 7000; host.tick(); client.tick();
  assert.equal(client.slot, 2); assert.deepEqual(host.activeSlots, [1, 2]);
  network.flush(); host.setLoading(false); client.setLoading(false);
  timestamp += 3999; host.tick(); client.tick();
  assert.equal(client.slot, 2);
  timestamp += 1; host.tick(); client.tick(); network.flush();
  assert.equal(client.role, null); assert.deepEqual(host.activeSlots, [1]);
  host.leave(); network.flush();
});

test('PeerJS realtime data channels explicitly discard retransmissions', () => {
  class RTC { createDataChannel(label, options) { return { label, ...options }; } }
  configureRealtimeChannels(RTC); configureRealtimeChannels(RTC);
  const rtc = new RTC();
  assert.deepEqual(rtc.createDataChannel('driftline-realtime', { ordered: true }), { label: 'driftline-realtime', ordered: false, maxRetransmits: 0 });
  assert.deepEqual(rtc.createDataChannel('driftline-control', { ordered: true }), { label: 'driftline-control', ordered: true });
});

test('a departure does not renumber existing drivers or skip the next join-order number', () => {
  const network = fakePeerNetwork();
  const host = makeMultiplayer(network.Peer), first = makeMultiplayer(network.Peer), next = makeMultiplayer(network.Peer);
  host.openHost(); network.flush(); first.join(host.roomCode); network.flush(); assert.equal(first.slot, 2);
  first.leave(); network.flush(); next.join(host.roomCode); network.flush(); assert.equal(next.slot, 3);
  assert.equal(host.roster.find((player) => player.connected && player.slot !== 1).name, 'Player 3');
  host.leave(); next.leave(); network.flush();
});

test('votes choose the majority, randomize ties/no votes, and exclude Career maps and disconnected voters', () => {
  assert.equal(pickVotedMap({ 1: 2, 2: 2, 3: 4 }, [1, 2, 3]), 2);
  assert.equal(pickVotedMap({ 1: 2, 2: 4, 3: 4 }, [1, 2], () => 0), 2);
  assert.equal(pickVotedMap({ 1: 2, 2: 4 }, [1, 2], () => 0.999), 4);
  assert.equal(pickVotedMap({}, [1, 2], () => 0.999), 6);
  assert.ok(DEFAULT_MAP_INDICES.every((index) => index < 7));
  assert.equal(pickVotedMap({ 1: 11 }, [1], () => 0), 0);
});

test('all ten cars share the exact Stage 5 V preset and match the white grid on every default map', () => {
  for (const track of tracks.slice(0, 7)) {
    const race = makeMultiplayerRace(track, roster(10), 2);
    assert.equal(race.laps, 4); assert.equal(race.player.driver.slot, 2);
    for (const car of race.cars) {
      const slot = car.driver.slot, box = startingGridSlot(slot), point = track.sample(box.progress, box.lane);
      assert.equal(car.tune, race.cars[0].tune); assert.equal(car.tune.powertrain.id, 'v');
      assert.equal(box.progress, GRID_ROWS[Math.floor((slot - 1) / 2)]);
      assert.equal(box.lane, slot % 2 ? -GRID_LANE : GRID_LANE);
      assert.ok(Math.hypot(car.x - point.x, car.z - point.z) < 1e-8);
      assert.ok(Math.abs(angleDelta(car.yaw, heading(point.tx, point.tz))) < 1e-8);
    }
  }
});

test('host fixed steps continue after one finisher and inactive/stale inputs coast smoothly', () => {
  const race = makeMultiplayerRace(tracks[0], roster(2)); race.countdown = 0;
  const car = race.cars[1]; const point = tracks[0].sample(3, 2.95);
  Object.assign(car, { x: point.x, z: point.z, point, yaw: heading(point.tx, point.tz), vx: point.tx * 20, vz: point.tz * 20, speed: 20 });
  const initial = car.progress;
  race.player.finished = true; race.player.finishTime = 5; race.player.finishRank = 1;
  advanceMultiplayerRace(race, 0.1, new Map(), 1000);
  assert.ok(car.progress > initial); assert.ok(car.speed > 0 && car.speed < 20);
  assert.equal(race.player.finishTime, 5);
  const slower = car.speed;
  for (let index = 0; index < 80; index++) advanceMultiplayerRace(race, 0.1, new Map([[2, { at: 0, input: { throttle: 1 } }]]), 1000 + index * 100);
  assert.ok(car.speed < slower * 0.1);
});

test('client snapshots interpolate across angle wrap; reliable finishes survive delayed packets', () => {
  const host = makeMultiplayerRace(tracks[0], roster(2)), client = makeMultiplayerRace(tracks[0], roster(2), 2);
  host.simTime = 1; host.cars[0].yaw = Math.PI - 0.1; host.cars[0].x = 10;
  const a = snapshotRace(host, 1, 1);
  host.simTime = 1.1; host.cars[0].yaw = -Math.PI + 0.1; host.cars[0].x = 20;
  const b = snapshotRace(host, 1, 2);
  const buffer = createSnapshotBuffer(client, { delay: 0.08 }); assert.equal(buffer.push(a, 1000), true); assert.equal(buffer.push(b, 1100), true);
  buffer.render(1130);
  assert.ok(Math.abs(client.cars[0].x - 15) < 0.001);
  assert.ok(Math.abs(Math.abs(client.cars[0].yaw) - Math.PI) < 0.001);
  buffer.terminal({ slot: 1, status: 'finished', rank: 1, time: 123.456789 });
  host.simTime = 1.2; assert.equal(buffer.push(snapshotRace(host, 1, 3), 1200), true); buffer.render(1200);
  assert.equal(client.cars[0].finished, true); assert.equal(client.cars[0].finishTime, 123.456789);
  assert.equal(buffer.push(a, 1300), false);
});

test('jittered snapshots never rewind the car toward its chase camera', () => {
  const host = makeMultiplayerRace(tracks[0], roster(2)), client = makeMultiplayerRace(tracks[0], roster(2), 2);
  const buffer = createSnapshotBuffer(client);
  const receive = (sequence, time, at) => {
    host.simTime = time; host.cars[0].x = time * 20;
    assert.ok(buffer.push(snapshotRace(host, 1, sequence), at));
  };
  receive(1, 1, 1000); receive(2, 1.04, 1010);
  let previous = -Infinity;
  for (let at = 1010; at <= 1440; at += 10) {
    if (at === 1180) receive(3, 1.08, at);
    if (at === 1200) receive(4, 1.12, at);
    if (at === 1320) receive(5, 1.16, at);
    buffer.render(at);
    const current = client.cars[0].x;
    assert.ok(current >= previous - 1e-8, `playback moved backwards at ${at}`);
    previous = current;
  }
});

test('numbered multiplayer shifts apply once and transmission HUD state comes from the host', () => {
  const race = makeMultiplayerRace(tracks[0], roster(2)); race.countdown = 0;
  const car = race.cars[1];
  const inputs = new Map([[2, { at: 0, input: sanitizeInput({ manual: true, gearShift: 1, shiftSequence: 1, clutch: true }) }]]);
  advanceMultiplayerRace(race, .4, inputs, 100);
  assert.equal(car.power.manual, true); assert.equal(car.power.gear, 2);
  inputs.get(2).at = 400;
  advanceMultiplayerRace(race, .4, inputs, 400);
  assert.equal(car.power.gear, 2, 'repeated packets cannot apply a second upshift');
  inputs.get(2).input = sanitizeInput({ manual: true, gearShift: -1, shiftSequence: 2, clutch: true });
  advanceMultiplayerRace(race, STEP, inputs, 400);
  assert.equal(car.power.gear, 1);
  const client = makeMultiplayerRace(tracks[0], roster(2), 2), buffer = createSnapshotBuffer(client);
  assert.ok(buffer.push(snapshotRace(race, 1, 1), 400)); buffer.render(400);
  assert.equal(client.player.power.manual, true); assert.equal(client.player.power.gear, 1);
  assert.equal(client.player.power.coupling, 0);
  advanceMultiplayerRace(race, .1, new Map(), 1000);
  assert.equal(car.power.manual, true, 'coasting on stale input keeps the selected transmission mode');
});

function sessionGame(count = 2) {
  const network = fakePeerNetwork(); let timestamp = 0;
  const banners = [], installs = [], sessions = [];
  const controls = Array.from({ length: count }, () => ({ ...NEUTRAL_INPUT }));
  const hooks = (index) => ({ tracks, readInput: () => ({ ...controls[index] }), onBanner: (text) => banners.push([index, text]), onInstallRace: () => installs.push(index) });
  const options = { now: () => timestamp, random: () => 0, online: () => true };
  const host = createMultiplayerSession(network.Peer, hooks(0), options); sessions.push(host); host.host(); network.flush();
  for (let index = 1; index < count; index++) {
    const client = createMultiplayerSession(network.Peer, hooks(index), options); sessions.push(client);
    client.join(host.room.roomCode); network.flush();
  }
  function advance(ms) {
    const until = timestamp + ms;
    while (timestamp < until) { const dt = Math.min(20, until - timestamp); timestamp += dt; for (const session of sessions) session.tick(dt / 1000, timestamp); network.flush(); }
  }
  function start() { host.beginVoting(); network.flush(); advance(10000); }
  return { network, host, sessions, controls, advance, start, banners, installs, get now() { return timestamp; } };
}

test('a connected friend can choose manual, shift both ways, and return to automatic independently', () => {
  const game = sessionGame(), [host, client] = game.sessions;
  game.start(); game.controls[1].manual = true; game.advance(500);
  assert.equal(host.race.cars[1].power.manual, true, 'manual can be selected during the countdown');
  assert.equal(host.race.player.power.manual, false);
  game.advance(3000);
  Object.assign(game.controls[1], { gearShift: 1, shiftSequence: 1 }); game.advance(800);
  assert.equal(host.race.cars[1].power.gear, 2);
  client.render(game.now); assert.equal(client.race.player.power.gear, 2); assert.equal(client.race.player.power.manual, true);
  Object.assign(game.controls[1], { gearShift: -1, shiftSequence: 2 }); game.advance(400);
  assert.equal(host.race.cars[1].power.gear, 1);
  game.controls[1].manual = false; game.advance(200); client.render(game.now);
  assert.equal(host.race.cars[1].power.manual, false); assert.equal(client.race.player.power.manual, false);
  for (const session of game.sessions) session.leave(); game.network.flush();
});

test('session holds all ten seconds, everyone votes, client race clocks stay authoritative, and readiness precedes green', () => {
  const game = sessionGame(3); const [host, a, b] = game.sessions;
  host.beginVoting(); game.network.flush(); a.vote(3); b.vote(3); host.vote(1); game.network.flush();
  game.advance(9980); assert.equal(host.phase, 'voting'); assert.equal(host.race, null);
  game.advance(20); assert.equal(host.phase, 'racing'); assert.equal(host.race.track, tracks[3]);
  assert.equal(a.race.track, tracks[3]); assert.deepEqual(game.installs.sort(), [0, 1, 2]);
  game.advance(4100); assert.ok(host.race.time > 1); assert.equal(a.race.time, 0, 'client state only advances when rendering host snapshots');
  a.render(game.now); assert.ok(a.race.time > 1); assert.ok(Math.abs(a.race.time - host.race.time) < 0.1);
  for (const session of game.sessions) session.leave(); game.network.flush();
});

test('background ticks target 20 Hz without catch-up packet bursts after a stall', () => {
  const game = sessionGame(); game.start();
  const peer = [...game.network.peers.values()].find((candidate) => candidate.id.startsWith(ROOM_PREFIX));
  const realtime = peer.connections.find((connection) => connection.metadata.channel === 'realtime');
  const initial = realtime.sent.length;
  game.advance(1000);
  assert.equal(realtime.sent.length - initial, 20);
  const beforeStall = realtime.sent.length;
  game.host.tick(1.5, game.now + 1500);
  assert.equal(realtime.sent.length - beforeStall, 1, 'missed sends never burst');
  assert.ok(game.host.race.performance.steps <= 12);
  for (const session of game.sessions) session.leave(); game.network.flush();
});

test('a congested realtime peer drops old snapshots without delaying other drivers', () => {
  const network = fakePeerNetwork(), received = [[], []], controls = [];
  const host = makeMultiplayer(network.Peer); host.openHost(); network.flush();
  const clients = received.map((_, index) => {
    const client = makeMultiplayer(network.Peer, {
      onSnapshot: (snapshot) => received[index].push(snapshot.sequence),
      onControl: (message) => controls.push([index, message.type]),
    });
    client.join(host.roomCode); network.flush(); return client;
  });
  const peer = [...network.peers.values()].find((candidate) => candidate.id.startsWith(ROOM_PREFIX));
  const realtime = peer.connections.filter((connection) => connection.metadata.channel === 'realtime');
  const race = makeMultiplayerRace(tracks[0], roster(3));
  const bytes = encodeSnapshot(snapshotRace(race, 1, 1)).byteLength;
  realtime[0].dataChannel = { bufferedAmount: bytes + 1 };
  host.sendState(snapshotRace(race, 1, 1)); network.flush();
  assert.deepEqual(received, [[], [1]]); assert.equal(host.traffic.droppedRealtime, 1);
  assert.equal(host.traffic.sentBytes, bytes);
  host.sendControl({ type: 'LAP', round: 1 }); network.flush();
  assert.deepEqual(controls, [[0, 'LAP'], [1, 'LAP']], 'controls bypass movement congestion');
  realtime[0].dataChannel.bufferedAmount = bytes;
  host.sendState(snapshotRace(race, 1, 2)); network.flush();
  assert.deepEqual(received, [[2], [1, 2]], 'exactly two packets including the new send are allowed');
  realtime[0].dataChannel.bufferedAmount = bytes * 2;
  host.sendState(snapshotRace(race, 1, 3)); network.flush();
  realtime[0].dataChannel.bufferedAmount = 0;
  host.sendState(snapshotRace(race, 1, 4)); network.flush();
  assert.deepEqual(received, [[2, 4], [1, 2, 3, 4]], 'draining resumes with fresh state, without retrying drops');
  for (const client of clients) client.leave(); host.leave(); network.flush();
});

test('input sends use the same two-packet budget and recover without retransmitting old inputs', () => {
  const network = fakePeerNetwork(), received = [];
  const host = makeMultiplayer(network.Peer, { onInput: (slot, input) => received.push(input.throttle) });
  const client = makeMultiplayer(network.Peer);
  host.openHost(); network.flush(); client.join(host.roomCode); network.flush();
  const peer = [...network.peers.values()].find((candidate) => !candidate.id.startsWith(ROOM_PREFIX));
  const realtime = peer.connections.find((connection) => connection.metadata.channel === 'realtime');
  const bytes = encodeInput(1, 1, {}).byteLength;
  realtime.dataChannel = { bufferedAmount: bytes + 1 };
  client.sendInputs({ throttle: 1 }, 1); network.flush();
  assert.deepEqual(received, []); assert.equal(client.traffic.droppedRealtime, 1);
  realtime.dataChannel.bufferedAmount = bytes;
  client.sendInputs({ throttle: 0 }, 1); network.flush();
  assert.deepEqual(received, [0]);
  assert.equal(decodeRacePacket(realtime.sent.at(-1)).sequence, 2);
  client.leave(); host.leave(); network.flush();
});

test('irregular ticks preserve 20 Hz network deadlines independently of rendering', () => {
  const game = sessionGame(); game.start();
  const peers = [...game.network.peers.values()];
  const channels = peers.map((peer) => peer.connections.find((connection) => connection.metadata.channel === 'realtime'));
  const initial = channels.map((channel) => channel.sent.length);
  const intervals = [13, 27, 19, 31, 10];
  for (let elapsed = 0, index = 0; elapsed < 1000; index++) {
    const dt = Math.min(intervals[index % intervals.length], 1000 - elapsed); elapsed += dt;
    for (const session of game.sessions) session.tick(dt / 1000, game.now + elapsed);
    game.network.flush();
  }
  for (const [index, channel] of channels.entries()) assert.equal(channel.sent.length - initial[index], 20);
  for (const session of game.sessions) session.leave(); game.network.flush();
});

test('older protocol channels cannot claim a seat in a new room', () => {
  const network = fakePeerNetwork();
  const host = makeMultiplayer(network.Peer); host.openHost(); network.flush();
  const old = new network.Peer(); network.flush();
  for (const channel of ['control', 'realtime']) old.connect(`${ROOM_PREFIX}${host.roomCode}`, {
    metadata: { channel, version: NETWORK_VERSION - 1 }, reliable: channel === 'control',
  });
  network.flush();
  assert.deepEqual(host.activeSlots, [1]);
  assert.ok(old.connections.every((connection) => !connection.open));
  assert.ok(ROOM_PREFIX.includes(`v${NETWORK_VERSION}-`));
  old.destroy(); host.leave(); network.flush();
});

test('heartbeat timeout despawns/eliminates a dropped racer while a 3-player race continues', () => {
  const game = sessionGame(3); game.start(); game.advance(3500);
  const clientId = [...game.network.peers.keys()].find((id) => id.startsWith('friend-'));
  game.network.blocked.add(clientId); game.advance(4020);
  assert.equal(game.host.race.cars[1].disconnected, true); assert.equal(game.host.race.cars[1].finished, true);
  assert.equal(game.host.phase, 'racing'); assert.ok(game.host.race.time > 4);
  assert.ok(game.banners.some(([index, text]) => index === 2 && text.includes('Player 2 lost connection')));
  assert.equal(game.sessions[1].phase, 'lost');
  for (const session of game.sessions) session.leave(); game.network.flush();
});

test('1v1 disconnect awards immediate win; redo resets the round with the same code', () => {
  const game = sessionGame(); game.start(); game.advance(3400);
  const code = game.host.room.roomCode, round = game.host.round;
  game.sessions[1].offline(); game.network.flush();
  assert.equal(game.host.phase, 'ended'); assert.equal(game.host.race.player.finishRank, 1);
  assert.equal(game.host.race.results.find((item) => item.slot === 2).status, 'disconnected');
  assert.equal(game.sessions[1].phase, 'lost');
  game.host.redo(); game.network.flush(); assert.equal(game.host.phase, 'voting');
  game.advance(10000); assert.equal(game.host.round, round + 1); assert.equal(game.host.room.roomCode, code);
  assert.equal(game.host.race.player.finished, false); assert.equal(game.host.race.time, 0);
  game.host.leave(); game.network.flush();
});

test('host loss in 1v1 awards the connected friend a win; own internet loss shows removal', () => {
  const game = sessionGame(); game.start(); game.advance(3400);
  game.host.offline(); game.network.flush();
  assert.equal(game.host.phase, 'lost'); assert.equal(game.sessions[1].phase, 'ended');
  assert.equal(game.sessions[1].race.player.finishRank, 1); assert.equal(game.sessions[1].roomGone, true);
  for (const session of game.sessions) session.leave(); game.network.flush();
});

test('a one-way broken client is removed rather than mistaking its elimination for a host forfeit', () => {
  const game = sessionGame(); game.start(); game.advance(3400);
  const clientId = [...game.network.peers.keys()].find((id) => id.startsWith('friend-'));
  game.network.blockedOutbound.add(clientId); game.advance(4020);
  assert.equal(game.host.phase, 'ended'); assert.equal(game.host.race.player.finishRank, 1);
  assert.equal(game.sessions[1].phase, 'lost');
  assert.equal(game.host.race.results.find((result) => result.slot === 2).status, 'disconnected');
  for (const session of game.sessions) session.leave(); game.network.flush();
});

test('reliable LAP events survive movement loss, reject old rounds and reset on rematch', () => {
  const game = sessionGame(), [host, client] = game.sessions;
  game.start(); game.advance(4200);
  const peer = [...game.network.peers.values()].find((candidate) => candidate.id.startsWith(ROOM_PREFIX));
  const realtime = peer.connections.find((connection) => connection.metadata.channel === 'realtime');
  const control = peer.connections.find((connection) => connection.metadata.channel === 'control');
  realtime.dataChannel = { bufferedAmount: 10000 };
  function cross(car, lap) {
    const track = host.race.track, point = track.sample(track.length - 0.08, car.driver.slot === 1 ? -GRID_LANE : GRID_LANE);
    Object.assign(car, { point, x: point.x, z: point.z, yaw: heading(point.tx, point.tz), vx: point.tx * 18, vz: point.tz * 18,
      speed: 18, progress: track.length * lap - 0.08, furthest: track.length * lap - 0.08, lap: lap - 1, started: true });
    game.advance(20);
  }
  for (const slot of [1, 2]) {
    cross(host.race.cars[slot - 1], 1);
    const car = client.race.cars[slot - 1], expected = host.race.cars[slot - 1];
    assert.equal(car.lap, 1); assert.equal(car.lastLapAt, expected.lastLapAt);
    assert.equal(car.lapSplit, expected.lapSplit); assert.equal(car.bestLap, expected.bestLap);
    client.render(game.now);
    assert.equal(car.lap, 1, 'buffered pre-crossing snapshots cannot undo a reliable lap');
  }
  const events = control.sent.filter((message) => message.type === 'LAP');
  assert.equal(events.length, 2);
  host.room.sendControl({ ...events[0], lastLapAt: 999 });
  host.room.sendControl({ ...events[0], lap: 2, round: host.round - 1 }); game.network.flush();
  assert.equal(client.race.cars[0].lastLapAt, events[0].lastLapAt);
  assert.equal(client.race.cars[0].lap, 1);
  cross(host.race.cars[0], 4); cross(host.race.cars[1], 4);
  assert.equal(client.phase, 'ended');
  for (const car of client.race.cars) assert.equal(car.lap, 4);
  const types = control.sent.filter((message) => ['LAP', 'FINISH', 'END'].includes(message.type)).map((message) => message.type);
  assert.deepEqual(types.slice(-5), ['LAP', 'FINISH', 'LAP', 'FINISH', 'END']);
  client.redo(); game.network.flush(); game.advance(10000);
  assert.equal(client.phase, 'racing'); assert.equal(client.race.player.lap, 0);
  host.room.sendControl(events[0]); game.network.flush(); client.render(game.now);
  assert.equal(client.race.cars[0].lap, 0, 'prior-round reliable events cannot modify the rematch');
  for (const session of game.sessions) session.leave(); game.network.flush();
});

test('fourth lap crossing gives precise time, immediately despawns, then remaining drivers finish and rematch', () => {
  const game = sessionGame(); game.start(); game.advance(4200);
  function cross(car) {
    const track = game.host.race.track, point = track.sample(track.length - 0.08, car.driver.slot === 1 ? -GRID_LANE : GRID_LANE);
    Object.assign(car, { point, x: point.x, z: point.z, yaw: heading(point.tx, point.tz), vx: point.tx * 18, vz: point.tz * 18,
      speed: 18, progress: track.length * 4 - 0.08, furthest: track.length * 4 - 0.08, lap: 3, started: true });
    game.advance(20);
  }
  cross(game.host.race.player);
  assert.equal(game.host.race.player.finished, true); assert.equal(game.host.phase, 'racing');
  const finish = game.host.race.player.finishTime; assert.ok(finish > 1 && finish < game.host.race.time);
  assert.equal(game.sessions[1].race.cars[0].finishTime, finish);
  game.advance(120); cross(game.host.race.cars[1]);
  assert.equal(game.host.phase, 'ended'); assert.equal(game.sessions[1].phase, 'ended');
  assert.deepEqual(game.host.race.results.map((result) => result.rank), [1, 2]);
  const code = game.host.room.roomCode;
  game.sessions[1].redo(); game.network.flush(); game.advance(10000);
  assert.equal(game.host.room.roomCode, code); assert.equal(game.host.phase, 'racing');
  assert.ok(game.host.race.cars.every((car) => !car.finished && car.finishTime === null && car.progress < 0));
  game.host.race.countdown = 0;
  game.sessions[1].room.sendInputs({ throttle: 1, nitro: true }, game.host.round - 1); game.network.flush();
  game.advance(20);
  assert.equal(game.host.race.cars[1].power.throttle, 0, 'old race input cannot accelerate a rematch car');
  for (const session of game.sessions) session.leave(); game.network.flush();
});
