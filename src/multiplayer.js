import { CONNECTION_TIMEOUT, HEARTBEAT_INTERVAL, LOADING_TIMEOUT, MAX_PLAYERS, NETWORK_VERSION, ROOM_ALPHABET, ROOM_PREFIX } from './multiplayer-rules.js';
import { multiplayerPeerOptions } from './multiplayer-network.js';
import { createRoomRelay } from './multiplayer-relay.js';
import { decodeRacePacket, encodeInput, encodeSnapshot, packetBytes } from './multiplayer-packets.js';
export { sanitizeInput } from './multiplayer-rules.js';

const SETUP_TIMEOUT = 30000;
const RELAY_DELAY = 3500;
const SIGNAL_TIMEOUT = 'Could not reach the room service. Check your internet connection and try again.';
const JOIN_TIMEOUT = 'The host connection timed out. Keep the host’s room open and try again, or try another network.';

export function makeRoomCode(random = Math.random) {
  return Array.from({ length: 5 }, () => ROOM_ALPHABET[Math.min(ROOM_ALPHABET.length - 1, Math.floor(random() * ROOM_ALPHABET.length))]).join('');
}
export function normalizeRoomCode(value) {
  return String(value ?? '').toUpperCase().replace(/[\s-]+/g, '');
}
// PeerJS 1.5.4 only sets ordered:false for reliable:false. Disable SCTP
// retransmission too, scoped to our realtime label, to discard stale packets.
export function configureRealtimeChannels(RTC = globalThis.RTCPeerConnection) {
  if (!RTC || RTC.prototype.createDataChannel.driftline) return;
  const original = RTC.prototype.createDataChannel;
  function createDataChannel(label, options) {
    return original.call(this, label, label === 'driftline-realtime'
      ? { ...options, ordered: false, maxRetransmits: 0 } : options);
  }
  createDataChannel.driftline = true;
  RTC.prototype.createDataChannel = createDataChannel;
}

// A reliable and an unreliable channel per friend, both only to the host.
// tick() is called independently of rendering, including background tabs.
export function makeMultiplayer(Peer, handlers = {}, { now = () => performance.now(), peerOptions,
  relayFactory = globalThis.document && globalThis.WebSocket && globalThis.crypto?.subtle ? createRoomRelay : null,
} = {}) {
  configureRealtimeChannels();
  let peer = null, role = null, slot = 0, roomCode = '', closed = true;
  let accepting = true, inputSequence = 0, signalDeadline = 0, lastHeartbeat = 0, collisionRetries = 0, nextSlot = 2;
  let registered = false, loading = false;
  let relay = null, relayAt = 0, joinDeadline = 0, selectedLink = null;
  let roster = [];
  const traffic = { sentBytes: 0, receivedBytes: 0, droppedRealtime: 0, snapshotBytes: 0 };
  let trafficAt = 0, previousSent = 0, bytesPerSecond = 0;
  const links = new Map();
  const closing = new Map();
  const call = (name, ...args) => handlers[name]?.(...args);
  const createPeer = (id) => new Peer(id, peerOptions ?? multiplayerPeerOptions());
  const safeSend = (connection, message) => {
    if (!connection?.open) return false;
    const bytes = packetBytes(message);
    // Include this packet in the two-packet budget; never build a long queue of
    // stale coordinates. Each peer drains independently, and controls bypass it.
    if (bytes && (connection.dataChannel?.bufferedAmount ?? 0) + bytes.byteLength > 2 * bytes.byteLength) {
      traffic.droppedRealtime++; return false;
    }
    try { connection.send(message); if (bytes) traffic.sentBytes += bytes.byteLength; return true; } catch { return false; }
  };
  const control = (link, message) => safeSend(link?.control, message);
  const currentRoster = () => roster.map((player) => ({ ...player }));
  const broadcast = (message) => { for (const link of links.values()) if (link.slot) control(link, message); };
  function sendRoster() {
    const current = currentRoster();
    broadcast({ type: 'LOBBY', roster: current }); call('onRoster', current);
  }
  function startRelay() {
    if (relay || !relayFactory || closed) return;
    try { relay = relayFactory(roomCode, { host: role === 'host', onConnection: bind }); }
    catch { /* direct WebRTC can still connect */ }
  }
  function discard(link) {
    link.dropped = true; links.delete(link.id);
    if (selectedLink === link) selectedLink = null;
    link.control?.close(); link.realtime?.close();
  }
  function choose(link) {
    if (role !== 'client' || selectedLink || !link.control?.open || !link.realtime?.open) return;
    selectedLink = link;
    for (const other of [...links.values()]) if (other !== link) discard(other);
    if (link.transport) relay?.retain(link.transport); else { relay?.close(); relay = null; }
    control(link, { type: 'JOIN' });
  }
  function drop(link, reason = 'connection-lost') {
    if (!link || link.dropped || closed) return;
    if (role === 'client' && !slot) { discard(link); startRelay(); return; }
    link.dropped = true; links.delete(link.id);
    if (role === 'host') {
      // Tell a reachable, one-way-broken client that IT was eliminated before
      // closing its channel; it must not mistake this for a host forfeit.
      if (link.slot) control(link, { type: 'REMOVED' });
      closing.set(link, now() + 150);
      const player = roster.find((item) => item.slot === link.slot);
      if (player?.connected) { player.connected = false; call('onDisconnect', link.slot, reason); sendRoster(); }
    } else {
      link.control?.close(); link.realtime?.close();
      fail(reason === 'connection-lost' && peer?.disconnected ? 'offline' : reason);
    }
  }
  function fail(reason) {
    if (closed) return;
    const wasJoined = role === 'host' ? registered : slot > 0;
    shutdown(false);
    if (wasJoined) call('onConnectionLost', reason);
    else call('onStatus', reason === 'connection-lost' ? JOIN_TIMEOUT : reason);
  }
  function markReady(link) {
    if (role === 'host' && link.slot && link.realtime?.open) {
      const player = roster.find((item) => item.slot === link.slot);
      if (player && !player.ready) { player.ready = true; sendRoster(); }
    }
  }
  function receive(link, channel, message) {
    if (channel === 'realtime') {
      const bytes = packetBytes(message);
      if (!bytes) return;
      message = decodeRacePacket(bytes);
      if (message) traffic.receivedBytes += bytes.byteLength;
    }
    if (closed || link.dropped || !message || typeof message !== 'object' || typeof message.type !== 'string') return;
    if (role === 'client' && link !== selectedLink) return;
    link.lastSeen = now();
    if (channel === 'control' && message.type === 'PING') { control(link, { type: 'PONG' }); return; }
    if (channel === 'control' && message.type === 'PONG') return;
    if (role === 'host') {
      if (channel === 'control' && message.type === 'JOIN') {
        if (link.slot) { control(link, { type: 'WELCOME', slot: link.slot, roster: currentRoster() }); return; }
        const occupied = new Set(roster.filter((item) => item.connected).map((item) => item.slot));
        const assigned = nextSlot <= MAX_PLAYERS ? nextSlot
          : Array.from({ length: MAX_PLAYERS - 1 }, (_, index) => index + 2).find((value) => !occupied.has(value));
        const reason = !assigned ? 'Lobby is full (10/10)' : !accepting ? 'This race has already started. Wait for the next lobby.' : null;
        if (reason) { control(link, { type: 'REJECT', reason }); link.rejectAt = now() + 400; return; }
        link.slot = assigned;
        nextSlot = Math.max(nextSlot, assigned + 1);
        roster = roster.filter((item) => item.slot !== assigned);
        roster.push({ slot: assigned, name: `Player ${assigned}`, connected: true, ready: Boolean(link.realtime?.open) });
        roster.sort((a, b) => a.slot - b.slot);
        control(link, { type: 'WELCOME', slot: assigned, roster: currentRoster() }); sendRoster();
      } else if (link.slot && channel === 'control' && message.type === 'LEAVE') drop(link, 'left');
      else if (link.slot && channel === 'control' && ['VOTE', 'READY', 'INPUT_IDLE', 'RESTART_REQUEST'].includes(message.type)) call('onControl', message, link.slot);
      else if (link.slot && channel === 'realtime' && message.type === 'INPUT'
        && Number.isSafeInteger(message.sequence) && message.sequence > link.inputSequence) {
        link.inputSequence = message.sequence;
        call('onInput', link.slot, message.input, message.round, now(), message.commands);
      }
    } else {
      if (channel === 'control' && message.type === 'WELCOME' && Number.isInteger(message.slot) && message.slot >= 2 && message.slot <= MAX_PLAYERS) {
        slot = message.slot; roster = message.roster;
        call('onWelcome', { slot, roster: currentRoster() });
      } else if (channel === 'control' && message.type === 'REJECT') fail(message.reason);
      else if (channel === 'control' && message.type === 'REMOVED') fail('removed');
      else if (channel === 'control' && message.type === 'HOST_LEFT') fail('host-left');
      else if (slot && channel === 'control' && message.type === 'LOBBY') { roster = message.roster; call('onRoster', currentRoster()); }
      else if (slot && channel === 'realtime' && message.type === 'STATE') call('onSnapshot', message);
      else if (slot && channel === 'control') call('onControl', message, 1);
    }
  }
  function bind(connection) {
    if (closed || (role === 'client' && connection.peer !== `${ROOM_PREFIX}${roomCode}`)) { connection.close(); return; }
    const channel = connection.metadata?.channel;
    if (!['control', 'realtime'].includes(channel) || connection.metadata?.version !== NETWORK_VERSION) { connection.close(); return; }
    const id = connection.transport ? `${connection.transport}:${connection.peer}` : connection.peer;
    if (role === 'client' && selectedLink && selectedLink.id !== id) { connection.close(); return; }
    let link = links.get(id);
    if (!link) {
      // Each driver may briefly have WebRTC plus two relay candidates.
      if (role === 'host' && links.size >= (MAX_PLAYERS + 5) * 3) { connection.close(); return; }
      link = { id, transport: connection.transport, slot: 0, lastSeen: now(), setupDeadline: now() + SETUP_TIMEOUT, inputSequence: -1, dropped: false };
      links.set(link.id, link);
    }
    if (link[channel] && link[channel] !== connection) { connection.close(); return; }
    link[channel] = connection;
    connection.on('data', (message) => receive(link, channel, message));
    connection.on('open', () => {
      if (closed || link.dropped) return;
      link.lastSeen = now();
      choose(link);
      markReady(link);
    });
    connection.on('close', () => drop(link)); connection.on('error', () => drop(link));
    choose(link); markReady(link);
  }
  function attach(nextPeer) {
    peer = nextPeer;
    let opened = false;
    nextPeer.on('connection', (connection) => {
      if (role !== 'host' || nextPeer !== peer) { connection.close(); return; }
      bind(connection);
    });
    nextPeer.on('open', () => {
      if (closed || nextPeer !== peer || opened) return;
      opened = true; registered = true; signalDeadline = 0;
      if (role === 'host') { startRelay(); call('onHostOpen', roomCode); sendRoster(); }
      else {
        relayAt = now() + RELAY_DELAY; joinDeadline = now() + SETUP_TIMEOUT;
        for (const channel of ['control', 'realtime']) bind(peer.connect(`${ROOM_PREFIX}${roomCode}`, {
          label: `driftline-${channel}`, reliable: channel === 'control', serialization: channel === 'control' ? 'json' : 'raw', metadata: { version: NETWORK_VERSION, channel },
        }));
      }
    });
    nextPeer.on('error', (error) => {
      if (closed || nextPeer !== peer) return;
      if (role === 'host' && !opened && error?.type === 'unavailable-id' && collisionRetries++ < 8) {
        peer = null; nextPeer.destroy(); roomCode = makeRoomCode();
        try { attach(createPeer(`${ROOM_PREFIX}${roomCode}`)); } catch (error) { fail(error.message); }
        return;
      }
      if (error?.type === 'peer-unavailable') {
        if (role === 'client' && !slot) fail('No active room with that code. Refresh the game on every device, then ask the host for the current code.');
      }
      else if (role === 'client' && registered && !slot && relayFactory) startRelay();
      else if (!slot || !links.size) fail(error?.message || 'Could not reach PeerJS. Check your connection and try again.');
      // Signalling outages do not terminate existing direct WebRTC races.
    });
    nextPeer.on('disconnected', () => { if (!closed && nextPeer === peer && !nextPeer.destroyed) { try { nextPeer.reconnect(); } catch { /* data channels remain alive */ } } });
    nextPeer.on('close', () => { if (!closed && nextPeer === peer) fail('connection-lost'); });
  }
  function begin(nextRole, code) {
    shutdown(true);
    if (typeof Peer !== 'function') { call('onStatus', 'PeerJS could not load. Check your internet connection and try again.'); return false; }
    role = nextRole; roomCode = code; closed = false; accepting = true;
    slot = role === 'host' ? 1 : 0; inputSequence = 0; collisionRetries = 0; nextSlot = 2;
    roster = role === 'host' ? [{ slot: 1, name: 'Player 1', connected: true, ready: true }] : [];
    lastHeartbeat = now(); signalDeadline = now() + SETUP_TIMEOUT;
    relayAt = 0; joinDeadline = 0; selectedLink = null;
    Object.assign(traffic, { sentBytes: 0, receivedBytes: 0, droppedRealtime: 0, snapshotBytes: 0 });
    trafficAt = now(); previousSent = 0; bytesPerSecond = 0;
    try { attach(createPeer(slot ? `${ROOM_PREFIX}${code}` : undefined)); }
    catch (error) { fail(error.message); return false; }
    return true;
  }
  function shutdown(notify) {
    if (closed) return;
    if (notify) { if (role === 'host') broadcast({ type: 'HOST_LEFT' }); else control([...links.values()][0], { type: 'LEAVE' }); }
    closed = true;
    for (const link of links.values()) { link.dropped = true; link.control?.close(); link.realtime?.close(); }
    for (const link of closing.keys()) { link.control?.close(); link.realtime?.close(); }
    closing.clear();
    relay?.close(); relay = null; relayAt = 0; joinDeadline = 0; selectedLink = null; loading = false;
    links.clear(); const oldPeer = peer; peer = null; oldPeer?.destroy();
    role = null; slot = 0; registered = false; signalDeadline = 0; roomCode = '';
  }
  function tick(timestamp = now()) {
    if (closed) return;
    if (timestamp - trafficAt >= 1000) {
      bytesPerSecond = (traffic.sentBytes - previousSent) * 1000 / (timestamp - trafficAt);
      trafficAt = timestamp; previousSent = traffic.sentBytes;
    }
    for (const [link, deadline] of closing) if (timestamp >= deadline) {
      closing.delete(link); link.control?.close(); link.realtime?.close();
    }
    if (signalDeadline && timestamp >= signalDeadline) { fail(SIGNAL_TIMEOUT); return; }
    if (role === 'client' && registered && !slot) {
      if (timestamp >= joinDeadline) { fail(JOIN_TIMEOUT); return; }
      if (!selectedLink && timestamp >= relayAt) startRelay();
    }
    for (const link of [...links.values()]) {
      if (link.rejectAt && timestamp >= link.rejectAt) { drop(link, 'rejected'); continue; }
      const joined = role === 'host' ? link.slot : slot;
      if (joined && link.control?.open && link.realtime?.open) {
        if (timestamp - link.lastSeen >= (loading ? LOADING_TIMEOUT : CONNECTION_TIMEOUT)) drop(link);
      } else if (role === 'host' && timestamp >= link.setupDeadline) drop(link, JOIN_TIMEOUT);
    }
    if (timestamp - lastHeartbeat >= HEARTBEAT_INTERVAL) {
      lastHeartbeat = timestamp; for (const link of links.values()) control(link, { type: 'PING' });
    }
  }
  return {
    openHost: () => begin('host', makeRoomCode()),
    join(value) {
      const code = normalizeRoomCode(value);
      if (code.length !== 5 || [...code].some(character => !ROOM_ALPHABET.includes(character))) {
        call('onStatus', 'Enter the five letters or digits shown in the host’s lobby.'); return false;
      }
      call('onStatus', 'Connecting...'); return begin('client', code);
    },
    tick, leave: () => shutdown(true), offline: () => fail('offline'), lockLobby: () => { accepting = false; },
    setLoading(value) {
      if (loading && !value) for (const link of links.values()) link.lastSeen = now();
      loading = Boolean(value);
    },
    remove(slot) { if (role === 'host') drop([...links.values()].find((link) => link.slot === slot), 'removed'); },
    sendInputs(input, round, commands = []) {
      if (role === 'client' && slot) safeSend(selectedLink?.realtime, encodeInput(round, ++inputSequence, input, commands));
    },
    sendState(message) {
      if (role !== 'host') return;
      const packet = encodeSnapshot(message); traffic.snapshotBytes = packet.byteLength;
      for (const link of links.values()) if (link.slot) safeSend(link.realtime, packet);
    },
    sendControl(message) { if (role === 'host') broadcast(message); else if (role === 'client') control([...links.values()][0], message); },
    get role() { return role; }, get slot() { return slot; }, get roomCode() { return registered ? roomCode : ''; },
    get roster() { return currentRoster(); }, get activeSlots() { return roster.filter((item) => item.connected).map((item) => item.slot); },
    get traffic() { return { ...traffic, realtimeBytesPerSecond: bytesPerSecond }; },
  };
}
