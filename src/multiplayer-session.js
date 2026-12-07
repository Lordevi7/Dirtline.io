import { makeMultiplayer } from './multiplayer.js';
import { advanceMultiplayerRace, awardDisconnectWin, createSnapshotBuffer, eliminateDriver, makeMultiplayerRace, receiveDrivingInput, snapshotRace } from './multiplayer-race.js';
import { createLocalPrediction } from './multiplayer-prediction.js';
import { COAST_INPUT, CONNECTION_LOST, DEFAULT_MAP_INDICES, LOADING_TIMEOUT, NETWORK_INTERVAL, VOTE_DURATION, ordinal, pickVotedMap, sanitizeInput } from './multiplayer-rules.js';
import { STEP } from './race.js';

// Host-only progression: lobby -> voting -> ready barrier -> countdown/race ->
// results. Every event/input/snapshot is scoped to a round to reject old packets.
export function createMultiplayerSession(Peer, hooks, { now = () => performance.now(), random = Math.random, online = () => globalThis.navigator?.onLine !== false } = {}) {
  let phase = 'idle', round = 0, localSlot = 0, roster = [], race = null, buffer = null, prediction = null;
  let votes = {}, voteDeadline = 0, voteSeconds = -1, loadingDeadline = 0;
  let ready = new Set(), inputs = new Map(), nextNetwork = 0, sequence = 0, lastSimulation = 0;
  let active = !globalThis.document?.hidden, roomGone = false;
  const emit = (event, ...args) => hooks[event]?.(...args);
  function setPhase(value) { phase = value; room.setLoading(value === 'loading'); emit('onPhase', value); }
  function voteState() { return { round, votes: { ...votes }, seconds: Math.max(0, Math.ceil((voteDeadline - now()) / 1000)), slots: room.activeSlots }; }
  function publishVotes(type = 'VOTES') {
    const state = voteState(); voteSeconds = state.seconds;
    room.sendControl({ type, ...state }); emit('onVotes', state);
  }
  function recordResult(result, announce = true) {
    if (!race) return;
    const previous = race.results.findIndex((item) => item.slot === result.slot);
    if (previous < 0) race.results.push(result); else race.results[previous] = result;
    buffer?.terminal(result);
    emit('onResults', race.results, phase === 'ended');
    if (announce) emit('onBanner', result.status === 'disconnected'
      ? `Player ${result.slot} lost connection and has been eliminated!`
      : result.rank === 1 ? `Player ${result.slot} won!` : `Player ${result.slot} finished ${ordinal(result.rank)}!`);
  }
  function hostResult(result) {
    room.sendControl({ type: 'FINISH', round, result }); recordResult(result);
  }
  function hostLap(lap) {
    room.sendControl({ type: 'LAP', round, ...lap });
  }
  function endRace() {
    if (phase !== 'racing') return;
    setPhase('ended');
    room.sendControl({ type: 'END', round, results: race.results, state: snapshotRace(race, round, ++sequence) });
    emit('onResults', race.results, true);
  }
  function disconnected(slot) {
    if (!race || !['loading', 'racing'].includes(phase)) return;
    const result = eliminateDriver(race, slot);
    if (result) hostResult(result);
    if (phase === 'racing' && race.cars.length === 2) {
      const survivor = race.cars.find((car) => !car.disconnected && !car.finished);
      if (survivor) { const win = awardDisconnectWin(race, survivor.driver.slot); if (win) hostResult(win); }
    }
    if (phase === 'loading') tryBegin();
    if (phase === 'racing' && race.cars.every((car) => car.finished)) endRace();
  }
  function lost(reason) {
    roomGone = true;
    if (race && phase === 'racing' && race.cars.length === 2 && localSlot !== 1 && !['offline', 'removed'].includes(reason) && online()) {
      const lostHost = eliminateDriver(race, 1);
      if (lostHost) recordResult(lostHost);
      const win = awardDisconnectWin(race, localSlot);
      if (win) recordResult(win);
      setPhase('ended'); emit('onResults', race.results, true);
      emit('onClosedRoom', 'You win! Player 1 lost connection. The host’s room has closed.');
    } else {
      if (race) for (const car of race.cars) { car.finished = true; car.disconnected = true; }
      setPhase('lost'); emit('onLost', CONNECTION_LOST);
    }
  }
  const room = makeMultiplayer(Peer, {
    onHostOpen(code) { localSlot = 1; roster = room.roster; setPhase('lobby'); emit('onHostOpen', code); },
    onWelcome(welcome) { localSlot = welcome.slot; roster = welcome.roster; setPhase('lobby'); emit('onWelcome', welcome); emit('onRoster', roster); },
    onRoster(value) { roster = value; emit('onRoster', roster); if (room.role === 'host' && phase === 'voting') publishVotes(); },
    onStatus(message) { emit('onStatus', message); },
    onConnectionLost: lost,
    onDisconnect: disconnected,
    onInput(slot, input, inputRound, timestamp, commands) {
      if (phase === 'racing' && inputRound === round) receiveDrivingInput(race, inputs, slot, input, timestamp, commands);
    },
    onSnapshot(message) { if (phase === 'racing' && message.round === round) buffer?.push(message, now()); },
    onControl(message, sender) {
      if (room.role === 'host') {
        if (message.type === 'RESTART_REQUEST' && phase === 'ended' && message.round === round) beginVoting();
        if (message.round !== round) return;
        if (message.type === 'VOTE' && phase === 'voting' && DEFAULT_MAP_INDICES.includes(message.course) && now() < voteDeadline) {
          votes[sender] = message.course; publishVotes();
        } else if (message.type === 'READY' && phase === 'loading') { ready.add(sender); tryBegin(); }
        else if (message.type === 'INPUT_IDLE' && phase === 'racing') inputs.set(sender, { input: { ...COAST_INPUT }, at: now() });
        return;
      }
      if (message.type === 'VOTING' && Number.isSafeInteger(message.round) && message.round > round) {
        round = message.round; votes = message.votes; race = null; buffer = null; prediction = null; roomGone = false;
        setPhase('voting'); emit('onVotes', message); return;
      }
      if (message.round !== round) return;
      if (message.type === 'VOTES' && phase === 'voting') { votes = message.votes; emit('onVotes', message); }
      else if (message.type === 'PREPARE' && phase === 'voting' && DEFAULT_MAP_INDICES.includes(message.course)) {
        installRace(message.course, message.players); room.sendControl({ type: 'READY', round });
      } else if (message.type === 'GO' && phase === 'loading') {
        buffer.push(message.state, now()); setPhase('racing');
      } else if (message.type === 'LAP' && phase === 'racing') buffer?.lap(message);
      else if (message.type === 'FINISH' && ['racing', 'loading'].includes(phase)) recordResult(message.result);
      else if (message.type === 'END' && phase === 'racing') {
        for (const result of message.results) recordResult(result, false);
        buffer.push(message.state, now()); buffer.render(now(), false); setPhase('ended'); emit('onResults', race.results, true);
      }
    },
  }, { now });
  function beginVoting() {
    if (room.role !== 'host' || !['lobby', 'ended'].includes(phase)) return;
    room.lockLobby(); round++; votes = {}; race = null; buffer = null; prediction = null; roomGone = false;
    inputs.clear(); voteDeadline = now() + VOTE_DURATION;
    setPhase('voting'); publishVotes('VOTING');
  }
  function installRace(course, players) {
    race = makeMultiplayerRace(hooks.tracks[course], players, localSlot);
    prediction = room.role === 'client' ? createLocalPrediction(race) : null;
    buffer = prediction ? createSnapshotBuffer(race, { prediction }) : null;
    inputs.clear(); sequence = 0; nextNetwork = 0;
    setPhase('loading'); emit('onInstallRace', race);
  }
  function prepareRace() {
    const course = pickVotedMap(votes, room.activeSlots, random);
    const players = room.roster.filter((player) => player.connected);
    ready = new Set([1]); loadingDeadline = now() + LOADING_TIMEOUT;
    // Send before expensive scene creation; each browser acknowledges its grid.
    phase = 'loading'; room.setLoading(true); room.sendControl({ type: 'PREPARE', round, course, players });
    installRace(course, players); tryBegin();
  }
  function tryBegin() {
    if (room.role !== 'host' || phase !== 'loading' || !race) return;
    if (room.activeSlots.some((slot) => !ready.has(slot))) return;
    lastSimulation = now(); nextNetwork = 0; setPhase('racing');
    room.sendControl({ type: 'GO', round, state: snapshotRace(race, round, ++sequence) });
  }
  function tick(dt, timestamp = now()) {
    room.tick(timestamp);
    if (room.role === 'host' && phase === 'voting') {
      const seconds = Math.max(0, Math.ceil((voteDeadline - timestamp) / 1000));
      if (seconds !== voteSeconds) publishVotes();
      if (timestamp >= voteDeadline) { prepareRace(); return; }
    }
    if (room.role === 'host' && phase === 'loading' && timestamp >= loadingDeadline) {
      // A friend that cannot load is removed via the same reliable elimination.
      for (const slot of room.activeSlots) if (!ready.has(slot)) room.remove(slot);
      tryBegin();
    }
    if (phase !== 'racing' || !race) return;
    if (room.role === 'host') {
      inputs.set(1, { input: active ? sanitizeInput(hooks.readInput()) : { ...COAST_INPUT }, at: timestamp });
      const elapsed = Math.max(0, (timestamp - lastSimulation) / 1000); lastSimulation = Math.max(timestamp, lastSimulation);
      advanceMultiplayerRace(race, elapsed, inputs, timestamp, hostResult, hostLap);
      if (networkDue(timestamp)) room.sendState(snapshotRace(race, round, ++sequence));
      if (race.cars.every((car) => car.finished)) endRace();
    } else if (room.role === 'client') {
      const input = active ? sanitizeInput(hooks.readInput()) : COAST_INPUT;
      prediction.advance(timestamp, input);
      if (networkDue(timestamp)) room.sendInputs(input, round, prediction.commands);
    }
  }
  function networkDue(timestamp) {
    if (timestamp < nextNetwork) return false;
    if (!nextNetwork) nextNetwork = timestamp;
    // Preserve the 50 ms phase across jitter; skip missed sends without a burst.
    nextNetwork += (Math.floor((timestamp - nextNetwork) / NETWORK_INTERVAL) + 1) * NETWORK_INTERVAL;
    return true;
  }
  return {
    room, tick, beginVoting,
    host() { localSlot = 1; roomGone = false; setPhase('connecting'); room.openHost(); },
    join(code) { localSlot = 0; roomGone = false; setPhase('connecting'); return room.join(code); },
    vote(course) {
      if (phase !== 'voting' || !DEFAULT_MAP_INDICES.includes(course)) return;
      if (room.role === 'host') { votes[localSlot] = course; publishVotes(); }
      else room.sendControl({ type: 'VOTE', round, course });
    },
    redo() { if (phase !== 'ended' || roomGone) return; if (room.role === 'host') beginVoting(); else room.sendControl({ type: 'RESTART_REQUEST', round }); },
    setActive(value) {
      active = value;
      if (!value && phase === 'racing') {
        if (room.role === 'client') room.sendControl({ type: 'INPUT_IDLE', round });
        else inputs.set(1, { input: { ...COAST_INPUT }, at: now() });
      }
    },
    offline() { room.offline(); },
    leave() { room.leave(); race = null; buffer = null; prediction = null; round = 0; localSlot = 0; setPhase('idle'); emit('onLeave'); },
    render(timestamp = now()) {
      if (room.role !== 'client' || !['racing', 'ended'].includes(phase)) return;
      if (phase === 'racing') prediction.advance(timestamp, active ? hooks.readInput() : COAST_INPUT);
      buffer?.render(timestamp, phase === 'racing');
    },
    get phase() { return phase; }, get race() { return race; }, get slot() { return localSlot; },
    get role() { return room.role; }, get roomGone() { return roomGone; }, get round() { return round; },
    get performance() { return { physics: race?.performance, network: room.traffic, prediction: prediction?.stats }; },
    get renderAlpha() { return room.role === 'host' && race
      ? Math.min(1, Math.max(0, (race.accumulator + Math.max(0, (now() - lastSimulation) / 1000)) / STEP)) : 1; },
  };
}
