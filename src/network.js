import { joinRoom } from 'trystero';
import { PLATFORM } from './platform.js';
import { cleanPlayerName } from './player-identity.js';
import { compatibleBuild, normalizeLoadout } from './multiplayer-build.js';

export const TRYSTERO_APP_ID = 'car-game-cross-portal-v1';
export const MAX_USERS = 8;
export const CAR_SEND_INTERVAL = 40;
export const CAR_STATE_LENGTH = 13;
export const QUICK_CHAT = Object.freeze(['GG!', 'Nice drift!', 'Ready!', 'Rematch!']);
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const normalizeRoomCode = value => String(value ?? '').toUpperCase().replace(/[\s-]+/g, '');
export function makeRoomCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(5));
  return Array.from(bytes, byte => alphabet[byte % alphabet.length]).join('');
}
export function validCarState(state) {
  if (!(Array.isArray(state) || state instanceof Float32Array) || state.length !== 13) return false;
  for (let i = 0; i < 13; i++) if (!Number.isFinite(state[i]) || Math.abs(state[i]) > 1e7) return false;
  const length = Math.hypot(state[3], state[4], state[5], state[6]);
  return length > 0.5 && length < 1.5 && (state[12] === 0 || state[12] === 1);
}
export function encodeCarPacket(state, slot, round, sequence) {
  if (!validCarState(state)) return null;
  const bytes = new ArrayBuffer(68), header = new DataView(bytes);
  header.setUint32(0, 0x444c4332, true); header.setUint32(4, round, true);
  header.setUint32(8, sequence, true); header.setUint32(12, slot, true); new Float32Array(bytes, 16).set(state); return bytes;
}
export function decodeCarPacket(bytes) {
  if (ArrayBuffer.isView(bytes)) bytes = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  if (!(bytes instanceof ArrayBuffer) || bytes.byteLength !== 68) return null;
  const h = new DataView(bytes), state = new Float32Array(bytes, 16);
  if (h.getUint32(0, true) !== 0x444c4332 || !validCarState(state)) return null;
  return { state, round: h.getUint32(4, true), sequence: h.getUint32(8, true), slot: h.getUint32(12, true) };
}
const encoder = new TextEncoder();
const bytesOf = body => encoder.encode(JSON.stringify(body));
const base64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const unbase64 = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));

// Trystero owns discovery, ICE and the reliable channel. A negotiated datagram
// channel on each Trystero-owned connection carries only expendable car poses.
export function createNetwork(hooks = {}, { join = joinRoom, identity = () => ({}), now = () => Date.now() } = {}) {
  let room = null, action = null, selfId = '', hostId = '', code = '', role = null, roster = [], accepting = true, closed = true;
  let keyPair, publicKey, generation = 0, serial = 0, sendQueue = Promise.resolve(), joinAt = 0;
  const channels = new Map(), keys = new Map(), receiveQueues = new Map(), sequences = new Map(), wireSequences = new Map(), chatTimes = new Map();
  const traffic = { sentBytes: 0, receivedBytes: 0, droppedRealtime: 0 };
  const emit = (name, ...args) => hooks[name]?.(...args);
  const player = peerId => roster.find(p => p.peerId === peerId && p.connected);
  const localPlayer = () => player(selfId);
  const metadata = () => {
    const raw = identity();
    return { name: cleanPlayerName(raw.name, raw.portal) || 'Driver', portal: ['crazygames', 'poki', 'web'].includes(raw.portal) ? raw.portal : PLATFORM,
      loadout: normalizeLoadout(raw.loadout), avatar: '' };
  };
  function send(body, target) {
    const ticket = generation, nextAction = action;
    sendQueue = sendQueue.catch(() => {}).then(async () => {
      if (closed || ticket !== generation || !keyPair) return;
      const signedBody = { ...body, serial: ++serial, roomCode: code };
      const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, keyPair.privateKey, bytesOf(signedBody));
      if (ticket !== generation || closed) return;
      await nextAction.send({ body: signedBody, signature: base64(signature), ...(body.type === 'HELLO' ? { publicKey } : {}) }, target ? { target } : undefined);
    });
    sendQueue.catch(() => {}); return sendQueue;
  }
  const hello = target => send({ type: 'HELLO', host: role === 'host', ...metadata() }, target);
  function publishRoster() {
    if (role !== 'host') return;
    send({ type: 'ROSTER', hostId, roster, accepting }); emit('onRoster', roster.map(p => ({ ...p })));
  }
  function datagram(peerId) {
    if (channels.has(peerId)) return;
    const connection = room?.getPeers()?.[peerId]?.connection;
    if (!connection) return;
    try {
      const channel = connection.createDataChannel('dirtline-car-v1', { negotiated: true, id: 37, ordered: false, maxRetransmits: 0 });
      channel.binaryType = 'arraybuffer'; channels.set(peerId, channel);
      channel.onmessage = ({ data }) => {
        const p = player(peerId), packet = decodeCarPacket(data);
        const bot = packet && roster.find(p => p.bot && p.connected && p.slot === packet.slot);
        if (!p || !packet || p.slot !== packet.slot && !(peerId === hostId && bot)) return;
        const sequenceKey = `${peerId}:${packet.slot}`;
        const previous = sequences.get(sequenceKey);
        if (previous && (packet.round < previous.round || packet.round === previous.round && packet.sequence <= previous.sequence)) return;
        sequences.set(sequenceKey, packet); traffic.receivedBytes += data.byteLength;
        emit('onCarState', packet.slot, packet.state, packet.round);
      };
      channel.onclose = () => { if (channels.get(peerId) === channel) channels.delete(peerId); };
    } catch { emit('onStatus', 'Car sync could not open. You can still start a race with AI.'); }
  }
  async function receive(envelope, peerId) {
    if (closed || !envelope?.body || typeof envelope.signature !== 'string' || envelope.signature.length > 256) return;
    const body = envelope.body;
    if (body.roomCode !== code || !Number.isSafeInteger(body.serial) || body.serial <= (wireSequences.get(peerId) ?? 0)) return;
    try {
      let key = keys.get(peerId);
      if (!key && body.type === 'HELLO' && envelope.publicKey) {
        key = await crypto.subtle.importKey('jwk', envelope.publicKey, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
      }
      if (!key || !await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, unbase64(envelope.signature), bytesOf(body))) return;
      keys.set(peerId, key); wireSequences.set(peerId, body.serial);
    } catch { return; }
    if (closed) return;
    if (body.type === 'HELLO') {
      if (role === 'host' && !player(peerId)) {
        const me = localPlayer();
        const occupied = new Set(roster.filter(p => p.connected).map(p => p.slot));
        const slot = Array.from({ length: 8 }, (_, i) => i + 1).find(i => !occupied.has(i));
        const reason = !accepting ? 'This race has started.' : !slot ? 'This room is full (8/8).' : !compatibleBuild(me?.loadout, body.loadout) ? 'Fit upgrades within two stages of the host in every category, then join again.' : '';
        if (reason) { send({ type: 'REJECT', reason }, peerId); return; }
        roster = roster.filter(p => p.connected);
        roster.push({ peerId, slot, name: cleanPlayerName(body.name, body.portal) || 'Driver', portal: ['crazygames', 'poki', 'web'].includes(body.portal) ? body.portal : 'web',
          loadout: normalizeLoadout(body.loadout), ready: false, connected: true });
        send({ type: 'WELCOME', hostId, roster, accepting }, peerId); publishRoster();
      }
      datagram(peerId);
      if (role === 'client' && !hostId && body.host) hostId = peerId;
      return;
    }
    if (body.type === 'REJECT' && (!hostId || peerId === hostId)) { emit('onStatus', body.reason); leave(); emit('onConnectionLost', body.reason); return; }
    if (['WELCOME', 'ROSTER'].includes(body.type)) {
      if (peerId !== hostId || body.hostId !== hostId || !Array.isArray(body.roster) || body.roster.length > 8
        || !body.roster.some(p => p.peerId === selfId) || new Set(body.roster.map(p => p.slot)).size !== body.roster.length
        || body.roster.some(p => !Number.isInteger(p.slot) || p.slot < 1 || p.slot > 8 || !normalizeLoadout(p.loadout))) return;
      const welcomed = !localPlayer(); roster = body.roster; accepting = body.accepting;
      if (welcomed) emit('onWelcome', { slot: localPlayer().slot, roster });
      emit('onRoster', roster.map(p => ({ ...p }))); return;
    }
    const p = player(peerId); if (!p) return;
    if (body.type === 'CHAT') {
      if (QUICK_CHAT.includes(body.emote) && now() - (chatTimes.get(peerId) ?? 0) > 1500) { chatTimes.set(peerId, now()); emit('onChat', p, body.emote); }
      return;
    }
    if (body.type === 'LEAVE') { peerLeft(peerId); return; }
    if (body.type === 'HOST_MIGRATED') {
      const elected = roster.filter(p => p.connected && !p.bot).map(p => p.peerId).sort()[0];
      if (peerId === elected) { hostId = elected; role = elected === selfId ? 'host' : 'client'; emit('onMigration', role); }
      return;
    }
    emit('onControl', body, p.slot, peerId === hostId);
  }
  function peerLeft(peerId) {
    const channel = channels.get(peerId); channels.delete(peerId); channel?.close(); sequences.delete(peerId);
    const p = player(peerId); if (!p) return;
    p.connected = false; emit('onDisconnect', p.slot);
    if (peerId === hostId) {
      hostId = roster.filter(p => p.connected && !p.bot).map(p => p.peerId).sort()[0] ?? '';
      role = hostId === selfId ? 'host' : 'client'; emit('onMigration', role);
      if (role === 'host') { send({ type: 'HOST_MIGRATED' }); publishRoster(); }
    } else if (role === 'host') publishRoster();
    emit('onRoster', roster.map(p => ({ ...p })));
  }
  async function begin(host, roomCode) {
    leave(); const ticket = ++generation;
    role = host ? 'host' : 'client'; code = roomCode; closed = false; accepting = true; joinAt = now();
    try {
      const generated = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
      const exported = await crypto.subtle.exportKey('jwk', generated.publicKey);
      if (ticket !== generation || closed) return;
      keyPair = generated; publicKey = exported;
      room = join({ appId: TRYSTERO_APP_ID, maxUsers: 8, identity: 'none' }, `race-${code}`);
      action = room.makeAction('race-control-v1');
      action.onMessage((message, context) => {
        const peerId = context.peerId;
        const queue = (receiveQueues.get(peerId) ?? Promise.resolve()).then(() => receive(message, peerId));
        receiveQueues.set(peerId, queue.catch(() => {}));
      });
      const self = await room.getSelf(); if (ticket !== generation || closed) return;
      selfId = self.peerId; hostId = host ? selfId : '';
      roster = host ? [{ peerId: selfId, slot: 1, ...metadata(), ready: true, connected: true }] : [];
      room.onPeerJoin(({ peerId }) => { datagram(peerId); hello(peerId); });
      room.onPeerLeave(({ peerId }) => peerLeft(peerId));
      room.onError(error => emit('onStatus', error.code === 'room-full' ? 'Room full. Try Quick Play or start with AI.' : 'WebRTC could not connect on this network. Start with AI or try another network.'));
      if (host) { emit('onHostOpen', code); publishRoster(); }
    } catch (error) { if (ticket === generation) { emit('onStatus', error.message); leave(); emit('onConnectionLost', error.message); } }
  }
  function leave() {
    const old = room; closed = true; generation++; room = action = null;
    for (const channel of channels.values()) channel.close(); channels.clear();
    keys.clear(); receiveQueues.clear(); sequences.clear(); wireSequences.clear(); chatTimes.clear();
    old?.leave()?.catch?.(() => {}); roster = []; role = null; selfId = hostId = code = ''; serial = 0; sendQueue = Promise.resolve();
  }
  return {
    openHost() { void begin(true, makeRoomCode()); return true; },
    join(value) { const normalized = normalizeRoomCode(value); if (!/^[A-HJ-NP-Z2-9]{4,5}$/.test(normalized)) { emit('onStatus', 'Enter four or five letters or digits from the host.'); return false; } void begin(false, normalized); return true; },
    leave, offline() { emit('onStatus', 'You are offline. Start a race with AI.'); },
    tick() { if (!closed && role === 'client' && !localPlayer() && now() - joinAt > 20000) { emit('onStatus', 'Room not found or WebRTC blocked. Try again or start with AI.'); leave(); emit('onConnectionLost', 'Room could not connect.'); } },
    sendControl(message) { if (role === 'host') send(message); else if (hostId) send(message, hostId); },
    sendTo(slot, message) { const p = roster.find(p => p.slot === slot && p.connected); if (p && p.peerId !== selfId) send(message, p.peerId); },
    setPlayerReady(slot, ready) { if (role !== 'host') return; const p = roster.find(p => p.slot === slot && p.connected); if (p) { p.ready = Boolean(ready); publishRoster(); } },
    lockLobby() { accepting = false; publishRoster(); }, unlockLobby() { accepting = true; for (const p of roster) p.ready = p.peerId === selfId; publishRoster(); },
    remove(slot) { const p = roster.find(p => p.slot === slot); if (p && p.peerId !== selfId) { send({ type: 'REJECT', reason: 'Map loading timed out.' }, p.peerId); peerLeft(p.peerId); } },
    fillBots() {
      if (role !== 'host' || !accepting || roster.some(p => p.connected && !p.ready)) return false;
      const occupied = new Set(roster.filter(p => p.connected).map(p => p.slot));
      for (let slot = 1; slot <= 8; slot++) if (!occupied.has(slot)) roster.push({ peerId: `bot:${slot}`, slot, name: `Rival${slot}`, portal: 'web', bot: true,
        loadout: structuredClone(localPlayer().loadout), ready: true, connected: true });
      publishRoster(); return true;
    },
    sendCarState(state, round, sequence, slot = localPlayer()?.slot) {
      const packet = encodeCarPacket(state, slot, round, sequence); if (!packet) return false;
      let sent = false;
      for (const [peerId, channel] of channels) {
        if (!player(peerId) || channel.readyState !== 'open') continue;
        if (channel.bufferedAmount > packet.byteLength * 2) { traffic.droppedRealtime++; continue; }
        try { channel.send(packet); traffic.sentBytes += packet.byteLength; sent = true; } catch { traffic.droppedRealtime++; }
      }
      return sent;
    },
    chat(emote) { if (QUICK_CHAT.includes(emote)) { send({ type: 'CHAT', emote }); emit('onChat', localPlayer(), emote); } },
    get role() { return role; }, get slot() { return localPlayer()?.slot ?? 0; }, get selfId() { return selfId; }, get hostId() { return hostId; },
    get roomCode() { return code; }, get roster() { return roster.map(p => ({ ...p })); }, get activeSlots() { return roster.filter(p => p.connected).map(p => p.slot); },
    get traffic() { return { ...traffic }; },
  };
}
