// Read-only reproductions of multiplayer findings. No game behavior is patched.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { makeMultiplayer } from '../src/multiplayer.js';
import { createMultiplayerSession } from '../src/multiplayer-session.js';
import { NEUTRAL_INPUT } from '../src/multiplayer-rules.js';
import { Circuit, COURSES } from '../src/track.js';
import { fakePeerNetwork } from '../test/helpers/fake-peers.js';
import { fakeRelayNetwork } from '../test/helpers/fake-relays.js';

const findings = [];

// A signalling error for an otherwise active room should leave time for relay fallback.
{
  const network = fakePeerNetwork(), events = [], relays = [];
  const hostNetwork = fakePeerNetwork(), relayNetwork = fakeRelayNetwork();
  const host = makeMultiplayer(hostNetwork.Peer, {}, { relayFactory: relayNetwork.relayFactory });
  host.openHost(); hostNetwork.flush(); relayNetwork.flush();
  assert.ok(relayNetwork.sessions.some((session) => session.host && !session.closed));
  const client = makeMultiplayer(network.Peer, { onStatus: (message) => events.push(message) }, {
    relayFactory: (...args) => { relays.push(args); return relayNetwork.relayFactory(...args); },
  });
  client.join(host.roomCode); network.flush(); relayNetwork.flush();
  assert.equal(client.role, null);
  assert.equal(relays.length, 0);
  assert.ok(events.some((message) => message.includes('No active room')));
  findings.push({ id: 'relay-fallback', reproduced: true,
    problem: 'PeerJS peer-unavailable immediately shuts down a join attempt before relay fallback is tried.',
    impact: 'A room reachable through the relay can still be rejected if PeerJS temporarily cannot find its host.',
    location: 'src/multiplayer.js:202', fixed: false, events, relayAttempts: relays.length });
  client.leave(); host.leave(); network.flush(); hostNetwork.flush(); relayNetwork.flush();
}

// A completed winner leaving a two-player race must retain the win.
{
  const network = fakePeerNetwork();
  let timestamp = 0;
  const tracks = [new Circuit(COURSES[0])];
  const options = { now: () => timestamp, random: () => 0, online: () => true };
  const hooks = () => ({ tracks, readInput: () => ({ ...NEUTRAL_INPUT }) });
  const host = createMultiplayerSession(network.Peer, hooks(), options);
  const client = createMultiplayerSession(network.Peer, hooks(), options);
  host.host(); network.flush();
  client.join(host.room.roomCode); network.flush();
  host.beginVoting(); network.flush();
  for (timestamp = 20; timestamp <= 10_000; timestamp += 20) {
    host.tick(.02, timestamp); client.tick(.02, timestamp); network.flush();
  }
  host.race.countdown = 0;
  host.race.time = 123.3;
  const winner = host.race.cars[1];
  const point = tracks[0].sample(tracks[0].length - 0.08, 2.95);
  Object.assign(winner, { point, x: point.x, z: point.z, yaw: Math.atan2(-point.tx, -point.tz),
    vx: point.tx * 18, vz: point.tz * 18, speed: 18, lap: 3, started: true,
    progress: tracks[0].length * 4 - 0.08, furthest: tracks[0].length * 4 - 0.08 });
  host.tick(.02, timestamp); client.tick(.02, timestamp); network.flush();
  assert.equal(winner.finished, true);
  assert.equal(winner.finishRank, 1);
  assert.equal(host.race.results.length, 1);
  client.offline(); network.flush();
  const winners = host.race.results.filter((entry) => entry.rank === 1);
  assert.equal(winners.length, 2);
  assert.equal(host.race.player.finishRank, 1);
  findings.push({ id: 'finished-winner-disconnect', reproduced: true,
    problem: 'In a two-player race, a finished winner disconnecting awards the remaining unfinished driver another first place.',
    impact: 'Results contain two winners and the remaining driver gets an incorrect win by disconnect.',
    location: 'src/multiplayer-session.js:44', fixed: false, results: host.race.results });
  host.leave(); client.leave(); network.flush();
}

const report = { audited: true, productionMultiplayerFilesChanged: false, findings };
writeFileSync(new URL('./multiplayer-audit-report.json', import.meta.url), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
