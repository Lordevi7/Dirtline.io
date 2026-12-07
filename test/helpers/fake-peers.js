class Emitter {
  listeners = new Map();
  on(name, fn) { this.listeners.set(name, [...(this.listeners.get(name) ?? []), fn]); return this; }
  emit(name, value) { for (const fn of this.listeners.get(name) ?? []) fn(value); }
}

// In-memory signalling/data delivery, with independently droppable datagrams.
// The production room/session code is used unchanged by these integration tests.
export function fakePeerNetwork({ deferConnections = false } = {}) {
  const pending = [], peers = new Map(), blocked = new Set(), blockedOutbound = new Set();
  const deferredConnections = [];
  let sequence = 0;
  class Connection extends Emitter {
    open = false; closed = false; sent = []; other = null;
    constructor(owner, peer, options) { super(); Object.assign(this, { owner, peer, options, metadata: options.metadata, reliable: options.reliable }); }
    send(message) {
      this.sent.push(structuredClone(message));
      if (blocked.has(this.owner) || blocked.has(this.peer) || blockedOutbound.has(this.owner)) return;
      pending.push(() => { if (this.open && this.other?.open) this.other.emit('data', structuredClone(message)); });
    }
    close() {
      this.closed = true;
      if (!this.open) return;
      this.open = false; this.emit('close');
      pending.push(() => { if (this.other?.open) { this.other.open = false; this.other.emit('close'); } });
    }
  }
  class Peer extends Emitter {
    destroyed = false; connections = [];
    constructor(id = `friend-${++sequence}`, options = {}) {
      super(); this.id = id; this.options = options;
      if (peers.has(id)) pending.push(() => this.emit('error', { type: 'unavailable-id' }));
      else { peers.set(id, this); pending.push(() => this.emit('open', id)); }
    }
    connect(id, options) {
      const local = new Connection(this.id, id, options); this.connections.push(local);
      const target = peers.get(id);
      if (!target) pending.push(() => this.emit('error', { type: 'peer-unavailable' }));
      else {
        const remote = new Connection(id, this.id, options); target.connections.push(remote);
        local.other = remote; remote.other = local;
        pending.push(() => {
          target.emit('connection', remote);
          const open = () => {
            if (local.closed || remote.closed) return;
            local.open = remote.open = true; remote.emit('open'); local.emit('open');
          };
          if (deferConnections) deferredConnections.push({ channel: options.metadata.channel, open });
          else open();
        });
      }
      return local;
    }
    destroy() { this.destroyed = true; if (peers.get(this.id) === this) peers.delete(this.id); for (const connection of this.connections) connection.close(); this.emit('close'); }
    reconnect() {}
  }
  return {
    Peer, peers, blocked, blockedOutbound,
    openConnections(channel) {
      for (let index = deferredConnections.length - 1; index >= 0; index--) {
        if (!channel || deferredConnections[index].channel === channel) pending.push(deferredConnections.splice(index, 1)[0].open);
      }
    },
    flush() { let guard = 0; while (pending.length) { if (++guard > 20000) throw Error('Infinite message loop'); pending.shift()(); } },
  };
}
