import { joinRoom } from 'trystero';
import { PLATFORM } from './platform.js';
import { TRYSTERO_APP_ID } from './network.js';
import { compatibleBuild, normalizeLoadout } from './multiplayer-build.js';
export const DIRECTORY_ROOM = 'car-game-public-directory-v1';
export function createMatchmaking({ join = joinRoom, now = () => Date.now(), schedule = setInterval, cancel = clearInterval, delay = setTimeout, cancelDelay = clearTimeout } = {}) {
  let room = null, heartbeat = null, timer = null, searchTimer = null, generation = 0, pendingResolve = null;
  const lobbies = new Map();
  function stop() {
    generation++; if (timer !== null) cancel(timer); if (searchTimer !== null) cancelDelay(searchTimer);
    timer = searchTimer = null; room?.leave()?.catch?.(() => {}); room = heartbeat = null; lobbies.clear();
    pendingResolve?.(null); pendingResolve = null;
  }
  function connect() {
    if (room) return;
    room = join({ appId: TRYSTERO_APP_ID, identity: 'none' }, DIRECTORY_ROOM);
    heartbeat = room.makeAction('lobby-heartbeat-v1');
    heartbeat.onMessage((data, { peerId }) => {
      if (!data || !/^[A-HJ-NP-Z2-9]{4,5}$/.test(data.roomCode) || data.state !== 'lobby' || data.maxPlayers !== 8
        || !Number.isInteger(data.playerCount) || data.playerCount < 1 || data.playerCount >= 8 || !normalizeLoadout(data.build)) return;
      lobbies.set(peerId, { ...data, seenAt: now() });
    });
    room.onPeerLeave(({ peerId }) => lobbies.delete(peerId));
  }
  return {
    stop,
    async find(build) {
      stop(); const ticket = generation;
      try {
        connect();
        await new Promise(resolve => { pendingResolve = resolve; searchTimer = delay(resolve, 1500); });
        pendingResolve = null; searchTimer = null;
        if (ticket !== generation) return { cancelled: true };
        const candidates = [...lobbies.values()].filter(l => now() - l.seenAt < 6000 && compatibleBuild(build, l.build));
        candidates.sort((a, b) => b.playerCount - a.playerCount || a.roomCode.localeCompare(b.roomCode));
        const found = candidates[0] ?? null; stop(); return found;
      } catch { stop(); return null; }
    },
    advertise(readLobby) {
      stop(); try { connect(); } catch { return; }
      const broadcast = () => {
        const lobby = readLobby();
        if (!lobby || lobby.playerCount >= 8 || lobby.state !== 'lobby') { stop(); return; }
        heartbeat.send({ ...lobby, portal: PLATFORM, maxPlayers: 8 }).catch(() => {});
      };
      room.onPeerJoin(broadcast); timer = schedule(broadcast, 2000); broadcast();
    },
  };
}
