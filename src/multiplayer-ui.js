import { element, formatTime } from './hud.js';
import { normalizeRoomCode } from './netRoom.js';
import { createMultiplayerSession } from './gameLoop.js';
import { DEFAULT_MAP_INDICES } from './multiplayer-rules.js';
import { circuitArtwork } from './circuit-art.js';
import { createMatchmaking } from './matchmaking.js';
import { PLATFORM } from './platform.js';
import { QUICK_CHAT } from './network.js';

export function createMultiplayerUI(hooks) {
  const screen = element('multiplayer-screen');
  const panels = ['home', 'host', 'join', 'map', 'wait', 'lost'].map((name) => element(`multiplayer-${name}`));
  let panel = 'closed', bannerUntil = 0;
  const banners = [];
  const discovery = createMatchmaking();
  let publicLobby = false, searchGeneration = 0, botTimer = null;
  function stopDiscovery() { searchGeneration++; discovery.stop(); clearTimeout(botTimer); botTimer = null; }
  function advertise() {
    if (!publicLobby || session.role !== 'host') return;
    discovery.advertise(() => session.phase === 'lobby' ? { roomCode: session.room.roomCode, hostName: hooks.identity().name,
      portal: PLATFORM, mapId: 0, playerCount: session.room.activeSlots.length, maxPlayers: 8, state: 'lobby', build: hooks.identity().loadout } : null);
  }
  function show(name) {
    panel = name; screen.hidden = name === 'closed';
    for (const section of panels) section.hidden = section.id !== `multiplayer-${name}`;
    element('garage').inert = name !== 'closed';
    element('race-hud').inert = name !== 'closed';
    if (name !== 'closed') hooks.clearInput();
    element('mp-quick-chat').hidden = !['host', 'wait', 'closed'].includes(name) || !['lobby', 'racing', 'ended'].includes(session?.phase);
  }
  function roster(players) {
    for (const list of [element('lobby-roster'), element('mp-client-roster')]) {
      const seats = Array.from({ length: 8 }, (_, index) => players.find((player) => player.slot === index + 1 && player.connected)
        ?? { slot: index + 1, empty: true });
      list.replaceChildren(...seats.map((player) => {
        const row = document.createElement('li');
        const seat = document.createElement('b'); seat.textContent = String(player.slot).padStart(2, '0');
        const tag = player.bot ? 'AI' : ({ crazygames: 'CG', poki: 'Poki', web: 'Web' }[player.portal] ?? 'Web');
        row.append(seat, document.createTextNode(player.empty ? 'Open grid spot' : `${player.name} [${tag}] · ${player.loadout?.body ?? 'stock'} · engine T${player.loadout?.equipped.engine ?? 0}`));
        row.className = player.empty ? 'empty' : player.slot === session.slot ? 'you' : '';
        const badge = document.createElement('span');
        badge.textContent = player.empty ? 'OPEN' : player.peerId === session.room.hostId ? 'HOST' : player.ready ? 'READY' : 'NOT READY';
        row.append(badge); return row;
      }));
    }
    const localReady = players.find(player => player.slot === session.slot)?.ready ?? false;
    for (const id of ['mp-host-ready', 'mp-guest-ready']) {
      element(id).textContent = localReady ? 'READY - CLICK TO UNREADY' : 'READY UP';
      element(id).setAttribute('aria-pressed', String(localReady));
      element(id).hidden = session.phase !== 'lobby';
    }
    const count = players.filter((player) => player.connected).length;
    element('lobby-count').textContent = `${count} / 8`;
    element('lobby-start').disabled = session.role !== 'host' || session.phase !== 'lobby' || players.some((player) => player.connected && !player.ready);
    element('host-status').textContent = count === 8 ? 'Lobby is full (8/8)' : 'Ready up, then vote. Upgrades must stay within two stages of the host.';
    element('mp-fill-bots').hidden = session.role !== 'host';
  }
  function results() {
    const race = session.race;
    if (!race) return;
    const ranked = [...race.cars].sort((a, b) => (a.finishRank ?? Infinity) - (b.finishRank ?? Infinity) || a.driver.slot - b.driver.slot);
    const rows = ranked.map((car) => {
      const row = document.createElement('li');
      const name = document.createElement('strong'), time = document.createElement('time');
      name.textContent = car.driver.name;
      const result = race.results.find((item) => item.slot === car.driver.slot);
      time.textContent = result?.status === 'disconnected' ? 'Disconnected' : result?.status === 'dnf' ? 'DNF' : result ? `${formatTime(result.time)}` : 'Racing';
      row.append(name, time); return row;
    });
    element('mp-race-results').replaceChildren(...rows);
    element('mp-result-standings').replaceChildren(...rows.map((row) => row.cloneNode(true)));
    element('mp-race-standings').hidden = session.phase !== 'racing';
    element('mp-live-results').hidden = session.phase !== 'ended';
    element('mp-quick-chat').hidden = !['lobby', 'racing', 'ended'].includes(session.phase);
  }
  function nextBanner(timestamp) {
    const banner = element('mp-race-banner');
    if (timestamp < bannerUntil) return;
    const message = banners.shift();
    banner.hidden = !message;
    if (message) { banner.textContent = message; bannerUntil = timestamp + 3600; }
  }
  function resetPanels() {
    element('mp-redo').hidden = true;
    element('mp-live-results').hidden = true;
    element('mp-race-standings').hidden = true;
    element('mp-client-lobby-roster').hidden = true;
  }
  const debugPanel = document.createElement('pre');
  debugPanel.id = 'mp-debug'; debugPanel.className = 'mp-debug'; debugPanel.hidden = true;
  document.body.append(debugPanel);
  window.addEventListener('keydown', event => {
    if (event.code === 'F3') { event.preventDefault(); if (!event.repeat) session.toggleDebug(); }
  });
  const session = createMultiplayerSession({
    ...hooks,
    onPhase(phase) {
      if (phase === 'lobby') {
        resetPanels();
        if (session.role === 'host') show('host');
        else {
          show('wait'); element('mp-client-lobby-roster').hidden = false;
          element('multiplayer-wait-title').textContent = 'WAITING IN LOBBY';
          element('multiplayer-wait-copy').textContent = 'Ready up when you are set. The host starts the circuit vote.';
        }
        roster(session.room.roster);
        advertise();
        if (publicLobby && session.role === 'host' && element('mp-auto-bots').checked) {
          clearTimeout(botTimer); botTimer = setTimeout(() => { if (session.phase === 'lobby' && session.room.activeSlots.length === 1) session.fillBots(); }, 12000);
        }
      }
      else if (phase === 'idle') { resetPanels(); show('closed'); element('mp-race-banner').hidden = true; banners.length = 0; bannerUntil = 0; }
      else if (phase === 'voting') {
        discovery.stop(); clearTimeout(botTimer);
        resetPanels(); show('map'); element('map-countdown').textContent = '10';
        banners.length = 0; bannerUntil = 0; element('mp-race-banner').hidden = true;
      }
      else if (phase === 'loading') {
        resetPanels(); show('wait'); element('multiplayer-wait-title').textContent = 'GETTING READY';
        element('multiplayer-wait-copy').textContent = 'Loading the starting grid. Waiting for every driver to be ready…';
      } else if (phase === 'racing') { show('closed'); results(); }
      else if (phase === 'ended') {
        show('wait'); element('multiplayer-wait-title').textContent = 'RACE COMPLETE';
        element('multiplayer-wait-copy').textContent = 'All drivers have finished or disconnected. Redo Race returns everyone to this lobby to ready up again.';
        element('mp-redo').hidden = session.roomGone; element('mp-redo').disabled = false;
        element('mp-client-lobby-roster').hidden = true; results();
      } else if (phase === 'lost') { resetPanels(); show('lost'); }
      hooks.onPhase?.(phase);
    },
    onHostOpen(code) {
      element('room-code').textContent = code; element('copy-room-code').disabled = false;
      show('host'); roster(session.room.roster);
    },
    onWelcome({ slot }) {
      resetPanels(); show('wait'); element('multiplayer-wait-title').textContent = 'CONNECTED! WAITING IN LOBBY…';
      element('multiplayer-wait-copy').textContent = `You are Player ${slot}. Toggle Ready below. When everyone is ready, the host can start a map vote.`;
      element('mp-client-lobby-roster').hidden = false;
    },
    onRoster(players) { roster(players); if (publicLobby && session.role === 'host' && session.phase === 'lobby') advertise(); },
    onMigration() { if (session.phase === 'lobby') { show(session.role === 'host' ? 'host' : 'wait'); advertise(); } banners.push('Host migrated. The race continues.'); },
    onChat(p, text) { if (p) { banners.push(`${p.name}: ${text}`); nextBanner(performance.now()); } },
    onWrongWay(value) { element('mp-wrong-way').hidden = !value; },
    onFinishCountdown(seconds) { const el = element('mp-finish-countdown'); el.hidden = seconds === null; if (seconds !== null) el.textContent = `FINISH IN ${seconds}s`; },
    onStatus(message) { element(panel === 'host' ? 'host-status' : 'join-status').textContent = message; },
    onVotes(state) {
      element('map-countdown').textContent = String(state.seconds);
      for (const button of element('mp-course-select').children) {
        const course = Number(button.dataset.course);
        const count = state.slots.filter((slot) => state.votes[slot] === course).length;
        button.setAttribute('aria-pressed', String(state.votes[session.slot] === course));
        button.querySelector('.mp-votes').textContent = `${count} ${count === 1 ? 'vote' : 'votes'}`;
      }
    },
    onBanner(message) {
      if (message.includes('lost connection')) { banners.unshift(message); bannerUntil = 0; }
      else banners.push(message);
      nextBanner(performance.now());
    },
    onResults: results,
    onLost(message) { element('mp-lost-copy').textContent = message; hooks.onLost?.(); },
    onClosedRoom(message) { element('multiplayer-wait-copy').textContent = message; },
    onDebug(metrics) {
      debugPanel.hidden = metrics === null;
      if (metrics) {
        const ages = Object.entries(metrics.packetAges).map(([slot, age]) => 'P' + slot + ': ' + (age === null ? 'waiting' : Math.round(age) + ' ms')).join(' | ');
        debugPanel.textContent = 'MULTIPLAYER | F3\nPeers: ' + metrics.peerCount + ' | Send: ' + metrics.sendRate.toFixed(1) + ' Hz / 25 Hz active\nLast packet: ' + (ages || 'no remote car') + '\nDropped sends: ' + metrics.droppedRealtime;
      }
    },
    onLeave() { stopDiscovery(); element('mp-wrong-way').hidden = true; element('mp-finish-countdown').hidden = true; debugPanel.hidden = true; hooks.onLeave(); },
  }, { identity: hooks.identity });
  for (const index of DEFAULT_MAP_INDICES) {
    const track = hooks.tracks[index];
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'mp-course'; button.dataset.course = index;
    button.setAttribute('aria-pressed', 'false');
    const name = document.createElement('strong'), detail = document.createElement('small'), count = document.createElement('b');
    name.textContent = track.course.name; detail.textContent = `${(track.length / 1000).toFixed(2)} km · ${track.weather.name}`;
    count.className = 'mp-votes'; count.textContent = '0 votes';
    button.innerHTML = circuitArtwork(track);
    button.append(name, detail, count); button.addEventListener('click', () => session.vote(index));
    element('mp-course-select').append(button);
  }
  element('multiplayer-open').addEventListener('click', () => { resetPanels(); show('home'); });
  for (const id of ['multiplayer-close', 'mp-exit', 'mp-lost-return', 'mp-race-exit']) element(id).addEventListener('click', () => session.leave());
  element('invite-friend').addEventListener('click', () => {
    stopDiscovery(); publicLobby = false;
    resetPanels(); show('host'); element('room-code').textContent = '…'; element('lobby-roster').replaceChildren();
    element('copy-room-code').disabled = true;
    element('lobby-start').disabled = true; element('host-status').textContent = 'Creating room…'; session.host();
  });
  element('join-friend').addEventListener('click', () => { stopDiscovery(); publicLobby = false; show('join'); element('join-room-code').value = ''; element('join-status').textContent = ''; element('join-room-code').focus(); });
  element('join-room-code').addEventListener('input', (event) => { event.currentTarget.value = normalizeRoomCode(event.currentTarget.value); });
  element('join-room-form').addEventListener('submit', (event) => { event.preventDefault(); session.join(element('join-room-code').value); });
  for (const id of ['mp-host-ready', 'mp-guest-ready']) element(id).addEventListener('click', () => {
    const ready = session.room.roster.find(player => player.slot === session.slot)?.ready;
    session.setReady(!ready);
  });
  element('lobby-start').addEventListener('click', () => session.beginVoting());
  element('mp-fill-bots').addEventListener('click', () => session.fillBots());
  element('mp-bot-offline').addEventListener('click', () => { stopDiscovery(); session.leave(); hooks.startBots(); });
  element('quick-play').addEventListener('click', async () => {
    stopDiscovery(); const ticket = searchGeneration; publicLobby = true;
    resetPanels(); show('join'); element('join-status').textContent = 'Finding a race with similar upgrades…';
    const lobby = await discovery.find(hooks.identity().loadout);
    if (ticket !== searchGeneration || lobby?.cancelled) return;
    if (lobby) session.join(lobby.roomCode); else session.host();
  });
  const emotes = element('mp-quick-chat');
  for (const text of QUICK_CHAT) { const button = document.createElement('button'); button.type = 'button'; button.textContent = text; button.onclick = () => session.chat(text); emotes.append(button); }
  element('mp-redo').addEventListener('click', () => { session.redo(); });
  element('copy-room-code').addEventListener('click', async () => {
    const code = session.room.roomCode;
    if (!code) return;
    let copied = false;
    try { await navigator.clipboard.writeText(code); copied = true; } catch { /* local file fallback */ }
    if (!copied) {
      const field = document.createElement('textarea'); field.value = code; field.style.position = 'fixed'; field.style.opacity = '0';
      screen.append(field); field.select(); try { copied = document.execCommand('copy'); } catch { /* code remains readable */ } field.remove();
    }
    element('copy-room-code').textContent = copied ? 'COPIED!' : 'SELECT CODE';
    if (!copied) { const range = document.createRange(); range.selectNodeContents(element('room-code')); getSelection().removeAllRanges(); getSelection().addRange(range); }
    setTimeout(() => { element('copy-room-code').textContent = 'COPY'; }, 1600);
  });
  return {
    session,
    tick(dt, timestamp) { session.tick(dt, timestamp); nextBanner(timestamp); },
    render: () => session.render(),
    setActive: (active) => session.setActive(active), offline: () => session.offline(),
  };
}
