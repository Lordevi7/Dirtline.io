import { clamp, TAU } from './math.js';
import { EVENTS, formatCredits, KMPH, PEAK_SPEED, STARS, timeGoal } from './profile.js';
import { standings } from './race.js';
import { SURFACES } from './track.js';
import { circuitArtwork, circuitDiagram } from './circuit-art.js';
import { setCircuitPhoto } from './race-photos.js';
import { careerBranch } from './career-branches.js';

export const element = (id) => document.getElementById(id);
const svgNamespace = 'http://www.w3.org/2000/svg';

export function formatTime(seconds) {
  const millis = Math.floor(seconds * 1000 + 0.000001);
  return `${Math.floor(millis / 60000)}:${String(Math.floor(millis / 1000) % 60).padStart(2, '0')}.${String(millis % 1000).padStart(3, '0')}`;
}

export const formatGoal = (seconds) => formatTime(seconds).split('.')[0];

function mapLayout(samples, width, height, padding) {
  const xs = samples.map(({ x }) => x);
  const zs = samples.map(({ z }) => z);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const [z0, z1] = [Math.min(...zs), Math.max(...zs)];
  const scale = Math.min((width - 2 * padding) / (x1 - x0), (height - 2 * padding) / (z1 - z0));
  return (x, z) => [width / 2 + (x - (x0 + x1) / 2) * scale, height / 2 + (z - (z0 + z1) / 2) * scale];
}

function courseButtons(tracks, onSelect) {
  return tracks.map((track, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'track-card';
    button.innerHTML = `${circuitDiagram(track)}<span class="track-index">${String(index + 1).padStart(2, '0')}<b class="track-check" aria-hidden="true">✓</b></span>
      <strong>${track.course.name}</strong><small>${(track.length / 1000).toFixed(2)} KM <i></i> ${track.weather.name}</small>`;
    button.title = track.course.subtitle;
    button.addEventListener('click', () => onSelect(index));
    element('course-select').append(button);
    return button;
  });
}

function makeMinimap() {
  const canvas = element('minimap');
  const ctx = canvas.getContext('2d');
  const backing = document.createElement('canvas');
  const base = backing.getContext('2d');
  const { width, height } = canvas;
  const desktop = matchMedia('(min-width: 900px) and (hover: hover) and (pointer: fine)');
  const surfaceColors = { mud: '#ae785e', dirt: '#cfa078', snow: '#e2edf2', ice: '#8ac6ec', wet: '#6594ad' };
  let track;
  let race;
  let project;
  let finishDistance;

  function stroke(color, weight) {
    base.strokeStyle = color;
    base.lineWidth = weight;
    base.stroke();
  }

  function finishStripe(x, y, angle, cell, across) {
    base.save();
    base.translate(x, y);
    base.rotate(angle);
    base.fillStyle = '#101725';
    base.fillRect(-cell - 1, -cell * across / 2 - 1, cell * 2 + 2, cell * across + 2);
    base.fillStyle = '#fff';
    for (let i = 0; i < across; i++) base.fillRect((i % 2 - 1) * cell, (i - across / 2) * cell, cell, cell);
    base.restore();
  }

  function traceSection(route, since, until) {
    base.beginPath();
    const first = Math.floor(since * route.samples.length);
    const last = Math.min(route.samples.length - 1, Math.ceil(until * route.samples.length));
    for (let i = first; i < last; i += 4) {
      const p = route.samples[i];
      base.lineTo(...project(p.x, p.z));
    }
    const end = route.samples[last];
    base.lineTo(...project(end.x, end.z));
  }

  function drawCircuit() {
    project = mapLayout(track.samples, width, height, desktop.matches ? 19 : 20);
    traceSection(track, 0, 1);
    base.closePath();
    stroke('#091120', desktop.matches ? 14 : 13);
    stroke(desktop.matches ? '#bdccda' : '#8b9da0', 6.5);
    for (const sector of track.course.sectors) {
      traceSection(track, sector.since, sector.until);
      stroke(surfaceColors[sector.surface], 6.5);
    }
    const start = track.sample(0);
    if (desktop.matches) {
      finishStripe(...project(start.x, start.z), Math.atan2(start.tz, start.tx), 4, 5);
    } else {
      const left = track.sample(0, -11.2), right = track.sample(0, 11.2);
      base.beginPath();
      base.moveTo(...project(left.x, left.z));
      base.lineTo(...project(right.x, right.z));
      stroke('#f0efd9', 3.2);
    }
  }

  function drawStrip() {
    project = (x, z) => [20 + (x - track.start) / (track.end - track.start) * (width - 40), height / 2 + z * 3.2];
    const [start, y] = project(0, 0);
    const [end] = project(track.end, 0);
    base.fillStyle = '#152035';
    base.fillRect(20, y - 19, end - 20, 38);
    for (const lane of [-5.9, 0, 5.9]) {
      base.beginPath();
      base.moveTo(...project(track.start, lane));
      base.lineTo(...project(track.end, lane));
      stroke(lane ? '#95a8bd' : '#52657c', lane ? 2.5 : 1.5);
    }
    base.fillStyle = '#e6eef8';
    base.fillRect(start - 1.5, y - 19, 3, 38);
    base.font = 'bold 16px Barlow, sans-serif';
    base.textAlign = 'left';
    base.fillText('START', start - 12, y - 32);
    base.textAlign = 'right';
    base.fillStyle = '#adbbd0';
    base.fillText('SHUTDOWN', end, y + 47);
    if (!finishDistance) return;
    const [finish] = project(finishDistance, 0);
    if (desktop.matches) finishStripe(finish, y, 0, 4, 10);
    else {
      base.fillStyle = '#dcff52';
      base.fillRect(finish - 1.5, y - 22, 3, 44);
    }
    base.fillStyle = '#dcff52';
    base.textAlign = 'center';
    base.fillText(finishDistance + ' M', finish, y - 32);
  }

  function drawPositions() {
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(backing, 0, 0, width, height);
    if (!race) return;
    for (const car of race.cars) {
      if (car === race.player || car.finished || car.disconnected || car.eliminated) continue;
      ctx.beginPath();
      ctx.arc(...project(car.x, car.z), desktop.matches ? 5.4 : 4.4, 0, TAU);
      ctx.fillStyle = '#f6f6ee';
      ctx.fill();
      ctx.strokeStyle = '#18252c';
      ctx.lineWidth = 1.9;
      ctx.stroke();
    }
    const car = race.player;
    if (car.finished || car.disconnected) return;
    ctx.save();
    ctx.translate(...project(car.x, car.z));
    ctx.rotate(-car.yaw);
    if (desktop.matches) ctx.scale(1.48, 1.48);
    ctx.beginPath();
    ctx.moveTo(0, -8.5);
    ctx.lineTo(6, 5.7);
    ctx.lineTo(0, 3.9);
    ctx.lineTo(-6, 5.7);
    ctx.closePath();
    ctx.fillStyle = '#dcff60';
    ctx.strokeStyle = '#101923';
    ctx.lineWidth = 2.3;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.fill();
    ctx.restore();

  }

  function redraw() {
    if (!track) return;
    const scaleX = canvas.width / width, scaleY = canvas.height / height;
    ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
    base.setTransform(scaleX, 0, 0, scaleY, 0, 0);
    base.clearRect(0, 0, width, height);
    base.lineCap = 'round';
    base.lineJoin = 'round';
    if (track.open) drawStrip();
    else drawCircuit();
    drawPositions();
  }

  function resize(force = false) {
    const deviceWidth = Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2));
    const pixels = desktop.matches ? deviceWidth || canvas.width : width;
    if (force !== true && backing.width === pixels && canvas.width === pixels) return;
    canvas.width = backing.width = pixels;
    canvas.height = backing.height = Math.round(pixels * height / width);
    redraw();
  }
  new ResizeObserver(() => resize()).observe(canvas);
  desktop.addEventListener('change', () => resize(true));
  window.addEventListener('resize', () => resize());

  return {
    resize,
    clear() {
      track = null;
      race = null;
    },
    setTrack(next) {
      track = next;
      race = null;
      finishDistance = null;
      element('map-kind').textContent = track.open ? 'DRAG STRIP' : 'CIRCUIT';
      element('map-title').textContent = track.course.name;
      element('race-weather').textContent = track.weather.name;
      canvas.setAttribute('aria-label', track.open ? 'Two-lane drag strip with start, finish and car positions'
        : track.course.name + ' circuit minimap with finish line and driver positions');
      resize(true);
    },
    draw(next) {
      race = next;
      const distance = race.competitive?.distance;
      if (track.open && finishDistance !== distance) {
        finishDistance = distance;
        redraw();
      } else drawPositions();
    },
  };
}

function makeTicks() {
  const group = element('gauge-ticks');
  for (let i = 0; i <= 15; i++) {
    const angle = (144.5 + i / 15 * 251) * Math.PI / 180;
    const major = i % 3 === 0;
    const a = major ? 76 : 80;
    const b = 84.5;
    const line = document.createElementNS(svgNamespace, 'line');
    line.setAttribute('x1', 112 + a * Math.cos(angle));
    line.setAttribute('x2', 112 + b * Math.cos(angle));
    line.setAttribute('y1', 101.4 + a * Math.sin(angle));
    line.setAttribute('y2', 101.4 + b * Math.sin(angle));
    if (major) line.classList.add('major');
    group.append(line);
  }
}

function makeRevTicks() {
  const group = element('rev-ticks');
  const labels = [];
  for (let i = 0; i <= 10; i++) {
    const angle = (195 + i / 10 * 150) * Math.PI / 180;
    const major = i % 2 === 0;
    const inner = major ? 51 : 55;
    const outer = 62;
    const line = document.createElementNS(svgNamespace, 'line');
    line.setAttribute('x1', 112 + inner * Math.cos(angle));
    line.setAttribute('x2', 112 + outer * Math.cos(angle));
    line.setAttribute('y1', 79 + inner * Math.sin(angle));
    line.setAttribute('y2', 79 + outer * Math.sin(angle));
    line.classList.toggle('major', major);
    group.append(line);

    if (major) {
      const label = document.createElementNS(svgNamespace, 'text');
      label.setAttribute('x', 112 + 39 * Math.cos(angle));
      label.setAttribute('y', 80 + 39 * Math.sin(angle));
      label.textContent = '0';
      group.append(label);
      labels.push(label);
    }
  }
  return labels;
}

export function createHUD(tracks, select) {
  const garage = element('garage');
  const hud = element('race-hud');
  const overlay = element('overlay');
  const pausePanel = element('pause-panel');
  const pauseButton = element('pause-race');
  const resultPanel = element('result-panel');
  const banner = element('race-message');
  const cards = courseButtons(tracks, select);
  let selectedTrack = 0;
  let quickRecords = [];
  element('course-count').textContent = `${String(tracks.length).padStart(2, '0')} TRACKS`;
  const minimap = makeMinimap();
  const soundButtons = [...document.querySelectorAll('.sound-button')];
  const speed = element('speed');
  const gear = element('gear');
  const engineCard = element('race-powertrain');
  const engineName = element('race-engine-name');
  const revText = element('race-rpm');
  const revGauge = element('race-rev-gauge');
  const revNeedle = element('rev-needle');
  const revLabels = makeRevTicks();
  const gearMode = element('race-gear-mode');
  const speedFill = element('speed-fill');
  const surfaceName = element('surface-name');
  const surfaceDot = element('surface-dot');
  const time = element('race-time');
  const lapDelta = element('race-delta');
  const position = element('race-position');
  const lap = element('race-lap');
  const mud = element('mud-row');
  const gripMeter = element('grip-meter');
  const mudMeter = element('mud-meter');
  const tyreTempMeter = element('tyre-temp-meter');
  const tyreWearMeter = element('tyre-wear-meter');
  const surfacePanel = surfaceName.closest('.surface');
  const telemetryToggle = element('telemetry-toggle');
  telemetryToggle.addEventListener('click', () => {
    const expanded = telemetryToggle.getAttribute('aria-expanded') === 'true';
    telemetryToggle.setAttribute('aria-expanded', String(!expanded));
  });
  const featureButton = element('feature-race');
  const drift = element('drift');
  const wrongWay = element('wrong-way');
  const raceDuel = element('race-duel');
  const rutStatus = element('rut-status');
  const boostPanel = element('boost-panel');
  const boostLabel = element('boost-label');
  const nitroMeter = element('nitro-meter');
  const nitroStatus = element('nitro-status');
  const turboStatus = element('turbo-status');
  const turboMeter = element('turbo-meter');
  const touchBoost = document.querySelector('[data-drive-key="Tab"]');
  const nextEventButton = element('next-career');
  const transmissionButton = element('toggle-transmission');
  makeTicks();

  function updateQuickSummary() {
    const track = tracks[selectedTrack];
    const record = quickRecords[selectedTrack];
    element('quick-goal').textContent = `☆ TIME TO BEAT · ${formatGoal(timeGoal(track.course))}`;
    element('quick-record').textContent = record?.finishes
      ? `PERSONAL BEST · ${formatTime(record.bestTime)} · LAP ${formatTime(record.bestLap)} · P${record.bestRank} BEST · ${record.wins} WINS / ${record.finishes} FINISHES`
      : 'NO PERSONAL RECORD · YOUR FIRST FINISH SETS THE MARK';
  }

  function setMeter(node, value) {
    const amount = Math.round(clamp(value, 0, 1) * 100);
    node.firstElementChild.style.width = `${amount}%`;
    node.setAttribute('aria-valuenow', amount);
  }

  function motor(player) {
    const engine = player.tune.powertrain;
    const { power } = player;
    const rev = power.rpm / engine.redline;
    gear.textContent = player.speed < -0.4 ? 'REVERSE' : `GEAR ${power.gear} · ${power.manual ? 'MANUAL' : 'AUTO'}`;
    engineName.textContent = engine.name;
    revText.textContent = `${(Math.round(power.rpm / 10) * 10).toLocaleString('en-US')} RPM`;
    const revPercent = clamp(rev, 0, 1);
    revGauge.setAttribute('aria-valuemax', engine.redline);
    revGauge.setAttribute('aria-valuenow', Math.round(power.rpm));
    revGauge.setAttribute('aria-valuetext', `${Math.round(power.rpm)} RPM; redline ${engine.redline} RPM`);
    const revAngle = (195 + revPercent * 150) * Math.PI / 180;
    revNeedle.setAttribute('x2', 112 + 48 * Math.cos(revAngle));
    revNeedle.setAttribute('y2', 79 + 48 * Math.sin(revAngle));
    for (const [index, label] of revLabels.entries()) {
      const value = engine.redline / 1000 * index / (revLabels.length - 1);
      label.textContent = Number.isInteger(value) ? String(value) : value.toFixed(1);
    }
    engineCard.style.setProperty('--motor', engine.color);
    engineCard.classList.toggle('limiter', power.limiter);
    gearMode.textContent = power.coupling < 0.23 ? 'CLUTCH DISENGAGED'
      : power.limiter ? 'LIMITER' : power.shiftTime > 0 ? 'SHIFTING' : power.manual ? 'MANUAL · Q / E' : 'AUTO · G FOR MANUAL';
    transmissionButton.disabled = false;
    transmissionButton.setAttribute('aria-pressed', String(Boolean(power.manual)));
    element('transmission-mode').textContent = power.manual ? 'MANUAL' : 'AUTO';
    element('shift-down').disabled = !power.manual || power.gear <= 1;
    element('shift-up').disabled = !power.manual || power.gear >= engine.gears.length;
  }

  function showDialog(panel, button) {
    overlay.hidden = false;
    pausePanel.hidden = panel !== pausePanel;
    resultPanel.hidden = panel !== resultPanel;
    hud.inert = true;
    button.focus({ preventScroll: true });
  }

  overlay.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab') return;
    const buttons = [...overlay.querySelectorAll('section:not([hidden]) button:not([hidden]):not(:disabled)')];
    if (event.shiftKey && document.activeElement === buttons[0]) {
      event.preventDefault();
      buttons.at(-1).focus();
    } else if (!event.shiftKey && document.activeElement === buttons.at(-1)) {
      event.preventDefault();
      buttons[0].focus();
    }
  });

  return {
    soundButtons,
    select(index) {
      selectedTrack = index;
      for (const [id, card] of cards.entries()) card.setAttribute('aria-pressed', String(id === index));
      const track = tracks[index];
      setCircuitPhoto(element('circuit-preview'), track.course.seed);
      element('circuit-preview').innerHTML = `${circuitArtwork(track)}${circuitDiagram(track).replace('class="track-diagram"', 'class="preview-route"')}<span class="preview-tag">CIRCUIT ${String(index + 1).padStart(2, '0')} / ${tracks.length}</span>
        <div class="preview-caption"><strong>${track.course.name}</strong><span>${track.course.subtitle}</span></div><span class="preview-weather">${track.weather.name}</span>`;
      updateQuickSummary();
    },
    setQuickRecords(records) {
      quickRecords = Array.isArray(records) ? records : [];
      updateQuickSummary();
    },
    sound(muted) {
      for (const button of soundButtons) {
        button.classList.toggle('muted', muted);
        button.setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound');
        const state = button.querySelector('[data-sound-state]');
        if (state) state.textContent = muted ? 'OFF' : 'ON';
      }
    },
    scene(inGarage) {
      if (inGarage) minimap.clear();
      garage.hidden = !inGarage;
      hud.hidden = inGarage;
      if (!inGarage) minimap.resize();
      overlay.hidden = true;
      hud.inert = false;
      if (!inGarage) pauseButton.focus({ preventScroll: true });
    },
    dismissDialog() {
      overlay.hidden = true;
      hud.inert = false;
      pauseButton.focus({ preventScroll: true });
    },
    pause() { showDialog(pausePanel, element('resume-race')); },
    results(race, order, level, reward, stars, qualifying = false) {
      const branch = careerBranch(race.careerBranch);
      element('result-stars').hidden=false;
      const rank = race.player.finishRank ?? order.indexOf(race.player) + 1;
      element('result-title').textContent = qualifying ? 'QUALIFYING COMPLETE' : rank === 1 ? 'YOU WIN!' : 'RACE COMPLETE';
      element('result-course').querySelector('b').textContent = `${branch ? branch.routeName.toUpperCase() + ' · ' : race.league === 'purist' ? 'PURIST LEAGUE · ' : level === null ? '' : `LEVEL ${String(level + 1).padStart(2, '0')} · `}${race.track.course.name.toUpperCase()}`;
      const penalty = race.player.penaltySeconds ? ` · ${race.player.penaltySeconds}s track-limit penalty` : '';
      element('result-summary').textContent = `P${rank} of ${order.length}  ·  Best lap ${formatTime(race.player.bestLap)}${penalty}`;
      const medals = STARS.map(({ bit, label }) => {
        const star = document.createElement('li');
        const earned = Boolean(stars & bit);
        star.classList.toggle('earned', earned);
        star.innerHTML = `<b aria-hidden="true">${earned ? '★' : '☆'}</b><span>${label}</span>`;
        star.setAttribute('aria-label', `${label}${bit === 2 ? ` (under ${formatGoal(race.goalTime)})` : ''}: ${earned ? 'earned' : 'not earned'}`);
        if (bit === 2) star.title = `Under ${formatGoal(race.goalTime)}`;
        return star;
      });
      element('result-stars').replaceChildren(...medals);
      const payout = element('result-reward');
      payout.hidden = !reward;
      nextEventButton.hidden = branch ? !race.branchNext : level === null || !reward?.passed || level >= EVENTS.length - 1;
      nextEventButton.textContent = branch ? 'NEXT BONUS RACE' : 'NEXT EVENT';
      if (reward) {
        payout.querySelector('strong').textContent = `+${formatCredits(reward.credits)}`;
        const finish = level === null ? '' : level === EVENTS.length - 1 ? 'Career complete' : EVENTS[level].round === 10 ? `Season ${EVENTS[level].season} complete` : 'Event cleared';
        payout.querySelector('span').textContent = branch
          ? `Finish +${formatCredits(reward.purse)}${reward.firstBonus ? ' · First clear +' + formatCredits(reward.firstBonus) : ''}${reward.contractBonus ? ' · Contract +' + formatCredits(reward.contractBonus) : ''}${reward.routeBonus ? ' · ROUTE COMPLETE +' + formatCredits(reward.routeBonus) : ''}${reward.passed ? '' : ' · Finish top ' + branch.goal + ' to unlock the next route race'}`
          : race.competitive ? race.competitive.reward
          : reward.league === 'purist'
          ? rank === 1 ? 'Purist League victory · Premium winner’s purse' : 'Purist League finish · Race again for the 2,500 DC winner’s purse'
          : reward.league === 'endurance' ? `${reward.name} complete / ${race.laps} laps${reward.firstWin ? ' / First win +600 DC and trophy' : ''}`
          : reward.passed
          ? `${finish}${reward.firstClear && level < EVENTS.length - 1 ? ' · Next event unlocked' : ''}${reward.challenge ? ` · Challenge +${formatCredits(reward.challengeBonus)} · ${reward.points} tour points` : ` · ${reward.points} tour points`}`
          : `Finish P${EVENTS[level].goal} or better to clear the event`;
      }
      const rows = order.map((driver, index) => {
        const tr = document.createElement('tr');
        tr.classList.toggle('player', driver === race.player);
        const result = driver.falseStart?'DISQUALIFIED / FALSE START':driver.winByDisqualification?'WIN / OPPONENT DISQUALIFIED':race.competitive?.mode==='drag'&&driver.elapsed!==null?`${driver.elapsed.toFixed(3)} s / RT ${(driver.reaction??0).toFixed(3)} / ${(driver.finishSpeed??0).toFixed(1)} km/h`:driver.finishTime === null ? `On lap ${Math.min(race.laps, driver.lap + 1)}` : formatTime(driver.finishTime);
        tr.innerHTML = `<td>${index + 1}</td><td><span class="result-number" style="--driver-color:${driver.driver.accent}">${driver.driver.number}</span>${driver.driver.name}<small class="driver-style">${driver.driver.style ?? ''}</small></td><td>${result}</td>`;
        return tr;
      });
      element('result-list').replaceChildren(...rows);
      featureButton.hidden = !qualifying;
      showDialog(resultPanel, qualifying ? featureButton : nextEventButton.hidden ? element('retry-race') : nextEventButton);
    },
    setTrack: minimap.setTrack,
    motor,
    setEvent(level, target, stage = 'race', modifiers = {}) {
      element('race-goal').textContent = formatGoal(target);
      const tag = element('race-event');
      tag.hidden = level === null;
      const rule = modifiers.careerBranchName ? `FINISH TOP ${modifiers.careerBranchGoal} / BONUS DC` : modifiers.bodySeriesName ? `TARGET P${modifiers.bodySeriesGoal}${modifiers.bodySeriesClean ? ' / CLEAN FINISH' : ''}` : modifiers.endurance ? 'TYRE STRATEGY' : modifiers.purist ? 'NATURALLY ASPIRATED · NO BOOST' : modifiers.reverseGrid ? 'REVERSE GRID' : modifiers.limitedBoost ? 'LIMITED BOOST' : modifiers.reducedGrip ? 'LOW GRIP'
        : modifiers.night ? 'NIGHT RACE' : modifiers.oneCompound ? 'ONE TYRE' : '';
      const event = level === null ? null : EVENTS[level];
      const title = modifiers.careerBranchName ? `${modifiers.careerBranchRoute.toUpperCase()} / ${modifiers.careerBranchName.toUpperCase()} / 2 LAPS` : modifiers.bodySeriesName ? `${modifiers.bodySeriesName.toUpperCase()} / 2 LAPS` : modifiers.endurance ? `${modifiers.enduranceName} / ${modifiers.enduranceLaps} LAPS` : modifiers.purist ? 'PURIST LEAGUE' : stage === 'qualifying' ? 'QUALIFYING · 1 LAP' : stage === 'feature' ? 'CHAMPIONSHIP FEATURE / 2 LAPS'
        : level === null ? 'QUICK RACE' : `SEASON ${event.season} · RACE ${String(event.round).padStart(2, '0')} · TARGET P${event.goal}`;
      tag.textContent = level === null && !rule ? '' : `${title}${rule ? ` · ${rule}` : ''}`;
      if (level !== null) {
        const badge = document.createElement('strong');
        badge.className = 'race-event-level';
        badge.textContent = `LEVEL ${String(level + 1).padStart(2, '0')} / ${EVENTS.length}`;
        tag.prepend(badge);
      }
      tag.hidden = level === null && !rule;
    },
    message(title, detail, lapNote = false) {
      banner.hidden = !detail;
      banner.classList.toggle('lap-note', lapNote);
      if (detail) {
        element('message-title').textContent = title;
        element('message-detail').textContent = detail;
      }
    },
    update(race) {
      const player = race.player;
      const current = SURFACES[player.surface];
      hud.toggleAttribute('data-single-car', race.cars.length === 1);
      hud.toggleAttribute('data-lap-comparison', player.bestLap !== null && player.lastLapAt !== 0);
      const kmph = Math.abs(player.speed) * KMPH;
      position.textContent = player.finishRank ?? Math.max(1, standings(race).indexOf(player) + 1);
      position.parentElement.querySelector('small').textContent = ` / ${race.cars.length}`;
      element('race-goal').parentElement.hidden = Boolean(race.multiplayer || race.solo || race.series || race.competitive);
      document.querySelector('.single-race-keys').hidden = Boolean(race.multiplayer);
      document.querySelector('.mp-driving-keys').hidden = !race.multiplayer;
      lap.textContent = Math.min(player.lap + 1, race.laps);
      element('race-distance-label').textContent=race.drag?'DISTANCE':'LAP';
      lapDelta.closest('.race-delta').hidden=Boolean(race.drag);
      lap.parentElement.querySelector('small').textContent = ` / ${race.laps}`;
      time.textContent = formatTime(Math.max(0,race.drag ? race.drag.greenAt===null ? 0 : race.time-race.drag.greenAt : race.time));
      if(race.drag){lap.textContent=Math.min(race.competitive.distance,Math.round(Math.max(0,player.progress+2.5)));lap.parentElement.querySelector('small').textContent=` / ${race.competitive.distance} m`;}
      if (player.bestLap === null || player.lastLapAt === 0) {
        lapDelta.textContent = '--';
        lapDelta.classList.remove('ahead', 'behind');
      } else {
        const delta = race.time - player.lastLapAt - player.bestLap;
        lapDelta.textContent = `${delta <= 0 ? '-' : '+'}${Math.abs(delta).toFixed(2)}s`;
        lapDelta.classList.toggle('ahead', delta <= 0);
        lapDelta.classList.toggle('behind', delta > 0);
      }
      speed.textContent = Math.round(kmph);
      motor(player);
      speedFill.style.strokeDasharray = `${clamp(kmph / (PEAK_SPEED * KMPH), 0, 1) * 100} 100`;
      speedFill.style.opacity = kmph < 0.72 ? 0 : 1;
      speedFill.classList.toggle('nitro-active', player.boosting);
      surfaceName.textContent = current.name;
      surfaceDot.style.background = current.color;
      rutStatus.textContent = player.rutDepth > 0.15 ? 'EVOLVING GROOVE · GRIP +' : '';
      const battleStatus = player.battling ? 'SIDE-BY-SIDE BATTLE' : player.drafting ? 'SLIPSTREAM · EXTRA PULL' : '';
      raceDuel.hidden = !battleStatus;
      raceDuel.textContent = battleStatus;
      setMeter(gripMeter, player.grip * player.tune.grip);
      mud.hidden = player.dirt < 0.012;
      setMeter(mudMeter, player.dirt);
      const temperature = player.tyreTemp.reduce((sum, value) => sum + value, 0) / player.tyreTemp.length;
      const wear = player.tyreWear.reduce((sum, value) => sum + value, 0) / player.tyreWear.length;
      surfacePanel.toggleAttribute('data-show-wear', race.league === 'endurance' || wear >= .5);
      surfacePanel.classList.toggle('worn', wear >= .5);
      setMeter(tyreTempMeter, (temperature - 20) / 90);
      setMeter(tyreWearMeter, wear);
      element('tyre-temp').textContent = `${Math.round(temperature)}°`;
      element('tyre-wear').textContent = `${Math.round(wear * 100)}%`;
      drift.hidden = !player.drifting;
      wrongWay.hidden = player.wrongWay < 0.69;
      setMeter(nitroMeter, player.nitroCapacity > 0 ? player.nitroFuel / player.nitroCapacity : 0);
      boostPanel.classList.toggle('active', player.boosting);
      boostLabel.textContent = 'NITRO';
      nitroStatus.textContent = player.tune.boostDisabled ? 'NOT ALLOWED' : player.boosting ? 'ON · TAB OFF' : player.nitroFuel >= 0.18 ? 'READY · TAB ON' : 'EMPTY';
      const pressure = player.tune.boostDisabled ? 0 : clamp(player.power.pressure, 0, 1);
      setMeter(turboMeter, pressure);
      turboStatus.textContent = player.tune.boostDisabled ? 'NATURALLY ASPIRATED' : !player.tune.induction?.turbo
        ? player.tune.induction?.supercharger?'SUPERCHARGER · INSTANT TORQUE':'NATURALLY ASPIRATED' : player.turboOn
        ? `${pressure < .68 ? 'SPOOL' : 'BOOST'} ${Math.round(pressure * 100)}%` : `TURBO · ${Math.round(player.tune.powertrain.redline*.4)} RPM`;
      turboStatus.classList.toggle('spooling', player.turboOn);
      touchBoost?.setAttribute('aria-pressed', String(player.boosting));
      touchBoost?.setAttribute('aria-label', player.boosting ? 'Stop nitro' : 'Turn nitro on');
      const weatherLabel = race.track.weather.name;
      element('race-weather').textContent = `${weatherLabel}${race.conditions.raining ? ' · RAIN / GRIP FALLING' : race.conditions.wetness > 0.08 ? ' · TRACK DRYING' : ' · TRACK DRY'}`;
      minimap.draw(race);
    },
  };
}
