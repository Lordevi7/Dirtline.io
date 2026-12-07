import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';
import { createRoomRelay } from '../src/multiplayer-relay.js';

function brokerNetwork() {
  const clients = [], packets = [];
  function connect(url, options) {
    const client = new EventEmitter();
    Object.assign(client, { url, connected: false, topics: new Set(), stream: { writableLength: 0 } });
    client.subscribe = (topic, options, callback) => {
      client.topics.add(topic); queueMicrotask(() => callback(null, [{ topic, qos: options.qos }]));
    };
    client.publish = (topic, payload, options, callback) => {
      packets.push({ topic, payload: Uint8Array.from(payload), options });
      queueMicrotask(() => {
        for (const target of clients) if (target.connected && target.url === url && target.topics.has(topic)) target.emit('message', topic, payload);
        callback?.();
      });
    };
    client.end = () => {
      if (!client.connected) return;
      client.connected = false; client.emit('close');
      if (options.will) queueMicrotask(() => {
        for (const target of clients) if (target.connected && target.url === url && target.topics.has(options.will.topic)) {
          target.emit('message', options.will.topic, options.will.payload);
        }
      });
    };
    clients.push(client); queueMicrotask(() => { client.connected = true; client.emit('connect'); });
    return client;
  }
  return { connect, clients, packets };
}
async function until(condition) {
  for (let index = 0; index < 200; index++) { if (condition()) return; await delay(5); }
  assert.fail('Relay did not reach the expected state');
}

test('relay encrypts both channels, drops replayed/bad packets, and closes cleanly', async () => {
  const broker = brokerNetwork(), hostChannels = [], clientChannels = [], messages = [];
  const options = { connect: broker.connect, brokers: ['wss://test.example/mqtt'] };
  const host = createRoomRelay('AAAAA', { host: true, onConnection: (connection) => {
    hostChannels.push(connection); connection.on('data', (message) => messages.push(message));
  } }, options);
  const client = createRoomRelay('AAAAA', { onConnection: (connection) => clientChannels.push(connection) }, options);
  try {
    await until(() => clientChannels.length === 2 && clientChannels.every((connection) => connection.open));
    clientChannels.find((connection) => connection.metadata.channel === 'control').send({ type: 'VOTE', course: 3 });
    clientChannels.find((connection) => connection.metadata.channel === 'realtime').send({ type: 'INPUT', sequence: 1 });
    await until(() => messages.length === 2);
    assert.ok(messages.some((message) => message.type === 'VOTE'));
    assert.ok(messages.some((message) => message.type === 'INPUT'));
    assert.ok(broker.packets.every((packet) => !new TextDecoder().decode(packet.payload).includes('VOTE')));
    assert.ok(broker.packets.some((packet) => packet.options.qos === 0));
    assert.ok(broker.packets.every((packet) => packet.options.retain === false));
    const last = broker.packets.at(-1);
    for (const target of broker.clients) if (target.topics.has(last.topic)) {
      target.emit('message', last.topic, last.payload);
      target.emit('message', last.topic, new Uint8Array(100));
    }
    await delay(20); assert.equal(messages.length, 2);
    client.close(); await until(() => clientChannels.every((connection) => connection.closed));
    await until(() => hostChannels.every((connection) => connection.closed));
    host.close(); assert.ok(hostChannels.every((connection) => connection.closed));
    assert.ok(broker.clients.every((connection) => !connection.connected));
  } finally { host.close(); client.close(); }
});

test('rooms stay isolated and selecting a broker closes the other attempts', async () => {
  const broker = brokerNetwork(), hostChannels = [], clientChannels = [], otherChannels = [];
  const options = { connect: broker.connect, brokers: ['wss://first.example/mqtt', 'wss://second.example/mqtt'] };
  const host = createRoomRelay('AAAAA', { host: true, onConnection: (connection) => hostChannels.push(connection) }, options);
  const client = createRoomRelay('AAAAA', { onConnection: (connection) => clientChannels.push(connection) }, options);
  const other = createRoomRelay('BBBBB', { host: true, onConnection: (connection) => otherChannels.push(connection) }, options);
  try {
    await until(() => clientChannels.length === 4 && clientChannels.every((connection) => connection.open));
    assert.equal(hostChannels.length, 4); assert.equal(otherChannels.length, 0);
    client.retain('relay:1');
    assert.ok(clientChannels.filter((connection) => connection.transport === 'relay:0').every((connection) => connection.closed));
    assert.ok(clientChannels.filter((connection) => connection.transport === 'relay:1').every((connection) => connection.open));
    await until(() => hostChannels.filter((connection) => connection.transport === 'relay:0').every((connection) => connection.closed));
  } finally { host.close(); client.close(); other.close(); }
});

test('relay transports binary race packets without JSON expansion', async () => {
  const broker = brokerNetwork(), channels = [];
  const options = { connect: broker.connect, brokers: ['wss://binary.example/mqtt'] };
  const bytes = Uint8Array.from({ length: 974 }, (_, index) => index % 256);
  let received;
  const host = createRoomRelay('CCCCC', { host: true, onConnection: (connection) => connection.on('data', (message) => { received = message; }) }, options);
  const client = createRoomRelay('CCCCC', { onConnection: (connection) => channels.push(connection) }, options);
  try {
    await until(() => channels.length === 2 && channels.every((connection) => connection.open));
    channels.find((connection) => connection.metadata.channel === 'realtime').send(bytes.buffer);
    await until(() => received !== undefined);
    assert.ok(received instanceof ArrayBuffer); assert.deepEqual(new Uint8Array(received), bytes);
    // Fixed 41-byte routing header, 12-byte nonce, 16-byte GCM tag.
    assert.equal(broker.packets.at(-1).payload.byteLength, bytes.length + 69);
  } finally { host.close(); client.close(); }
});
