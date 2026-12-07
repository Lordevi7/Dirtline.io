import { connect as mqttConnect } from 'mqtt';
import { MAX_PLAYERS, NETWORK_VERSION, ROOM_PREFIX } from './multiplayer-rules.js';
import { packetBytes } from './multiplayer-packets.js';

// Public community brokers: no account, API key, or game server is required.
// Direct WebRTC remains the preferred path. These shared services have no SLA.
export const RELAY_BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
const CHANNELS = ['control', 'realtime'];
const encoder = new TextEncoder(), decoder = new TextDecoder();
const randomId = () => globalThis.crypto.randomUUID().replaceAll('-', '');
const RELAY_HEADER = 41;
const KINDS = { OPEN: 1, ACCEPT: 2, CLOSE: 3, BYE: 4, DATA: 5 };
function envelope(packet) {
  const binary = packetBytes(packet.message), data = binary ?? (packet.message === undefined ? new Uint8Array() : encoder.encode(JSON.stringify(packet.message)));
  const bytes = new Uint8Array(RELAY_HEADER + data.length), view = new DataView(bytes.buffer);
  bytes.set([0x44, 0x52, NETWORK_VERSION, binary ? 6 : KINDS[packet.kind]]);
  for (let index = 0; index < 16; index++) {
    bytes[4 + index] = parseInt(packet.from.slice(index * 2, index * 2 + 2), 16);
    bytes[20 + index] = packet.token ? parseInt(packet.token.slice(index * 2, index * 2 + 2), 16) : 0;
  }
  view.setUint32(36, packet.sequence ?? 0); bytes[40] = packet.channel === 'realtime' ? 1 : 0;
  bytes.set(data, RELAY_HEADER); return bytes;
}
function readEnvelope(plain) {
  const bytes = new Uint8Array(plain);
  if (bytes.length < RELAY_HEADER || bytes[0] !== 0x44 || bytes[1] !== 0x52 || bytes[2] !== NETWORK_VERSION || bytes[40] > 1) return null;
  const kind = bytes[3], id = (start) => Array.from(bytes.subarray(start, start + 16), (byte) => byte.toString(16).padStart(2, '0')).join('');
  if (kind < 1 || kind > 6) return null;
  return { kind: kind >= 5 ? 'DATA' : Object.keys(KINDS).find((key) => KINDS[key] === kind), from: id(4), token: id(20),
    sequence: new DataView(plain).getUint32(36), channel: bytes[40] ? 'realtime' : 'control',
    ...(kind === 6 ? { message: bytes.slice(RELAY_HEADER).buffer } : kind === 5 ? { message: JSON.parse(decoder.decode(bytes.subarray(RELAY_HEADER))) } : {}) };
}

class RelayConnection {
  constructor(endpoint, peer, channel, token, remote) {
    Object.assign(this, { endpoint, peer, token, remote, transport: endpoint.transport });
    this.metadata = { version: NETWORK_VERSION, channel }; this.open = false; this.closed = false;
    this.listeners = new Map(); this.sequence = 0; this.received = 0;
    this.queue = []; this.sending = false;
  }
  on(event, handler) {
    const handlers = this.listeners.get(event) ?? [];
    handlers.push(handler); this.listeners.set(event, handlers); return this;
  }
  emit(event, value) { for (const handler of this.listeners.get(event) ?? []) handler(value); }
  activate() { if (!this.closed && !this.open) { this.open = true; this.emit('open'); } }
  send(message) {
    if (!this.open || this.closed) throw new Error('Relay channel is closed');
    if (this.metadata.channel === 'realtime') this.queue.length = 0;
    if (this.queue.length >= 64) { this.close(); return; }
    this.queue.push(message); void this.flush();
  }
  async flush() {
    if (this.sending) return;
    this.sending = true;
    try {
      while (this.open && this.queue.length) {
        const message = this.queue.shift();
        // Never accumulate obsolete snapshots behind a congested TCP socket.
        if (this.metadata.channel === 'realtime' && this.endpoint.client.stream?.writableLength > 65536) continue;
        await this.endpoint.send(this, 'DATA', message);
      }
    } catch { this.close(false); }
    finally { this.sending = false; }
  }
  close(notify = true) {
    if (this.closed) return;
    if (notify && this.open) void this.endpoint.send(this, 'CLOSE').catch(() => {});
    this.closed = true; this.open = false; this.queue.length = 0;
    this.endpoint.connections.delete(this.token); this.emit('close');
  }
}

export function createRoomRelay(code, { host = false, onConnection = () => {} } = {}, {
  connect = mqttConnect, brokers = RELAY_BROKERS,
} = {}) {
  const id = randomId(), endpoints = [];
  let closed = false, selected = null;
  const roomKey = globalThis.crypto.subtle.digest('SHA-256', encoder.encode(`dirtline-relay-v${NETWORK_VERSION}:${code}`)).then(async (digest) => ({
    topic: `dirtline/v${NETWORK_VERSION}/${Array.from(new Uint8Array(digest).slice(0, 16), (byte) => byte.toString(16).padStart(2, '0')).join('')}`,
    key: await globalThis.crypto.subtle.importKey('raw', digest, 'AES-GCM', false, ['encrypt', 'decrypt']),
  }));
  function stop(endpoint) {
    if (endpoint.closed) return;
    endpoint.closed = true;
    for (const connection of [...endpoint.connections.values()]) connection.close(false);
    endpoint.client?.end(true);
  }
  async function openEndpoint(url, index) {
    const { key, topic } = await roomKey;
    async function encode(packet) {
      const nonce = globalThis.crypto.getRandomValues(new Uint8Array(12));
      const ciphertext = new Uint8Array(await globalThis.crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, envelope(packet)));
      const payload = new Uint8Array(nonce.length + ciphertext.length); payload.set(nonce); payload.set(ciphertext, nonce.length);
      return payload;
    }
    // A broker will closes abandoned candidate links even if a device vanishes
    // before it can send LEAVE or finish its WebRTC/relay race.
    const will = host ? undefined : { topic: `${topic}/host`, payload: await encode({ kind: 'BYE', from: id }), qos: 1, retain: false };
    if (closed || (selected && selected !== `relay:${index}`)) return;
    const endpoint = { transport: `relay:${index}`, connections: new Map(), closed: false, pending: 0, incoming: Promise.resolve() };
    endpoints.push(endpoint);
    const inbox = `${topic}/${host ? 'host' : id}`;
    endpoint.client = connect(url, {
      clientId: `dl-${randomId().slice(0, 20)}`, protocolVersion: 4,
      clean: true, reconnectPeriod: 0, connectTimeout: 6000, keepalive: 20,
      queueQoSZero: false, resubscribe: false, ...(will ? { will } : {}),
    });
    endpoint.send = async (connection, kind, message) => {
      if (closed || endpoint.closed || !endpoint.client.connected) throw new Error('Relay unavailable');
      const packet = await encode({ kind, from: id, token: connection.token, channel: connection.metadata.channel,
        sequence: ++connection.sequence, ...(message === undefined ? {} : { message }) });
      if (closed || endpoint.closed) return;
      const destination = `${topic}/${host ? connection.remote : 'host'}`;
      const qos = connection.metadata.channel === 'realtime' && kind === 'DATA' ? 0 : 1;
      await new Promise((resolve, reject) => endpoint.client.publish(destination, packet, { qos, retain: false }, (error) => error ? reject(error) : resolve()));
    };
    async function receive(payload) {
      if (closed || endpoint.closed) return;
      const plain = await globalThis.crypto.subtle.decrypt({ name: 'AES-GCM', iv: payload.subarray(0, 12) }, key, payload.subarray(12));
      if (closed || endpoint.closed) return;
      const packet = readEnvelope(plain);
      if (!packet || packet.from === id) return;
      if (host && packet.kind === 'BYE') {
        for (const connection of [...endpoint.connections.values()]) if (connection.remote === packet.from) connection.close(false);
        return;
      }
      if (!CHANNELS.includes(packet.channel) || !/^[a-f0-9]{32}$/.test(packet.token)
        || !Number.isSafeInteger(packet.sequence) || packet.sequence < 1) return;
      let connection = endpoint.connections.get(packet.token);
      if (host && packet.kind === 'OPEN') {
        if (!connection) {
          if (endpoint.connections.size >= (MAX_PLAYERS + 5) * 2) return;
          connection = new RelayConnection(endpoint, `relay-${packet.from}`, packet.channel, packet.token, packet.from);
          endpoint.connections.set(packet.token, connection); onConnection(connection);
        }
        if (connection.closed || connection.remote !== packet.from) return;
        await endpoint.send(connection, 'ACCEPT'); connection.activate(); return;
      }
      if (!connection || connection.closed || connection.metadata.channel !== packet.channel) return;
      if (!host && packet.kind === 'ACCEPT' && !connection.open) {
        connection.remote = packet.from; connection.activate(); return;
      }
      if (!connection.open || packet.from !== connection.remote || packet.sequence <= connection.received) return;
      connection.received = packet.sequence;
      if (packet.kind === 'CLOSE') connection.close(false);
      else if (packet.kind === 'DATA') connection.emit('data', packet.message);
    }
    endpoint.client.on('connect', () => {
      endpoint.client.subscribe(inbox, { qos: 1 }, (error, grants) => {
        if (closed || endpoint.closed) return;
        if (error || !grants?.length || grants.some((grant) => grant.qos >= 128)) { stop(endpoint); return; }
        if (!host) for (const channel of CHANNELS) {
          const connection = new RelayConnection(endpoint, `${ROOM_PREFIX}${code}`, channel, randomId(), null);
          endpoint.connections.set(connection.token, connection); onConnection(connection);
          if (!connection.closed) void endpoint.send(connection, 'OPEN').catch(() => connection.close(false));
        }
      });
    });
    endpoint.client.on('message', (receivedTopic, payload) => {
      if (receivedTopic !== inbox || payload.length < 29 || payload.length > 65536 || endpoint.pending >= 64) return;
      endpoint.pending++;
      endpoint.incoming = endpoint.incoming.then(() => receive(payload)).catch(() => {}).finally(() => { endpoint.pending--; });
    });
    endpoint.client.on('error', () => stop(endpoint));
    endpoint.client.on('close', () => stop(endpoint));
  }
  for (const [index, url] of brokers.entries()) void openEndpoint(url, index).catch(() => {});
  return {
    retain(transport) {
      selected = transport;
      for (const endpoint of endpoints) if (endpoint.transport !== transport) stop(endpoint);
    },
    close() { if (closed) return; closed = true; for (const endpoint of endpoints) stop(endpoint); },
  };
}
