import { createNetwork, CAR_SEND_INTERVAL } from './network.js';
import { DEFAULT_MAP_INDICES, VOTE_DURATION, RACE_COUNTDOWN, LOADING_TIMEOUT, pickVotedMap } from './multiplayer-rules.js';
import { createRaceReferee } from './raceRules.js';
export { encodeCarPacket, decodeCarPacket, validCarState, makeRoomCode, normalizeRoomCode, CAR_SEND_INTERVAL, CAR_STATE_LENGTH } from './network.js';

// Reliable race evidence and datagrams are sent exclusively on this timer.
export function createNetRoom(hooks = {}, { now = () => Date.now(), random = Math.random,
  setInterval: schedule = globalThis.setInterval, clearInterval: cancel = globalThis.clearInterval, ...transportOptions } = {}) {
  let phase = 'idle', round = 0, mapId = 0, startTimestamp = 0, offset = 0, raceId = '';
  let votes = {}, voteDeadline = 0, loadingDeadline = 0, voteSeconds = -1, timer = null;
  let sequence = 0, clockAt = 0, evidenceAt = 0, snapshotAt = 0, rateAt = 0, sentWindow = 0, sendRate = 0;
  let referee = null, mapTrack = null, latestSnapshot = null, roomGone = false, ending = false;
  const ready = new Set(), results = new Map(), payload = new Float32Array(13);
  const emit = (event, ...args) => hooks[event]?.(...args);
  const hostNow = () => now() + offset;
  function setPhase(value) { phase = value; emit('onPhase', value); }
  function stopTimer() { if (timer !== null) cancel(timer); timer = null; }
  function startTimer() { stopTimer(); rateAt = now(); sentWindow = sendRate = 0; timer = schedule(networkTick, CAR_SEND_INTERVAL); timer?.unref?.(); }
  function publishVotes(type = 'VOTES') {
    const state = { type, round, votes: { ...votes }, seconds: Math.max(0, Math.ceil((voteDeadline - hostNow()) / 1000)), slots: transport.activeSlots };
    voteSeconds = state.seconds; transport.sendControl(state); emit('onVotes', state);
  }
  function fail(message) { stopTimer(); roomGone = true; transport.leave(); setPhase('lost'); emit('onLost', message); }
  function recordResult(result) {
    if (!result || results.has(result.slot)) return;
    results.set(result.slot, result); emit('onFinish', result);
  }
  function makeReferee() {
    if (!mapTrack) return;
    referee = createRaceReferee(mapTrack, transport.roster, {
      now: hostNow,
      onLap(event) { if (transport.role !== 'host') return; emit('onLap', event); transport.sendControl({ type: 'LAP', round, ...event }); },
      onFinish(result) { if (transport.role !== 'host') return; recordResult(result); transport.sendControl({ type: 'FINISH', round, result }); },
      onFlag(event) { if (transport.role !== 'host') return; transport.sendControl({ type: 'CORRECTION', round, ...event }); emit('onCorrection', event); },
    });
  }
  function prepare(message) {
    mapId = message.mapId; raceId = message.raceId;
    ready.clear(); latestSnapshot = null; referee = null; mapTrack = null; setPhase('loading'); emit('onPrepare', message);
  }
  function prepareRace() {
    mapId = pickVotedMap(votes, transport.activeSlots, random); loadingDeadline = hostNow() + LOADING_TIMEOUT;
    const message = { type: 'PREPARE', round, mapId, raceId, players: transport.roster.filter(p => p.connected) };
    transport.sendControl(message); prepare(message);
  }
  function tryBegin() {
    if (transport.role !== 'host' || phase !== 'loading' || !referee || transport.roster.some(p => p.connected && !p.bot && !ready.has(p.slot))) return;
    startTimestamp = hostNow() + RACE_COUNTDOWN * 1000; referee.start(startTimestamp);
    transport.sendControl({ type: 'GO', round, mapId, startTimestamp }); setPhase('racing'); emit('onGo', startTimestamp);
  }
  function rematch() {
    if (transport.role !== 'host' || phase !== 'ended') return;
    transport.sendControl({ type: 'RESET', round }); setPhase('lobby'); transport.unlockLobby(); emit('onReset');
  }
  function networkTick() {
    const timestamp = now(), clock = hostNow(); transport.tick();
    if (timestamp - rateAt >= 1000) { sendRate = sentWindow * 1000 / (timestamp - rateAt); sentWindow = 0; rateAt = timestamp; }
    if (transport.role === 'client' && timestamp - clockAt >= 2000) { clockAt = timestamp; transport.sendControl({ type: 'CLOCK_PING', sentAt: timestamp }); }
    if (transport.role === 'host') {
      if (phase === 'voting') { if (Math.ceil((voteDeadline - clock) / 1000) !== voteSeconds) publishVotes(); if (clock >= voteDeadline) prepareRace(); }
      if (phase === 'loading' && clock >= loadingDeadline) {
        for (const slot of transport.roster.filter(p => p.connected && !p.bot).map(p => p.slot)) if (!ready.has(slot)) {
          if (slot === transport.slot) { fail('The race map could not load. Try again.'); return; } transport.remove(slot);
        }
        tryBegin();
      }
      if (phase === 'racing') {
        referee?.tick();
        if (timestamp - snapshotAt >= 1000 && referee) {
          snapshotAt = timestamp;
          transport.sendControl({ type: 'REFEREE_STATE', round, snapshot: referee.snapshot() });
        }
        if (referee?.complete && !ending) {
          ending = true; const standings = [...results.values()];
          transport.sendControl({ type: 'END', round, raceId, results: standings }); setPhase('ended'); emit('onEnd', standings, raceId, mapId);
        }
      }
    }
    if (phase !== 'racing' || !hooks.readCarState?.(payload)) return;
    if (transport.role === 'host' && clock >= startTimestamp) for (const [slot, state] of hooks.readBotStates?.() ?? []) {
      transport.sendCarState(state, round, ++sequence, slot); referee?.observe(slot, state, sequence);
    }
    const ownSequence = ++sequence;
    if (clock >= startTimestamp && transport.sendCarState(payload, round, ownSequence)) sentWindow++;
    if (timestamp - evidenceAt >= 200) {
      evidenceAt = timestamp; const state = Array.from(payload);
      if (transport.role === 'host') referee?.observe(transport.slot, state, ownSequence);
      else transport.sendControl({ type: 'EVIDENCE', round, sequence: ++sequence, state });
    }
    emit('onFinishCountdown', referee?.deadline ? Math.max(0, Math.ceil((referee.deadline - clock) / 1000)) : null);
  }
  const transport = createNetwork({
    onHostOpen(code) { setPhase('lobby'); emit('onHostOpen', code); },
    onWelcome(value) { offset = 0; setPhase('lobby'); emit('onWelcome', value); },
    onRoster(roster) { emit('onRoster', roster); }, onStatus: message => emit('onStatus', message),
    onChat: (p, text) => emit('onChat', p, text), onConnectionLost: fail,
    onDisconnect(slot) {
      emit('onPeerLeave', slot);
      if (transport.role === 'host' && ['loading', 'racing'].includes(phase)) { referee?.disconnect(slot); tryBegin(); }
    },
    onMigration(role) {
      if (role === 'host') {
        if (phase === 'racing' && latestSnapshot) referee?.restore(latestSnapshot);
        if (phase === 'racing') for (const p of transport.roster) if (!p.connected) referee?.disconnect(p.slot);
        if (phase === 'voting') publishVotes();
        if (phase === 'loading') { loadingDeadline = hostNow() + LOADING_TIMEOUT; tryBegin(); }
      }
      emit('onMigration', role); emit('onRoster', transport.roster);
    },
    onCarState(slot, state, packetRound) { if (phase === 'racing' && packetRound === round && hostNow() >= startTimestamp) emit('onCarState', slot, state); },
    onControl(message, sender, fromHost) {
      if (transport.role === 'host') {
        if (message.type === 'CLOCK_PING' && Number.isFinite(message.sentAt)) { transport.sendTo(sender, { type: 'CLOCK_PONG', sentAt: message.sentAt, hostTime: hostNow() }); return; }
        if (message.type === 'LOBBY_READY' && phase === 'lobby') { transport.setPlayerReady(sender, message.ready === true); return; }
        if (message.type === 'RESTART_REQUEST' && phase === 'ended' && message.round === round) { rematch(); return; }
        if (message.round !== round) return;
        if (message.type === 'VOTE' && phase === 'voting' && DEFAULT_MAP_INDICES.includes(message.course)) { votes[sender] = message.course; publishVotes(); }
        if (message.type === 'MAP_READY' && phase === 'loading' && message.mapId === mapId) { ready.add(sender); tryBegin(); }
        if (message.type === 'EVIDENCE' && phase === 'racing' && Array.isArray(message.state) && Number.isSafeInteger(message.sequence)) referee?.observe(sender, message.state, message.sequence);
        if (message.type === 'RESPAWN' && phase === 'racing' && hostNow() >= startTimestamp) {
          const correction = referee?.respawn(sender); if (correction) { const event = { type: 'CORRECTION', round, slot: sender, correction }; transport.sendControl(event); emit('onCorrection', event); }
        }
        return;
      }
      if (!fromHost) return;
      if (message.type === 'CLOCK_PONG' && message.sentAt === clockAt && Number.isFinite(message.hostTime)) {
        const rtt = Math.max(0, now() - message.sentAt); if (rtt < 1500) offset = message.hostTime + rtt / 2 - now(); return;
      }
      if (message.type === 'VOTING' && phase === 'lobby' && message.round > round) {
        round = message.round; raceId = message.raceId; voteDeadline = message.voteDeadline; votes = {}; results.clear(); ready.clear(); sequence = 0; ending = false;
        setPhase('voting'); emit('onVotes', message); return;
      }
      if (message.round !== round) return;
      if (message.type === 'RESET' && phase === 'ended') { setPhase('lobby'); emit('onReset'); }
      else if (message.type === 'VOTES' && phase === 'voting') { votes = message.votes; emit('onVotes', message); }
      else if (message.type === 'PREPARE' && phase === 'voting' && DEFAULT_MAP_INDICES.includes(message.mapId)) prepare(message);
      else if (message.type === 'GO' && phase === 'loading' && ready.has(transport.slot) && Number.isFinite(message.startTimestamp)) {
        startTimestamp = message.startTimestamp; referee?.start(startTimestamp); setPhase('racing'); emit('onGo', startTimestamp);
      } else if (message.type === 'LAP' && phase === 'racing') emit('onLap', message);
      else if (message.type === 'CORRECTION' && phase === 'racing') emit('onCorrection', message);
      else if (message.type === 'REFEREE_STATE' && phase === 'racing') { latestSnapshot = message.snapshot; referee?.restore(latestSnapshot); }
      else if (message.type === 'FINISH' && ['loading', 'racing'].includes(phase)) recordResult(message.result);
      else if (message.type === 'END' && phase === 'racing' && message.raceId === raceId && Array.isArray(message.results)) {
        for (const result of message.results) recordResult(result); setPhase('ended'); emit('onEnd', [...results.values()], raceId, mapId);
      }
    },
  }, { ...transportOptions, now });
  return {
    transport, hostNow,
    host() { round = 0; roomGone = false; setPhase('connecting'); transport.openHost(); startTimer(); },
    join(code) { round = 0; roomGone = false; setPhase('connecting'); const ok = transport.join(code); if (ok) startTimer(); else setPhase('error'); return ok; },
    beginVoting() {
      if (transport.role !== 'host' || phase !== 'lobby' || transport.roster.some(p => p.connected && !p.ready)) return false;
      transport.lockLobby(); round++; raceId = crypto.randomUUID(); votes = {}; results.clear(); ready.clear(); sequence = 0; ending = false;
      voteDeadline = hostNow() + VOTE_DURATION;
      const message = { type: 'VOTING', round, raceId, voteDeadline, votes, seconds: 10, slots: transport.activeSlots };
      transport.sendControl(message); setPhase('voting'); emit('onVotes', message); return true;
    },
    setReady(value) { if (phase !== 'lobby') return; if (transport.role === 'host') transport.setPlayerReady(transport.slot, value); else transport.sendControl({ type: 'LOBBY_READY', ready: Boolean(value) }); },
    vote(course) { if (phase !== 'voting' || !DEFAULT_MAP_INDICES.includes(course)) return; if (transport.role === 'host') { votes[transport.slot] = course; publishVotes(); } else transport.sendControl({ type: 'VOTE', round, course }); },
    mapReady(loadedRound, loadedMapId, track) {
      if (phase !== 'loading' || loadedRound !== round || loadedMapId !== mapId) return;
      mapTrack = track; makeReferee(); ready.add(transport.slot);
      if (transport.role === 'host') tryBegin(); else transport.sendControl({ type: 'MAP_READY', round, mapId });
    },
    respawn() {
      if (phase !== 'racing' || hostNow() < startTimestamp) return;
      if (transport.role === 'host') { const correction = referee?.respawn(transport.slot); if (correction) { const event = { type: 'CORRECTION', round, slot: transport.slot, correction }; transport.sendControl(event); emit('onCorrection', event); } }
      else transport.sendControl({ type: 'RESPAWN', round });
    },
    chat: text => transport.chat(text),
    redo() { if (phase !== 'ended') return; if (transport.role === 'host') rematch(); else transport.sendControl({ type: 'RESTART_REQUEST', round }); },
    loadingFailed(error) { fail(`Could not load race: ${error?.message ?? error}`); },
    leave() { stopTimer(); transport.leave(); ready.clear(); referee = null; setPhase('idle'); }, offline: () => transport.offline(),
    get phase() { return phase; }, get round() { return round; }, get mapId() { return mapId; }, get raceId() { return raceId; },
    get startTimestamp() { return startTimestamp; }, get slot() { return transport.slot; }, get role() { return transport.role; }, get roomGone() { return roomGone; },
    get metrics() { return { peerCount: Math.max(0, transport.roster.filter(p => p.connected && !p.bot).length - 1), sendRate, ...transport.traffic }; },
  };
}
