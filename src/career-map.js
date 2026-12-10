import { EVENTS, careerUnlocked, formatCredits, starCount } from './profile.js';
import { CAREER_BRANCHES, CAREER_CHAPTERS, branchPotential, branchState, careerBranch } from './career-branches.js';
import { circuitDiagram } from './circuit-art.js';
import { setCircuitPhoto } from './race-photos.js';

const el = id => document.getElementById(id);
const nodeX = index => 132 + index * 184;
const mainY = 185;

export function createCareerMap(tracks, onSelect) {
  const viewport = el('career-events'), tabs = el('career-chapters'), seasonChoice = el('career-season');
  let profile, season = 1, selection = 0, nodes = new Map(), edges = [];
  const chapterButtons = CAREER_CHAPTERS.map((chapter, index) => {
    const button = document.createElement('button'); button.type = 'button';
    button.dataset.chapter = String(index + 1);
    button.innerHTML = `<b>${String(index + 1).padStart(2, '0')}</b><span><small>CHAPTER ${index + 1}</small><strong>${chapter.name}</strong></span><i></i>`;
    button.addEventListener('click', () => {
      const first = index * 10;
      onSelect(first);
    });
    tabs.append(button); return button;
  });
  seasonChoice.addEventListener('change', () => onSelect((Number(seasonChoice.value) - 1) * 10));
  el('career-map-prev').addEventListener('click', () => viewport.scrollBy({ left: -viewport.clientWidth * .65, behavior: motion() }));
  el('career-map-next').addEventListener('click', () => viewport.scrollBy({ left: viewport.clientWidth * .65, behavior: motion() }));
  viewport.addEventListener('scroll', updateArrows, { passive: true });
  viewport.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    if (event.key === 'Home' || event.key === 'End') viewport.scrollTo({ left: event.key === 'Home' ? 0 : viewport.scrollWidth, behavior: motion() });
    else viewport.scrollBy({ left: event.key === 'ArrowLeft' ? -184 : 184, behavior: motion() });
  });
  viewport.addEventListener('wheel', event => {
    if (event.ctrlKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY) || viewport.scrollWidth <= viewport.clientWidth) return;
    event.preventDefault(); viewport.scrollLeft += event.deltaY;
  }, { passive: false });
  new ResizeObserver(updateArrows).observe(viewport);
  function motion() { return matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'; }
  function updateArrows() {
    el('career-map-prev').disabled = viewport.scrollLeft < 2;
    el('career-map-next').disabled = viewport.scrollLeft + viewport.clientWidth >= viewport.scrollWidth - 2;
  }
  function state(ref) {
    const branch = careerBranch(ref);
    if (branch) return branchState(profile, branch, EVENTS);
    const record = profile.records[ref];
    return { unlocked: ref <= careerUnlocked(profile), cleared: record?.rank <= EVENTS[ref].goal, record };
  }
  function draw() {
    nodes = new Map(); edges = [];
    const canvas = document.createElement('div'); canvas.className = 'career-map-canvas';
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 1920 365'); svg.setAttribute('aria-hidden', 'true'); svg.classList.add('career-connections');
    canvas.append(svg);
    for (const [label, y, lane] of [['CHAMPIONSHIP', 121, 'main'], ['CREDIT RUN / EXTRA PAYOUTS', 7, 'rush'], ['SKILL CONTRACT / BONUS PAYOUTS', 239, 'skill']]) {
      const tag = document.createElement('span'); tag.className = `career-lane career-lane-${lane}`;
      tag.style.top = `${y / 365 * 100}%`; tag.textContent = label; canvas.append(tag);
    }
    const start = (season - 1) * 10;
    function node(ref, x, y) {
      const branch = careerBranch(ref), event = branch ?? EVENTS[ref];
      const button = document.createElement('button'); button.type = 'button';
      button.className = `career-card career-node ${branch ? 'career-node-bonus' : 'career-node-main'}`;
      button.dataset.careerNode = String(ref); button.dataset.route = branch?.route ?? 'main';
      if (!branch) button.dataset.level = String(ref + 1);
      button.style.left = `${x}px`; button.style.top = `${y / 365 * 100}%`;
      button.innerHTML = `<span class="career-node-top"><b>${branch ? `B${branch.step}` : String(event.round).padStart(2, '0')}</b><i></i></span><strong>${event.name}</strong><small class="career-state"></small><span class="career-node-bottom"><span class="career-stars"></span><small class="career-node-purse"></small></span>`;
      button.addEventListener('click', () => onSelect(ref));
      canvas.append(button); nodes.set(ref, { button, x, y });
    }
    for (let i = 0; i < 10; i++) node(start + i, nodeX(i), mainY);
    const branches = CAREER_BRANCHES.filter(event => event.season === season);
    for (const event of branches) node(event.id, nodeX((event.route === 'rush' ? 1 : 4) + event.step), event.route === 'rush' ? 70 : 300);
    function edge(from, to, lane) {
      const a = nodes.get(from), b = nodes.get(to);
      const path = document.createElementNS(svg.namespaceURI, 'path');
      const startX = a.x + 74, endX = b.x - 74, mid = (startX + endX) / 2;
      path.setAttribute('d', `M${startX} ${a.y} H${mid} V${b.y} H${endX}`);
      path.dataset.route = lane; svg.append(path); edges.push({ path, from, to });
    }
    for (let i = 0; i < 9; i++) edge(start + i, start + i + 1, 'main');
    for (const event of branches) {
      edge(event.previous ?? event.gate, event.id, event.route);
      if (event.step === 3) edge(event.id, start + (event.route === 'rush' ? 5 : 8), event.route);
    }
    viewport.replaceChildren(canvas); viewport.scrollLeft = 0;
    svg.setAttribute('preserveAspectRatio', 'none');
  }
  function paint() {
    if (!profile) return;
    const chapter = CAREER_CHAPTERS[season - 1], start = (season - 1) * 10;
    el('career-chapter-name').textContent = chapter.name;
    el('career-chapter-number').textContent = `CHAPTER ${String(season).padStart(2, '0')}`;
    el('career-chapter-subtitle').textContent = chapter.subtitle;
    const branchEvents = CAREER_BRANCHES.filter(event => event.season === season);
    const remaining = branchEvents.reduce((sum, event) => sum + (profile.branchRecords[event.id].firstPaid ? 0 : event.firstBonus)
      + (profile.branchRecords[event.id].contractPaid ? 0 : event.contractBonus)
      + (profile.branchRouteClaims.includes(`${event.season}-${event.route}`) ? 0 : event.routeBonus), 0);
    el('career-bonus-bank').textContent = formatCredits(remaining);
    el('career-bonus-label').textContent = remaining ? 'BONUS REWARDS TO EARN' : 'BONUSES EARNED / REPLAY FOR DC';
    const cleared = EVENTS.slice(start, start + 10).filter((event, i) => profile.records[start + i]?.rank <= event.goal).length;
    const bonusCleared = branchEvents.filter(event => profile.branchRecords[event.id].cleared).length;
    el('career-chapter-progress').textContent = `${cleared}/10 MAIN RACES · ${bonusCleared}/6 BONUS RACES`;
    el('career-chapter-fill').style.width = `${(cleared + bonusCleared) / 16 * 100}%`;
    el('stock-division').style.setProperty('--chapter-accent', chapter.accent);
    seasonChoice.value = String(season);
    chapterButtons.forEach((button, index) => {
      button.setAttribute('aria-pressed', String(index + 1 === season));
      const locked = index * 10 > careerUnlocked(profile);
      button.classList.toggle('chapter-locked', locked);
      button.querySelector('i').textContent = locked ? 'LOCKED' : index + 1 === season ? 'SELECTED' : 'OPEN';
    });
    for (const [ref, { button }] of nodes) {
      const branch = careerBranch(ref), event = branch ?? EVENTS[ref], s = state(ref);
      button.classList.toggle('is-locked', !s.unlocked); button.classList.toggle('is-cleared', s.cleared);
      button.setAttribute('aria-pressed', String(ref === selection));
      button.querySelector('.career-state').textContent = s.cleared ? `CLEARED · P${s.record.rank}` : s.unlocked ? `FINISH TOP ${event.goal}` : 'LOCKED';
      button.querySelector('.career-node-top i').textContent = s.cleared ? '✓' : !s.unlocked ? '◆' : branch ? '+' : '⚑';
      button.querySelector('.career-stars').textContent = [1, 2, 4].map(bit => (s.record?.stars ?? 0) & bit ? '★' : '☆').join('');
      button.querySelector('.career-node-purse').textContent = branch ? `+${branchPotential(profile, branch).toLocaleString('en-US')}` : `+${(s.cleared ? 95 + ref * 16 + 120 : event.bonus + 95 + ref * 16 + 120).toLocaleString('en-US')}`;
      button.setAttribute('aria-label', `${branch ? `${branch.routeName} ${branch.step}` : `Race ${event.round}`}: ${event.name}, ${!s.unlocked ? 'locked' : s.cleared ? 'cleared' : 'available'}, ${starCount(s.record?.stars ?? 0)} stars`);
    }
    for (const { path, from, to } of edges) {
      path.classList.toggle('is-cleared', state(from).cleared && state(to).cleared);
      path.classList.toggle('is-open', state(from).cleared);
    }
    updateArrows();
  }
  return {
    update(next) { profile = next; if (!nodes.size) draw(); paint(); },
    select(ref) {
      selection = ref;
      const nextSeason = careerBranch(ref)?.season ?? EVENTS[ref]?.season;
      if (nextSeason && season !== nextSeason) { season = nextSeason; draw(); }
      paint();
      const event = careerBranch(ref) ?? EVENTS[ref];
      setCircuitPhoto(el('career-event-art'), tracks[event.course].course.seed);
      el('career-track-outline').innerHTML = circuitDiagram(tracks[event.course]);
      el('career-track-name').textContent = tracks[event.course].course.name;
      el('career-event-art').dataset.route = careerBranch(ref)?.route ?? 'main';
    },
    reveal() {
      const node = nodes.get(selection); if (!node) return;
      viewport.scrollTo({ left: Math.max(0, node.x - viewport.clientWidth * .35), behavior: motion() });
    },
  };
}
