import { engineSprite } from './engine-sprites.js';
import { DECALS, DEFAULT_LIVERY, NUMBER_STYLES, STRIPES, WHEEL_COLORS } from './livery.js';
import { ENGINES, peakHorsepower } from './engines.js';
import { element, formatGoal, formatTime } from './hud.js';
import { partSprite } from './part-sprites.js';
import { tyreSprite } from './tyre-sprites.js';
import { bodyLoadout } from './body-career.js';
import { createCareerMap } from './career-map.js';
import { setCircuitPhoto } from './race-photos.js';
import { CAREER_BRANCHES, branchContractLabel, branchPotential, branchPurse, branchState, branchTargetTime, careerBranch, routeId } from './career-branches.js';
import { bodyAero, bodySpec } from './bodies.js';
import { PURIST_LEAGUE, PURIST_PARTS, puristEligibility } from './purist.js';
import { canUsePalette, canUseTyre, careerUnlocked, CURRENCY, EVENTS, formatCredits, KMPH, ownsTyre, PALETTES, PARTS, starCount, timeGoal, TYRE_COMPOUNDS, vehicleTune } from './profile.js';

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
        button.dataset.owned = String(owned);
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

const TYRE_DETAILS = {
  soft: 'Fast warm laps, with quicker wear.',
  medium: 'Balanced grip for everyday racing.',
  hard: 'Lower grip, built for longer runs.',
  wet: 'Extra control on rain-soaked roads.',
  rally: 'All-weather tread for mixed surfaces.',
  endurance: 'Long life for extended race stints.',
};

const TYRE_ACCENTS = {
  soft: '#ff8b77', medium: '#d9f65e', hard: '#9fe0a4',
  wet: '#70d9ff', rally: '#ffb45a', endurance: '#c7a6ff',
};

function makeTyres(onTyre) {
  return Object.entries(TYRE_COMPOUNDS).map(([id, compound]) => {
    const card = document.createElement('article');
    card.className = 'tyre-card';
    card.dataset.compound = id;
    card.style.setProperty('--tyre-accent', TYRE_ACCENTS[id]);
    card.innerHTML = `<div class="tyre-card-art"><canvas width="128" height="96" aria-hidden="true"></canvas></div>
      <div class="tyre-card-heading"><h4>${compound.name}</h4><span></span></div>
      <p>${TYRE_DETAILS[id]}</p>
      <div class="tyre-card-specs" aria-label="Performance compared with Medium tyres">
        <div><span>DRY</span><b>${Math.round(compound.dryGrip * 100)}%</b></div>
        <div><span>WET</span><b>${Math.round(compound.wetGrip * 100)}%</b></div>
        <div><span>LIFE</span><b>${Math.round(100 / compound.wearRate)}%</b></div>
      </div>
      <button type="button"></button>`;
    const canvas = card.querySelector('canvas');
    const status = card.querySelector('.tyre-card-heading span');
    const action = card.querySelector('button');
    tyreSprite(canvas, id, card);
    action.addEventListener('click', () => onTyre(id));
    element('tyre-shop-list').append(card);
    return {
      update(profile) {
        const unlocked = canUseTyre(profile, id);
        const owned = ownsTyre(profile, id);
        const fitted = profile.tyre === id;
        card.dataset.fitted = String(fitted);
        card.dataset.locked = String(!unlocked);
        status.textContent = fitted ? 'FITTED' : !unlocked ? 'LOCKED' : owned ? 'OWNED' : 'SHOP';
        action.disabled = fitted || !unlocked || (!owned && profile.credits < compound.price);
        action.textContent = fitted ? 'FITTED' : !unlocked ? `DAY ${compound.rewardDay} REWARD`
          : owned ? 'FIT FREE' : profile.credits < compound.price
            ? `NEED ${formatCredits(compound.price - profile.credits)}` : `BUY · ${formatCredits(compound.price)}`;
        action.setAttribute('aria-label', fitted ? `${compound.name} tyres fitted`
          : !unlocked ? `${compound.name} tyres unlock on Daily Rewards day ${compound.rewardDay}`
            : owned ? `Fit ${compound.name} tyres for free`
              : `Buy and fit ${compound.name} tyres for ${formatCredits(compound.price)}`);
        card.setAttribute('aria-label', `${compound.name} tyres. Dry grip ${Math.round(compound.dryGrip * 100)} percent, wet grip ${Math.round(compound.wetGrip * 100)} percent, life ${Math.round(100 / compound.wearRate)} percent of medium.`);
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
  const tyres = makeTyres(actions.tyre);
  const notice = element('tune-notice');
  const careerButton = element('start-career');
  const weekendButton = element('start-weekend');
  const resetGameButton = element('reset-game');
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
  let selectedBranch = null;
  let accessible = 0;
  let purchasePanel = null;
  let pendingEngine = null;
  let purchaseFocus = null;
  const choices = element('race-choices');
  const backToChoices = element('back-race-choices');
  const careerDetails = element('career-details');
  careerDetails.open = true;
  const divisionButtons = [...document.querySelectorAll('[data-division]')];
  let division = null;

  function chooseDivision(name, focus = false) {
    division = name;
    panel.dataset.raceView = name ?? 'choices';
    choices.hidden = Boolean(name);
    element('stock-division').hidden = name !== 'stock';
    element('purist-division').hidden = name !== 'purist';
    element('endurance-division').hidden = name !== 'endurance';
    for(const screen of document.querySelectorAll('[data-competitive-division]'))screen.hidden=screen.dataset.competitiveDivision!==name;
    element('league-scroll-controls').hidden = Boolean(name);
    backToChoices.hidden = !name;
    const selectedButton = divisionButtons.find(button => button.dataset.division === name);
    const title = element('race-hub-title');
    title.textContent = selectedButton?.querySelector('.division-name strong').firstChild.textContent.trim().toUpperCase() ?? 'CHOOSE YOUR RACE';
    element('stock-level-badge').hidden = name !== 'stock';
    for (const button of divisionButtons) button.setAttribute('aria-expanded', String(button.dataset.division === name));
    panel.scrollTop = 0;
    if (name === 'stock') requestAnimationFrame(() => careerMap.reveal());
    if (focus && name) {
      title.tabIndex = -1; title.focus({ preventScroll: true });
    }
  }
  for (const button of divisionButtons) {
    const label = button.querySelector('.division-name');
    label.id = 'division-label-' + button.dataset.division;
    button.setAttribute('aria-labelledby', label.id);
    if (button.dataset.division === 'purist') button.setAttribute('aria-describedby', 'purist-card-status');
    button.addEventListener('click', () => chooseDivision(button.dataset.division, true));
  }
  for (const rail of [choices, element('endurance-cards')]) {
    const controls = [...document.querySelectorAll(`[data-scroll-rail="${rail.id}"]`)];
    function updateArrows() {
      if (rail === choices && rail.clientWidth) {
        const bounds = rail.getBoundingClientRect();
        const cards = [...rail.children];
        const visible = cards.filter(card => {
          const rect = card.getBoundingClientRect();
          const center = (rect.left + rect.right) / 2;
          return center >= bounds.left && center <= bounds.right;
        });
        if (visible.length) {
          const first = cards.indexOf(visible[0]) + 1, last = cards.indexOf(visible.at(-1)) + 1;
          element('league-range').textContent = `${first === last ? first : first + '–' + last} of ${cards.length} events`;
        }
      }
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
  setCircuitPhoto(element('purist-course').closest('.purist-event-strip'), tracks[PURIST_LEAGUE.course].course.seed);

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
    element('purist-card-status').textContent = eligible ? '✓ Eligible' : 'Setup required';
    for (const label of document.querySelectorAll('[data-purist-garage-status]')) label.textContent = status;
    for (const button of document.querySelectorAll('[data-restore-purist]')) button.disabled = !profile.puristSetup;
    element('start-purist').disabled = !eligible;
    element('start-purist').setAttribute('aria-describedby', 'purist-eligibility');
    const record = profile.puristRecord;
    element('purist-record').textContent = record.races
      ? `${record.wins} WINS / ${record.races} FINISHES · BEST P${record.bestRank}${record.bestTime ? ` · ${formatTime(record.bestTime)}` : ''}`
      : 'A fresh grid. Set your first Purist League result.';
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

  const careerMap = createCareerMap(tracks, selectCareer);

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
    const branch = careerBranch(index);
    if (branch) { selectBranch(branch); return; }
    if (!EVENTS[index]) return;
    selected = index;
    selectedBranch = null;
    const event = EVENTS[index];
    const record = profile.records[index];
    careerMap.select(index);
    const track = tracks[event.course];
    element('career-level').textContent = `${twoDigits(index + 1)} / ${EVENTS.length}`;
    element('career-event-name').textContent = event.name;
    element('career-objective').textContent = `Season ${event.season} · Race ${twoDigits(event.round)} · ${track.course.name} · ${event.goal === 1 ? 'Win the race' : `Finish in the top ${event.goal}`}`;
    element('career-condition').textContent = `${track.weather.name} · 2 LAPS / Time star: under ${formatGoal(timeGoal(track.course, index))} · ${profile.challengeCompleted[index] ? 'Challenge complete' : event.challenge.text}`;
    const firstBonus = record?.rank <= event.goal ? 'First-clear bonus earned' : `${formatCredits(event.bonus)} first-clear bonus`;
    element('career-prize').textContent = `${firstBonus}${record?.time ? ` · Best time ${formatTime(record.time)}` : ''}`;
    careerButton.textContent = `RACE LEVEL ${twoDigits(index + 1)}`;
    element('career-selected-type').textContent = `MAIN TOUR / RACE ${twoDigits(event.round)}`;
    element('career-payout-total').textContent = `+${formatCredits(95 + index * 16 + 120 + (record?.rank <= event.goal ? 0 : event.bonus)
      + (profile.challengeCompleted[index] ? 0 : event.challenge.bonus) + (!record && !profile.objectiveAwarded[index] ? 100 : 0))}`;
    element('career-payout').dataset.type = 'main';
    const locked = index > accessible;
    element('career-lock-reason').hidden = !locked;
    element('career-lock-reason').textContent = locked ? `Clear main race ${twoDigits(index)} to unlock this event.` : '';
    careerButton.disabled = weekendButton.disabled = locked;
    weekendButton.hidden = false;
    element('career-optional-objective').closest('label').hidden = false;
    careerDetails.open = true;
  }

  function selectBranch(event) {
    selectedBranch = event.id;
    const state = branchState(profile, event, EVENTS), record = state.record;
    careerMap.select(event.id);
    element('career-level').textContent = `BONUS ${event.step} / 3`;
    element('career-selected-type').textContent = `${event.routeName.toUpperCase()} / BONUS RACE ${event.step}`;
    element('career-event-name').textContent = event.name;
    element('career-objective').textContent = `${tracks[event.course].course.name} · Finish top ${event.goal} · Every finish pays ${formatCredits(branchPurse(event, 6))}–${formatCredits(branchPurse(event, 1))}`;
    element('career-condition').textContent = `${tracks[event.course].weather.name} · 2 LAPS / Time star: under ${formatGoal(branchTargetTime(event))} · ${branchContractLabel(event)}: ${record.contractPaid ? 'bonus earned' : '+' + formatCredits(event.contractBonus)}`;
    const parts = [record.firstPaid ? 'First-clear bonus earned' : `${formatCredits(event.firstBonus)} first-clear bonus`];
    if (event.routeBonus) parts.push(profile.branchRouteClaims.includes(routeId(event)) ? 'Route reward earned' : `Clear all 3 route races: +${formatCredits(event.routeBonus)}`);
    if (record.time) parts.push(`Best ${formatTime(record.time)}`);
    element('career-prize').textContent = parts.join(' · ');
    element('career-payout-total').textContent = `+${formatCredits(branchPotential(profile, event))}`;
    element('career-payout').dataset.type = 'bonus';
    element('career-lock-reason').hidden = state.unlocked;
    element('career-lock-reason').textContent = state.lock;
    careerButton.textContent = state.unlocked ? 'RACE FOR CREDITS' : 'ROUTE LOCKED';
    careerButton.disabled = !state.unlocked;
    weekendButton.hidden = true;
    element('career-optional-objective').closest('label').hidden = true;
    careerDetails.open = true;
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
  }

  for (const tab of tabs) tab.addEventListener('click', () => show(tab.dataset.garage));
  element('open-engine-bay').addEventListener('click', () => {
    show('engines');
    tabs.find((tab) => tab.dataset.garage === 'engines').focus();
  });
  element('engine-audition').addEventListener('click', () => actions.previewEngine());
  careerButton.addEventListener('click', () => selectedBranch ? actions.startBranch(selectedBranch) : actions.start(selected));
  weekendButton.addEventListener('click', () => actions.startWeekend(selected));
  resetGameButton.addEventListener('click', () => actions.resetGame());
  element('number-form').addEventListener('submit', (event) => {
    event.preventDefault();
    if (/^\d{1,2}$/.test(numberField.value)) actions.number(numberField.value.padStart(2, '0'));
  });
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
      const tune = vehicleTune({ ...profile.equipped, tyre: profile.tyre, body: profile.body, ...bodyLoadout(profile) }, profile.engineType);
      const engine = tune.powertrain;
      element('stats-title').textContent = bodySpec(profile.body).name.toUpperCase();
      element('fitted-engine').style.setProperty('--motor', engine.color);
      element('fitted-engine-name').textContent = engine.name;
      element('fitted-layout').textContent = engine.layout;
      for (const tyre of tyres) tyre.update(profile);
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
      careerMap.update(profile);
      const totalStars = profile.records.reduce((sum, record) => sum + starCount(record?.stars ?? 0), 0);
      const totalPoints = profile.championshipPoints[0] ?? 0;
      const bonusCleared = CAREER_BRANCHES.filter(event => profile.branchRecords[event.id].cleared).length;
      element('career-progress').textContent = `${accessible}/${EVENTS.length} MAIN · ${bonusCleared}/36 BONUS · ${totalStars}/${EVENTS.length * 3} ★ · ${totalPoints} TOUR PTS`;
      const tourRows = profile.championshipPoints.map((points, driver) => ({ points, driver }))
        .sort((a, b) => b.points - a.points || a.driver - b.driver)
        .map(({ points, driver }, rank) => {
          const row = document.createElement('li');
          row.classList.toggle('player', driver === 0);
          row.innerHTML = `<b>${rank + 1}</b><span>${TOUR_NAMES[driver]}</span><strong>${points} PTS</strong>`;
          return row;
        });
      element('tour-standings').replaceChildren(...tourRows);
      resetGameButton.disabled = false;
      selectCareer(selectedBranch ?? Math.min(selected, accessible));
      notice.textContent = saved ? 'LOADOUT SAVED' : 'BROWSER SAVING UNAVAILABLE · SESSION ONLY';
    },
  };
}
