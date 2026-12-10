export function fakeTrystero() {
  const rooms = new Map(); let counter = 0;
  const later = fn => queueMicrotask(fn);
  function join(config, roomId) {
    const universe = `${config.appId}/${roomId}`;
    if (!rooms.has(universe)) rooms.set(universe, new Map());
    const group = rooms.get(universe), id = `peer${String(++counter).padStart(3, '0')}`;
    const actions = new Map(), channels = new Map();
    const listeners = { join: null, leave: null, error: null };
    const node = { id, actions, channels, listeners, room: null };
    const room = {
      ready: Promise.resolve(),
      async getSelf() { return { peerId: id, userId: id }; },
      makeAction(name) {
        const action = { handler: null, onMessage(fn) { action.handler = fn; },
          async send(message, options) {
            for (const other of group.values()) if (other !== node && (!options?.target || other.id === options.target)) {
              const copy = structuredClone(message); later(() => other.actions.get(name)?.handler?.(copy, { peerId: id, userId: id }));
            }
          },
        }; actions.set(name, action); return action;
      },
      getPeers() {
        return Object.fromEntries([...group.values()].filter(n => n !== node).map(other => [other.id, { connection: {
          createDataChannel(label, options) {
            const key = `${other.id}/${options.id}`;
            const channel = { label, ...options, readyState: 'open', bufferedAmount: 0,
              close() { channel.readyState = 'closed'; channel.onclose?.(); },
              send(packet) { const copy = packet.slice(0); later(() => other.channels.get(`${id}/${options.id}`)?.onmessage?.({ data: copy })); },
            }; channels.set(key, channel); return channel;
          },
        } }]));
      },
      onPeerJoin(fn) { listeners.join = fn; for (const other of group.values()) if (other !== node) later(() => fn({ peerId: other.id })); },
      onPeerLeave(fn) { listeners.leave = fn; }, onError(fn) { listeners.error = fn; },
      async leave() { group.delete(id); for (const other of group.values()) later(() => other.listeners.leave?.({ peerId: id })); },
    }; node.room = room; group.set(id, node);
    for (const other of group.values()) if (other !== node) later(() => other.listeners.join?.({ peerId: id }));
    return room;
  }
  return { join, rooms };
}
export async function until(check, message = 'condition not met') {
  const deadline = Date.now() + 3000;
  while (!check()) { if (Date.now() > deadline) throw new Error(message); await new Promise(resolve => setTimeout(resolve, 5)); }
}
