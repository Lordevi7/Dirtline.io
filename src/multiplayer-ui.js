import { element, formatTime } from './hud.js';
import { normalizeRoomCode } from './multiplayer.js';
import { createMultiplayerSession } from './multiplayer-session.js';
import { DEFAULT_MAP_INDICES } from './multiplayer-rules.js';
import { circuitArtwork } from './circuit-art.js';

export function createMultiplayerUI(Peer, hooks) {
  const screen = element('multiplayer-screen');
  const panels = ['home', 'host', 'join', 'map', 'wait', 'lost'].map((name) => element(`multiplayer-${name}`));
  let panel = 'closed', bannerUntil = 0;
  const banners = [];
  function show(name) {
    panel = name; screen.hidden = name === 'closed';
    for (const section of panels) section.hidden = section.id !== `multiplayer-${name}`;
    element('garage').inert = name !== 'closed';
    element('race-hud').inert = name !== 'closed';
    if (name !== 'closed') hooks.clearInput();
  }
  function roster(players) {
    for (const list of [element('lobby-roster'), element('mp-client-roster')]) {
      const seats = Array.from({ length: 10 }, (_, index) => players.find((player) => player.slot === index + 1 && player.connected)
        ?? { slot: index + 1, empty: true });
      list.replaceChildren(...seats.map((player) => {
        const row = document.createElement('li');
        const seat = document.createElement('b'); seat.textContent = String(player.slot).padStart(2, '0');
        row.append(seat, document.createTextNode(player.empty ? 'Open grid spot' : `Player ${player.slot}`));
        row.className = player.empty ? 'empty' : player.slot === session.slot ? 'you' : '';
        const badge = document.createElement('span');
        badge.textContent = player.empty ? 'OPEN' : player.slot === 1 ? 'HOST' : player.ready ? 'READY' : 'CONNECTING';
        row.append(badge); return row;
      }));
    }
    const count = players.filter((player) => player.connected).length;
    element('lobby-count').textContent = `${count} / 10`;
    element('lobby-start').disabled = session.role !== 'host' || session.phase !== 'lobby' || players.some((player) => player.connected && !player.ready);
    element('host-status').textContent = count === 10 ? 'Lobby is full (10/10)' : 'Room ready. Invite friends, then start map voting.';
  }
  function results() {
    const race = session.race;
    if (!race) return;
    const ranked = [...race.cars].sort((a, b) => (a.finishRank ?? Infinity) - (b.finishRank ?? Infinity) || a.driver.slot - b.driver.slot);
    const rows = ranked.map((car) => {
      const row = document.createElement('li');
      const name = document.createElement('strong'), time = document.createElement('time');
      name.textContent = `Player ${car.driver.slot}`;
      const result = race.results.find((item) => item.slot === car.driver.slot);
      time.textContent = result?.status === 'disconnected' ? 'Disconnected' : result ? `${formatTime(result.time)}${result.status === 'forfeit-win' ? ' · Win by disconnect' : ''}` : 'Racing';
      row.append(name, time); return row;
    });
    element('mp-race-results').replaceChildren(...rows);
    element('mp-result-standings').replaceChildren(...rows.map((row) => row.cloneNode(true)));
    element('mp-race-standings').hidden = session.phase !== 'racing';
    element('mp-live-results').hidden = session.phase !== 'ended';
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
  const session = createMultiplayerSession(Peer, {
    ...hooks,
    onPhase(phase) {
      if (phase === 'idle') { resetPanels(); show('closed'); element('mp-race-banner').hidden = true; banners.length = 0; bannerUntil = 0; }
      else if (phase === 'voting') {
        resetPanels(); show('map'); element('map-countdown').textContent = '10';
        banners.length = 0; bannerUntil = 0; element('mp-race-banner').hidden = true;
      }
      else if (phase === 'loading') {
        resetPanels(); show('wait'); element('multiplayer-wait-title').textContent = 'GETTING READY';
        element('multiplayer-wait-copy').textContent = 'Loading the starting grid. Waiting for every driver to be ready…';
      } else if (phase === 'racing') { show('closed'); results(); }
      else if (phase === 'ended') {
        show('wait'); element('multiplayer-wait-title').textContent = 'RACE COMPLETE';
        element('multiplayer-wait-copy').textContent = 'All drivers have finished or disconnected. Redo Race starts another map vote in this room.';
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
      element('multiplayer-wait-copy').textContent = `You are Player ${slot}. When the host starts, everyone gets 10 seconds to vote for a map.`;
      element('mp-client-lobby-roster').hidden = false;
    },
    onRoster: roster,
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
    onLeave() { hooks.onLeave(); },
  });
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
    resetPanels(); show('host'); element('room-code').textContent = '…'; element('lobby-roster').replaceChildren();
    element('copy-room-code').disabled = true;
    element('lobby-start').disabled = true; element('host-status').textContent = 'Creating room…'; session.host();
  });
  element('join-friend').addEventListener('click', () => { show('join'); element('join-room-code').value = ''; element('join-status').textContent = ''; element('join-room-code').focus(); });
  element('join-room-code').addEventListener('input', (event) => { event.currentTarget.value = normalizeRoomCode(event.currentTarget.value); });
  element('join-room-form').addEventListener('submit', (event) => { event.preventDefault(); session.join(element('join-room-code').value); });
  element('lobby-start').addEventListener('click', () => session.beginVoting());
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
    render: (timestamp) => session.render(timestamp),
    setActive: (active) => session.setActive(active), offline: () => session.offline(),
  };
}
