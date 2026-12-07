import { engineSprite } from './engine-sprites.js';
import { DECALS, DEFAULT_LIVERY, NUMBER_STYLES, STRIPES, WHEEL_COLORS } from './livery.js';
import { ENGINES, peakHorsepower } from './engines.js';
import { element, formatGoal, formatTime } from './hud.js';
import { partSprite } from './part-sprites.js';
import { bodyAero, bodySpec } from './bodies.js';
import { PURIST_LEAGUE, PURIST_PARTS, puristEligibility } from './purist.js';
import { canUsePalette, canUseTyre, careerUnlocked, CURRENCY, EVENTS, formatCredits, KMPH, ownsTyre, PALETTES, PARTS, starCount, STARS, timeGoal, TYRE_COMPOUNDS, vehicleTune } from './profile.js';

const twoDigits = (number) => String(number).padStart(2, '0');
const TOUR_NAMES = ['You', 'M. Cruz', 'J. Vale', 'R. Keane', 'T. Wynn', 'S. Rook'];
const signedPercent = (value) => `${value >= 0 ? '+' : '−'}${Math.abs(value)}%`;

function stageLabel(key, part, level) {
  if (part.levels) return part.levels[level];
  if (level > 0) return `Stage ${level}`;
  if (PURIST_PARTS.includes(key)) return 'Off';
  return 'Stock';
}

function makeParts(onPart) {
  const accents = { handling: '#d9f65e', engine: '#ffb45a', acceleration: '#ff9955', aero: '#71ddf3', turbo: '#69d8ef', nitro: '#65dfff', supercharger: '#b6e766' };
  return Object.entries(PARTS).map(([key, part]) => {
    const article = document.createElement('article');
    article.className = 'part';
    article.style.setProperty('--part-accent', accents[key]);
    article.innerHTML = `<div class="part-art"><canvas class="part-sprite" aria-hidden="true"></canvas></div>
      <div class="part-content"><div class="part-heading"><h3>${part.name}</h3><span></span></div>
      <p>${part.detail}</p><div class="part-stages" aria-label="Owned upgrade stages">${part.prices.map((_, index) => `<i title="Stage ${index + 1}"></i>`).join('')}</div><div class="part-actions">
      <label>FITTED <select id="part-${key}" aria-label="Fitted ${part.name}"></select></label>
      <button type="button" aria-label="Buy ${part.name} upgrade"></button></div></div>`;
    const sprite = key === 'engine'
      ? engineSprite(article.querySelector('canvas'), { hover: true, hoverTarget: article })
      : partSprite(article.querySelector('canvas'), key, article);
    const select = article.querySelector('select');
    const buy = article.querySelector('button');
    const stage = article.querySelector('.part-heading span');
    let nextLevel = 1;
    select.addEventListener('change', () => onPart(key, Number(select.value)));
    buy.addEventListener('click', () => onPart(key, nextLevel));
    element('parts-list').append(article);
    return {
      update(profile, engine) {
        const fixed = key === 'aero' ? bodySpec(profile.body).fixedAero : undefined;
        const locked = Number.isInteger(fixed);
        const owned = locked ? fixed : profile.owned[key];
        const fitted = locked ? fixed : profile.equipped[key];
        nextLevel = owned + 1;
        if (key === 'engine') sprite(engine);
        stage.textContent = locked ? `${fixed} / ${part.prices.length} FITTED` : `${owned} / ${part.prices.length} OWNED`;
        for (const [index, pip] of [...article.querySelector('.part-stages').children].entries()) {
          pip.classList.toggle('owned', index < owned);
          pip.classList.toggle('equipped', index < fitted);
        }
        article.querySelector('.part-stages').setAttribute('aria-label', locked ? `${part.name} max upgraded, stage ${fixed} factory fitted` : `${owned} of ${part.prices.length} stages owned, ${fitted} fitted`);
        article.querySelector('p').textContent = locked ? `${bodySpec(profile.body).name} includes maximum-stage aerodynamics. Permanently fitted.` : part.detail;
        if (locked) {
          select.replaceChildren(new Option('MAX UPGRADED', String(fixed)));
        } else if (select.options.length !== owned + 1 || select.options[0]?.value !== '0') {
          const entries = Array.from({ length: owned + 1 }, (_, level) => new Option(stageLabel(key, part, level), String(level)));
          select.replaceChildren(...entries);
        }
        select.value = fitted;
        select.disabled = locked;
        const cost = part.prices[owned];
        buy.disabled = locked || cost === undefined || profile.credits < cost;
        buy.textContent = locked ? 'MAX UPGRADED' : cost === undefined ? 'FULLY OWNED' : `BUY · ${formatCredits(cost)}`;
        buy.setAttribute('aria-label', locked ? `${part.name} max upgraded for ${bodySpec(profile.body).name}` : `Buy ${part.name} upgrade`);
      },
    };
  });
}

function makeEngines(selectEngine) {
  return Object.entries(ENGINES).map(([id, spec]) => {
    const engine = { id, ...spec };
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'powertrain-card';
    button.style.setProperty('--motor', engine.color);
    button.setAttribute('aria-label', `Select ${engine.name} engine, ${engine.price ? `price ${formatCredits(engine.price)}` : 'included'}`);
    button.innerHTML = `<span class="engine-card-art"><canvas class="engine-sprite" aria-hidden="true"></canvas><small></small></span>`
      + `<span><strong>${engine.name}</strong><small>${engine.layout}</small><span class="engine-detail">${engine.detail}</span><small>${engine.price ? `PRICE · ${formatCredits(engine.price)}` : 'INCLUDED WITH YOUR CAR'}</small></span>`;
    button.title = engine.tip;
    engineSprite(button.querySelector('canvas'), { hover: true, hoverTarget: button })(engine);
    button.addEventListener('click', () => selectEngine(id));
    element('powertrain-list').append(button);
    return {
      update(profile) {
        const fitted = profile.engineType === id;
        const owned = profile.ownedEngines.includes(id);
        button.setAttribute('aria-pressed', String(fitted));
        button.disabled = false;
        button.querySelector('.engine-card-art small').textContent = fitted ? 'FITTED'
          : owned ? 'FIT' : profile.credits >= engine.price ? `BUY · ${formatCredits(engine.price)}`
            : `NEED ${formatCredits(engine.price - profile.credits)} MORE`;
        button.setAttribute('aria-label', fitted ? `${engine.name} engine is fitted`
          : owned ? `Fit ${engine.name} engine` : `Buy ${engine.name} engine for ${formatCredits(engine.price)}; ${formatCredits(profile.credits)} available`);
      },
    };
  });
}

export function createGarageMenu(tracks, actions) {
  const panel = element('garage-panel');
  const tabs = [...document.querySelectorAll('.garage-nav button[data-garage]')];
  const overlay = element('overlay');
  const purchaseTemplate = element('engine-purchase-template');
  const wallet = element('wallet');
  const numberField = element('car-number');
  const tyreSelect = element('tyre-compound');
  const tyreBuy = element('buy-tyres');
  const tyreStatus = element('tyre-price');
  const notice = element('tune-notice');
  const careerButton = element('start-career');
  const weekendButton = element('start-weekend');
  const resetCareerButton = element('reset-career');
  const parts = makeParts(actions.part);
  const fittedSprite = engineSprite(element('garage-engine-sprite'), { hover: true });
  let profile;
  const liveryControls = [
    ['stripe', 'livery-stripe', STRIPES], ['decal', 'livery-decal', DECALS],
    ['wheel', 'livery-wheel', WHEEL_COLORS], ['numberStyle', 'livery-number-style', NUMBER_STYLES],
  ].map(([key, id, choices]) => {
    const select = element(id);
    select.replaceChildren(...choices.map(choice => new Option(choice.name, choice.id)));
    select.addEventListener('change', () => actions.livery({ [key]: select.value }));
    return { key, select };
  });
  element('livery-color').addEventListener('change', event => actions.livery({ stripeColor: event.target.value }));
  element('livery-reset').addEventListener('click', () => actions.livery({ ...DEFAULT_LIVERY }));
  let selected = 0;
  let accessible = 0;
  let purchasePanel = null;
  let pendingEngine = null;
  let purchaseFocus = null;
  const choices = element('race-choices');
  const backToChoices = element('back-race-choices');
  const careerDetails = element('career-details');
  const compactCareer = window.matchMedia('(max-width: 700px)');
  careerDetails.open = !compactCareer.matches;
  compactCareer.addEventListener('change', ({ matches }) => { careerDetails.open = !matches; });
  const divisionButtons = [...document.querySelectorAll('[data-division]')];
  let division = null;

  function chooseDivision(name, focus = false) {
    division = name;
    panel.dataset.raceView = name ?? 'choices';
    choices.hidden = Boolean(name);
    element('stock-division').hidden = name !== 'stock';
    element('purist-division').hidden = name !== 'purist';
    element('endurance-division').hidden = name !== 'endurance';
    element('league-scroll-controls').hidden = Boolean(name);
    backToChoices.hidden = !name;
    element('race-hub-title').textContent = name === 'stock' ? 'CAREER' : name === 'endurance' ? 'ENDURANCE MASTERS' : name ? 'RACE' : 'CHOOSE YOUR RACE';
    element('stock-level-badge').hidden = name !== 'stock';
    for (const button of divisionButtons) button.setAttribute('aria-expanded', String(button.dataset.division === name));
    panel.scrollTop = 0;
    if (focus && name) {
      const title = element(name === 'purist' ? 'purist-title' : 'race-hub-title');
      title.tabIndex = -1; title.focus({ preventScroll: true });
    }
  }
  for (const button of divisionButtons) button.addEventListener('click', () => chooseDivision(button.dataset.division, true));
  for (const rail of [choices, element('endurance-cards'), element('career-events')]) {
    const controls = [...document.querySelectorAll(`[data-scroll-rail="${rail.id}"]`)];
    function updateArrows() {
      for (const button of controls) button.disabled = Number(button.dataset.scrollDirection) < 0
        ? rail.scrollLeft <= 1 : rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 1;
    }
    function move(direction) {
      const first = [...rail.children].find(child => !child.hidden && !child.classList.contains('career-season-heading'));
      const gap = parseFloat(getComputedStyle(rail).columnGap) || 0;
      rail.scrollBy({ left: direction * ((first?.getBoundingClientRect().width ?? rail.clientWidth) + gap),
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    }
    for (const button of controls) button.addEventListener('click', () => move(Number(button.dataset.scrollDirection)));
    rail.addEventListener('scroll', updateArrows, { passive: true });
    new ResizeObserver(updateArrows).observe(rail);
    rail.addEventListener('wheel', event => {
      if (event.ctrlKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY) || rail.scrollWidth <= rail.clientWidth) return;
      event.preventDefault();
      rail.scrollLeft += event.deltaY;
    }, { passive: false });
    rail.addEventListener('keydown', event => {
      if (event.target !== rail || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      if (event.key === 'Home' || event.key === 'End') rail.scrollTo({ left: event.key === 'Home' ? 0 : rail.scrollWidth });
      else move(event.key === 'ArrowLeft' ? -1 : 1);
    });
  }
  backToChoices.addEventListener('click', () => {
    const previous = division;
    chooseDivision(null);
    divisionButtons.find((button) => button.dataset.division === previous)?.focus({ preventScroll: true });
  });
  for (const button of document.querySelectorAll('[data-enter-purist]')) button.addEventListener('click', actions.puristSpec);
  for (const button of document.querySelectorAll('[data-restore-purist]')) button.addEventListener('click', actions.restoreSpec);
  for (const button of document.querySelectorAll('[data-open-upgrades]')) button.addEventListener('click', () => show('upgrades'));
  element('start-purist').addEventListener('click', actions.startPurist);
  element('purist-course').textContent = tracks[PURIST_LEAGUE.course].course.name;

  function updatePurist() {
    const { eligible, checks } = puristEligibility(profile);
    for (const list of document.querySelectorAll('[data-purist-badges]')) {
      list.replaceChildren(...checks.map(({ pass, label, detail }) => {
        const badge = document.createElement('li');
        badge.dataset.pass = String(pass);
        badge.textContent = `${pass ? '✓' : '!'} ${label}`;
        badge.title = detail;
        return badge;
      }));
    }
    const missing = Math.max(0, 2 - profile.equipped.handling - bodyAero(profile.body, profile.equipped.aero));
    const problems = checks.filter((check) => !check.pass && check.key !== 'chassis').map((check) => check.label);
    if (missing) problems.push(`Fit or buy ${missing} more ${missing === 1 ? 'tier' : 'tiers'} of Handling or Aerodynamics.`);
    const status = eligible ? 'READY TO RACE · Naturally aspirated spec is enforced for every driver.'
      : problems.join(' · ');
    element('purist-eligibility').textContent = status;
    element('purist-eligibility').dataset.ready = String(eligible);
    element('purist-card-status').textContent = eligible ? '✓ ELIGIBLE / READY TO RACE' : 'SETUP REQUIRED / VIEW LEAGUE DETAILS';
    for (const label of document.querySelectorAll('[data-purist-garage-status]')) label.textContent = status;
    for (const button of document.querySelectorAll('[data-restore-purist]')) button.disabled = !profile.puristSetup;
    element('start-purist').disabled = !eligible;
    element('start-purist').setAttribute('aria-describedby', 'purist-eligibility');
    const record = profile.puristRecord;
    element('purist-record').textContent = record.races
      ? `${record.wins} WINS / ${record.races} FINISHES · BEST P${record.bestRank}${record.bestTime ? ` · ${formatTime(record.bestTime)}` : ''}`
      : 'A fresh grid. Set your first Purist League result.';
  }

  function updateTyreChoice() {
    const id = tyreSelect.value;
    const compound = TYRE_COMPOUNDS[id];
    if (!profile || !compound) return;
    const unlocked = canUseTyre(profile, id);
    const owned = ownsTyre(profile, id);
    const fitted = profile.tyre === id;
    tyreBuy.disabled = fitted || !unlocked || (!owned && profile.credits < compound.price);
    tyreBuy.textContent = fitted ? 'FITTED' : owned ? 'FIT TYRES' : `BUY · ${formatCredits(compound.price)}`;
    tyreStatus.textContent = !unlocked ? `Daily reward · day ${compound.rewardDay}`
      : owned ? 'Owned · free to refit' : profile.credits < compound.price
        ? `Need ${formatCredits(compound.price - profile.credits)} more` : 'One purchase · free to refit';
  }

  function closeEnginePurchase() {
    purchasePanel?.remove();
    purchasePanel = null;
    pendingEngine = null;
    overlay.hidden = true;
    purchaseFocus?.focus({ preventScroll: true });
    purchaseFocus = null;
  }

  function openEnginePurchase(id) {
    if (!purchaseTemplate || purchasePanel) return;
    const engine = ENGINES[id];
    if (!engine) return;
    purchaseFocus = document.activeElement;
    purchasePanel = purchaseTemplate.content.cloneNode(true).firstElementChild;
    pendingEngine = id;
    purchasePanel.querySelector('[data-engine-purchase-name]').textContent = engine.name;
    purchasePanel.querySelector('[data-engine-purchase-cost]').textContent = formatCredits(engine.price);
    purchasePanel.querySelector('[data-engine-purchase-confirm]').addEventListener('click', () => {
      const selectedEngine = pendingEngine;
      closeEnginePurchase();
      if (selectedEngine) actions.engine(selectedEngine);
    });
    purchasePanel.querySelector('[data-engine-purchase-cancel]').addEventListener('click', closeEnginePurchase);
    overlay.querySelector('#pause-panel').hidden = true;
    overlay.querySelector('#result-panel').hidden = true;
    overlay.append(purchasePanel);
    overlay.hidden = false;
    purchasePanel.querySelector('[data-engine-purchase-cancel]').focus({ preventScroll: true });
  }

  function requestEngine(id) {
    if (!profile || !Object.hasOwn(ENGINES, id)) return;
    const engine = ENGINES[id];
    const owned = profile.ownedEngines.includes(id);
    if (!owned && engine.price > 0 && profile.credits >= engine.price) {
      openEnginePurchase(id);
      return;
    }
    actions.engine(id);
  }

  overlay.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && purchasePanel) {
      event.preventDefault();
      closeEnginePurchase();
    }
  });

  const engines = makeEngines(requestEngine);

  const events = [];
  const careerEventList = element('career-events');
  const seasonChoice = element('career-season');
  function filterSeason(season) {
    seasonChoice.value = String(season);
    for (const child of careerEventList.children) child.hidden = child.dataset.season !== String(season);
    careerEventList.scrollTop = 0;
  }
  seasonChoice.addEventListener('change', () => filterSeason(seasonChoice.value));
  for (let season = 1; season <= 6; season++) {
    const heading = document.createElement('div');
    heading.className = 'career-season-heading';
    heading.dataset.season = String(season);
    heading.innerHTML = `<b>SEASON ${twoDigits(season)}</b><span>${season === 6 ? 'CAREER FINALE' : '10 RACES'}</span>`;
    careerEventList.append(heading);
    for (let i = (season - 1) * 10; i < season * 10; i++) {
      const event = EVENTS[i];
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'career-card';
      button.dataset.season = String(season);
      button.dataset.level = String(i + 1);
      button.setAttribute('aria-label', `Level ${i + 1}: ${event.name}, season ${season}, race ${event.round}`);
      button.innerHTML = `<b>${twoDigits(i + 1)}</b><span><strong>${event.name}</strong><small>SEASON ${season} · RACE ${twoDigits(event.round)}</small><small class="career-state"></small></span><span class="career-stars"></span>`;
      button.addEventListener('click', () => selectCareer(i));
      careerEventList.append(button);
      events.push(button);
    }
  }

  const swatches = PALETTES.map((palette, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'paint-swatch';
    button.setAttribute('aria-label', `${palette.name} paint`);
    button.title = palette.name;
    button.style.setProperty('--paint', palette.paint);
    button.style.setProperty('--stripe', palette.accent);
    button.addEventListener('click', () => actions.palette(index));
    element('palette').append(button);
    return button;
  });

  function selectCareer(index) {
    if (!EVENTS[index] || index > accessible) return;
    selected = index;
    const event = EVENTS[index];
    if (seasonChoice.value !== String(event.season)) filterSeason(event.season);
    const record = profile.records[index];
    for (const [i, button] of events.entries()) button.setAttribute('aria-pressed', String(i === index));
    const track = tracks[event.course];
    element('career-level').textContent = `${twoDigits(index + 1)} / ${EVENTS.length}`;
    element('career-event-name').textContent = event.name;
    element('career-objective').textContent = `Season ${event.season} · Race ${twoDigits(event.round)} · ${track.course.name} · ${event.goal === 1 ? 'Win the race' : `Finish in the top ${event.goal}`}`;
    element('career-condition').textContent = `${track.weather.name} · Time star: under ${formatGoal(timeGoal(track.course, index))} · ${profile.challengeCompleted[index] ? 'Challenge complete' : event.challenge.text}`;
    const firstBonus = record?.rank <= event.goal ? 'First-clear bonus earned' : `${formatCredits(event.bonus)} first-clear bonus`;
    element('career-prize').textContent = `${firstBonus}${record?.time ? ` · Best time ${formatTime(record.time)}` : ''}`;
    careerButton.textContent = `RACE LEVEL ${twoDigits(index + 1)}`;
  }

  function show(name) {
    for (const tab of tabs) {
      const active = tab.dataset.garage === name;
      tab.setAttribute('aria-pressed', String(active));
      element(tab.getAttribute('aria-controls')).hidden = !active;
    }
    panel.scrollTop = 0;
    panel.dataset.pane = name;
    element('garage').dataset.pane = name;
    window.dispatchEvent(new Event('garagepanechange'));
    if (name === 'career') chooseDivision(null);
    if (name === 'career' && events[selected] && !events[selected].hidden) {
      const card = events[selected].getBoundingClientRect();
      const list = careerEventList.getBoundingClientRect();
      if (card.top < list.top || card.bottom > list.bottom) careerEventList.scrollTop += card.top - list.top - 5;
    }
  }

  for (const tab of tabs) tab.addEventListener('click', () => show(tab.dataset.garage));
  element('open-engine-bay').addEventListener('click', () => {
    show('engines');
    tabs.find((tab) => tab.dataset.garage === 'engines').focus();
  });
  element('engine-audition').addEventListener('click', () => actions.previewEngine());
  careerButton.addEventListener('click', () => actions.start(selected));
  weekendButton.addEventListener('click', () => actions.startWeekend(selected));
  resetCareerButton.addEventListener('click', () => actions.resetCareer());
  element('number-form').addEventListener('submit', (event) => {
    event.preventDefault();
    if (/^\d{1,2}$/.test(numberField.value)) actions.number(numberField.value.padStart(2, '0'));
  });
  tyreSelect.addEventListener('change', () => {
    if (ownsTyre(profile, tyreSelect.value)) actions.tyre(tyreSelect.value);
    updateTyreChoice();
  });
  tyreBuy.addEventListener('click', () => actions.tyre(tyreSelect.value));
  filterSeason(1);
  show('quick');

  return {
    selectCareer,
    update(next, saved) {
      profile = next;
      accessible = careerUnlocked(profile);
      wallet.textContent = formatCredits(profile.credits);
      wallet.title = `${CURRENCY} · ${saved ? 'saved on this browser' : 'session only'}`;
      numberField.value = profile.number;
      for (const { key, select } of liveryControls) select.value = profile.livery[key];
      element('livery-color').value = profile.livery.stripeColor ?? PALETTES[profile.palette].accent;
      element('livery-status').textContent = saved ? 'Livery saved / preview updated' : 'Preview updated / session only';
      element('caption-number').textContent = profile.number;
      element('caption-kit').textContent = profile.body && profile.body !== 'stock' ? bodySpec(profile.body).name.toUpperCase() : PARTS.aero.levels[profile.equipped.aero].toUpperCase();
      const tune = vehicleTune({ ...profile.equipped, tyre: profile.tyre, body: profile.body }, profile.engineType);
      const engine = tune.powertrain;
      element('stats-title').textContent = bodySpec(profile.body).name.toUpperCase();
      element('fitted-engine').style.setProperty('--motor', engine.color);
      element('fitted-engine-name').textContent = engine.name;
      element('fitted-layout').textContent = engine.layout;
      tyreSelect.value = profile.tyre;
      for (const option of tyreSelect.options) {
        const compound = TYRE_COMPOUNDS[option.value];
        option.disabled = !canUseTyre(profile, option.value);
        if (compound.rewardDay) option.textContent = option.disabled ? `${compound.name} · unlock on day ${compound.rewardDay}`
          : `${compound.name} · ${option.value === 'rally' ? 'all-weather grip' : 'extra long life'}`;
        else option.textContent = `${compound.name} · ${ownsTyre(profile, option.value) ? 'OWNED' : formatCredits(compound.price)}`;
      }
      updateTyreChoice();
      element('engine-tip').textContent = engine.tip;
      fittedSprite(engine);
      const horsepower = peakHorsepower(tune);
      const rows = [
        ['Speed cap', `${Math.round(tune.topSpeed * KMPH)} kmph`, tune.topSpeed * KMPH / 420],
        ['Engine torque', `${Math.round(tune.torqueNm).toLocaleString('en-US')} Nm`, tune.torqueNm / 1000],
        ['Tyre grip', signedPercent(Math.round((tune.grip - 1) * 100)), tune.grip / 2.7],
        ['Redline', engine.redline.toLocaleString('en-US') + ' rpm', engine.redline / 16000],
        ['Horsepower', `${horsepower.toLocaleString('en-US')} hp`, horsepower / 1800],
        ['Nitro', `${tune.nitroCapacity.toFixed(1)} s`, tune.nitroCapacity / 12],
      ];
      element('tune-summary').innerHTML = rows.map(([label, value, amount]) => `<div><dt>${label}</dt><dd>${value}</dd>${amount === undefined ? ''
        : `<span class="spec-meter" aria-hidden="true"><i style="width:${Math.max(0, Math.min(100, amount * 100))}%"></i></span>`}</div>`).join('');
      for (const [i, button] of swatches.entries()) {
        const unlocked = canUsePalette(profile, i);
        button.setAttribute('aria-pressed', String(i === profile.palette));
        button.setAttribute('aria-disabled', String(!unlocked));
        button.title = `${PALETTES[i].name}${unlocked ? '' : ` · Daily reward, day ${PALETTES[i].rewardDay}`}`;
        button.setAttribute('aria-label', `${button.title} paint`);
      }
      for (const card of engines) card.update(profile);
      for (const part of parts) part.update(profile, engine);
      updatePurist();
      for (const [i, button] of events.entries()) {
        button.disabled = i > accessible;
        const record = profile.records[i];
        button.querySelector('.career-state').textContent = button.disabled ? 'LOCKED'
          : record?.rank <= EVENTS[i].goal ? `CLEARED · P${record.rank}` : `TARGET P${EVENTS[i].goal}`;
        const stars = button.querySelector('.career-stars');
        const mask = record?.stars ?? 0;
        stars.textContent = STARS.map(({ bit }) => mask & bit ? '★' : '☆').join('');
        stars.setAttribute('aria-label', `${starCount(mask)} out of 3 stars`);
      }
      const totalStars = profile.records.reduce((sum, record) => sum + starCount(record?.stars ?? 0), 0);
      const totalPoints = profile.championshipPoints[0] ?? 0;
      element('career-progress').textContent = `${accessible}/${EVENTS.length} CLEARED  ·  ${totalStars}/${EVENTS.length * 3} ★  ·  ${totalPoints} TOUR PTS`;
      const tourRows = profile.championshipPoints.map((points, driver) => ({ points, driver }))
        .sort((a, b) => b.points - a.points || a.driver - b.driver)
        .map(({ points, driver }, rank) => {
          const row = document.createElement('li');
          row.classList.toggle('player', driver === 0);
          row.innerHTML = `<b>${rank + 1}</b><span>${TOUR_NAMES[driver]}</span><strong>${points} PTS</strong>`;
          return row;
        });
      element('tour-standings').replaceChildren(...tourRows);
      careerButton.disabled = false;
      resetCareerButton.disabled = !profile.records.some(Boolean);
      selectCareer(Math.min(selected, accessible));
      notice.textContent = saved ? 'LOADOUT SAVED' : 'BROWSER SAVING UNAVAILABLE · SESSION ONLY';
    },
  };
}
