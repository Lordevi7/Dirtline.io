import { fakePeerNetwork } from './fake-peers.js';
import { NETWORK_VERSION, ROOM_PREFIX } from '../../src/multiplayer-rules.js';

export function fakeRelayNetwork() {
  const network = fakePeerNetwork();
  const sessions = [];
  function relayFactory(code, { host, onConnection }) {
    const peer = new network.Peer(host ? `${ROOM_PREFIX}${code}` : undefined);
    const session = { peer, host, closed: false, retained: null };
    sessions.push(session);
    function bind(connection) { connection.transport = 'relay:0'; onConnection(connection); }
    peer.on('connection', bind);
    peer.on('open', () => {
      if (session.closed || host) return;
      for (const channel of ['control', 'realtime']) bind(peer.connect(`${ROOM_PREFIX}${code}`, { metadata: { version: NETWORK_VERSION, channel } }));
    });
    return {
      retain(transport) { session.retained = transport; },
      close() { session.closed = true; peer.destroy(); },
    };
  }
  return { ...network, sessions, relayFactory };
}
