import { clamp } from './math.js';
import { COURSES } from './courses.js';
import { DEFAULT_ENGINE, ENGINES, engineChoice, TORQUE_PER_DRIVE_UNIT } from './engines.js';
import { resetLegacyProgress, SAVE_KEY } from './progression.js';
import { normalizeDailyRewards } from './daily-rewards.js';
import { normalizePuristRecord } from './purist.js';
import { bodyAero, bodySpec, normalizeBodies } from './bodies.js';
import { normalizeDriverProgress } from './driver-progress.js';
import { normalizeLivery } from './livery.js';
import { normalizeCrew } from './career-crew.js';
import { normalizeExperience } from './experience.js';
import { normalizeQuickRecords } from './quick-records.js';

export const CURRENCY = 'Dirt Credits';
export const KMPH = 3.6;
export const TURBO_KMPH = 19.3;
export const PEAK_SPEED = 90;

export const TYRE_COMPOUNDS = {
  soft: { name: 'SOFT', price: 200, dryGrip: 1.08, wetGrip: 0.73, wearRate: 1.75, optimum: 92 },
  medium: { name: 'MEDIUM', price: 200, dryGrip: 1.03, wetGrip: 0.89, wearRate: 1, optimum: 84 },
  hard: { name: 'HARD', price: 200, dryGrip: 0.98, wetGrip: 0.96, wearRate: 0.61, optimum: 76 },
  wet: { name: 'WET', price: 200, dryGrip: 0.92, wetGrip: 1.12, wearRate: 0.92, optimum: 70 },
  rally: { name: 'RALLY', dryGrip: 1.04, wetGrip: 1.02, wearRate: 0.82, optimum: 80, rewardDay: 5 },
  endurance: { name: 'ENDURANCE', dryGrip: 1.02, wetGrip: 0.97, wearRate: 0.47, optimum: 78, rewardDay: 10 },
};

export const PARTS = {
  handling: { name: 'Handling', detail: 'More control, stronger lateral grip and quicker slide recovery for less drifting.', prices: [280, 670, 1140, 1580, 2040, 2530, 3060] },
  engine: { name: 'Engine', detail: 'More torque through the rev range and a higher top speed.', prices: [340, 740, 1270, 1710, 2210, 2760, 3340] },
  acceleration: { name: 'Acceleration', detail: 'Shorter final drive for harder launches and faster corner exits.', prices: [260, 620, 1050, 1470, 1900, 2380, 2880] },
  aero: { name: 'Aerodynamics', detail: 'Each bodywork stage increases top speed, cuts drag and adds downforce for faster, planted cornering.', prices: [360, 780, 1340, 1840, 2380, 2970, 3600],
    levels: ['Stock body', 'Splitter + wing', 'Widebody + diffuser', 'Canards + race wing', 'GT fender package', 'Ground-effect kit', 'Time-attack aero', 'Dirtline works kit'] },
  turbo: { name: 'Turbo', detail: 'Spools above 19.3 kmph under throttle. Higher stages build boost faster, pull harder and raise speed on straights.', prices: [320, 710, 1190, 1640, 2120, 2650, 3210] },
  nitro: { name: 'Nitro', detail: 'Tap Tab to switch nitro on; tap again to stop. Upgrades increase power and tank size. Braking cancels it.', prices: [300, 680, 1130, 1570, 2030, 2540, 3070] },
  supercharger: { name: 'Supercharger', detail: 'Instant torque at any speed. Added wheelspin and heavier steering under power.', prices: [400, 870, 1370, 1840, 2340, 2880, 3450] },
};

export const PALETTES = [
  { name: 'Trail', paint: '#183d50', accent: '#dcff52', ink: '#17241e' },
  { name: 'Ember', paint: '#a73027', accent: '#ffbc68', ink: '#3b1a1b' },
  { name: 'Glacier', paint: '#205caf', accent: '#8decff', ink: '#14263d' },
  { name: 'Orchid', paint: '#643e8e', accent: '#ffb2e9', ink: '#2c1d3e' },
  { name: 'Parchment', paint: '#dad3b9', accent: '#ff7653', ink: '#353330' },
  { name: 'Night', paint: '#292d36', accent: '#60eac3', ink: '#151824' },
  { name: 'Solar', paint: '#e8a82f', accent: '#fff3bd', ink: '#503516', rewardDay: 3 },
  { name: 'Arctic', paint: '#e7eef4', accent: '#69d9f3', ink: '#34445a', rewardDay: 7 },
  { name: 'Pulse', paint: '#c53481', accent: '#c8f76a', ink: '#481a41', rewardDay: 12 },
  { name: 'Copperflare', paint: '#ef5b2b', accent: '#b6edff', ink: '#141c24' },
];

export const canUsePalette = (profile, index) => Boolean(PALETTES[index]) && (!PALETTES[index].rewardDay || profile.unlockedPaints.includes(index));
export const canUseTyre = (profile, id) => Object.hasOwn(TYRE_COMPOUNDS, id) && (!TYRE_COMPOUNDS[id].rewardDay || profile.unlockedTyres.includes(id));
export const ownsTyre = (profile, id) => canUseTyre(profile, id) && (Boolean(TYRE_COMPOUNDS[id].rewardDay) || profile.ownedTyres.includes(id));

const CHALLENGES = [
  { type: 'clean', text: 'Track-specific challenge: finish clean with under 3 seconds off-course', bonus: 180 },
  { type: 'overtakes', text: 'Track-specific challenge: make at least 2 clean overtakes', bonus: 180 },
  { type: 'tyres', text: 'Track-specific challenge: finish with less than 45% tyre wear', bonus: 180 },
  { type: 'tyres', text: 'Track-specific challenge: finish with less than 45% tyre wear', bonus: 180 },
  { type: 'clean', text: 'Track-specific challenge: finish clean with under 3 seconds off-course', bonus: 220 },
  { type: 'overtakes', text: 'Track-specific challenge: make at least 2 clean overtakes', bonus: 220 },
  { type: 'tyres', maxWear: 0.50, text: 'Track-specific challenge: finish with less than 50% tyre wear', bonus: 240 },
  { type: 'clean', text: 'Track-specific challenge: finish clean with under 3 seconds off-course', bonus: 260 },
  { type: 'overtakes', overtakes: 3, text: 'Track-specific challenge: make at least 3 clean overtakes', bonus: 280 },
  { type: 'clean', text: 'Championship challenge: finish clean with under 3 seconds off-course', bonus: 350 },
];

const SEASON_ONE_EVENTS = [
  { name: 'Rookie Run', course: 0, goal: 4, pace: 0.72, cornering: 10.0, bonus: 360 },
  { name: 'Creek Shakedown', course: 1, goal: 4, pace: 0.77, cornering: 10.7, bonus: 450 },
  { name: 'Ironwood Climb', course: 2, goal: 3, pace: 0.82, cornering: 11.4, bonus: 550 },
  { name: 'Floodplain Trial', course: 3, goal: 3, pace: 0.87, cornering: 12.1, bonus: 660 },
  { name: 'Copper Showdown', course: 5, goal: 3, pace: 0.92, cornering: 12.9, bonus: 790 },
  { name: 'Twilight Cup', course: 6, goal: 2, pace: 0.97, cornering: 13.7, bonus: 930 },
  { name: 'Frostline Open', course: 4, goal: 2, pace: 1.02, cornering: 14.5, bonus: 1080 },
  { name: 'Rain Masters', course: 3, goal: 2, pace: 1.07, cornering: 15.3, bonus: 1240 },
  { name: 'Ridge Masters', course: 0, goal: 1, pace: 1.12, cornering: 16.1, bonus: 1420 },
  { name: 'Dirtline Championship', course: 6, goal: 1, pace: 1.17, cornering: 17.0, bonus: 1650 },
].map((event, index) => ({ ...event, skill: index / 9, challenge: CHALLENGES[index], season: 1, round: index + 1 }));

const LATER_EVENT_NAMES = [
  ['Gravelheart Opener', 'Cedar Ridge Run', 'Stonecut Climb', 'Muddy Mile', 'Copperhead Heat', 'Lantern Chase', 'Frostline Dash', 'Pinewall Sprint', 'Iron Gate Duel', 'Granite Crown Showdown'],
  ['High Country Start', 'Red Creek Rally', 'Switchback 200', 'Marshland Charge', 'Basin Night Run', 'Coastline Clash', 'Whiteout Trial', 'Canyon Cut', 'Summit Stampede', 'Blackwater Delta Final'],
  ['Dust Devil 100', 'Timberline Cup', 'Bluewater Run', 'Ash Ridge Heat', 'The Long Switch', 'Rainbreak Rally', 'Copper Creek 250', 'Black Pine Sprint', 'Thunder Pass', 'Red Quarry Finale'],
  ['Northstar Opener', 'Dry Gulch Dash', 'Razorback Run', 'Silver Lake Trial', 'Red Mesa 200', 'Midnight at Lantern', 'Cedar Crown Clash', 'The Icebound 300', 'Highwall Stampede', 'Glacier Switchback Final'],
  ['Last Chance 100', 'Granite Run', 'Floodline Fight', 'Crown Ridge Trial', 'Ashfall 250', 'Coastal Breaker', 'Whitecap Rally', 'Deadman Descent', 'Final Heat', 'Apex Divide Grand Prix'],
];

export const EVENTS = [
  ...SEASON_ONE_EVENTS,
  ...LATER_EVENT_NAMES.flatMap((names, seasonOffset) => names.map((name, roundIndex) => {
    const season = seasonOffset + 2;
    const round = roundIndex + 1;
    const index = (season - 1) * 10 + round - 1;
    const course = round === 10 ? 7 + seasonOffset : (season * 3 + round * 2) % 7;
    const pace = 1.17 + (index - 9) * 0.0009;
    return {
      name, season, round, course,
      rivalStage: season === 6 && round === 10 ? 7 : 2,
      elite: season === 6 && round === 10,
      goal: Math.max(1, 4 - Math.floor((round - 1) / 3)),
      pace,
      cornering: 17 + (index - 9) * 0.055,
      skill: 1,
      bonus: 1050 + season * 180 + round * 75,
      challenge: CHALLENGES[round - 1],
    };
  })),
];

export const STARS = [
  { bit: 1, label: 'First place' },
  { bit: 2, label: 'Beat the time target' },
  { bit: 4, label: 'Perfect Start' },
];

export function timeGoal(course, level = null) {
  if (level === null) return course.goalTime;
  const round = level % 10;
  const season = Math.floor(level / 10);
  return Math.round(course.goalTime * (1.047 - round * 0.0105 - season * 0.022));
}

export function scoreStars(rank, seconds, target, perfectStart) {
  return (rank === 1 ? 1 : 0) | (seconds < target ? 2 : 0) | (perfectStart ? 4 : 0);
}

export const starCount = (mask) => STARS.filter(({ bit }) => (mask & bit) !== 0).length;

const POINTS_BY_RANK = [100, 75, 60, 50, 40, 30];

function championshipPoints(results) {
  const points = Array(6).fill(0);
  for (const order of results) {
    if (!Array.isArray(order)) continue;
    order.forEach((driver, rank) => { points[driver] += POINTS_BY_RANK[rank] ?? 0; });
  }
  return points;
}

export function challengeComplete(challenge, metrics = {}) {
  if (!challenge) return false;
  if (challenge.type === 'clean') return (metrics.contactCount ?? 0) === 0 && (metrics.offTrackTime ?? 0) < 3;
  if (challenge.type === 'overtakes') return (metrics.overtakes ?? 0) >= (challenge.overtakes ?? 2);
  if (challenge.type === 'tyres') return (metrics.tyreWear ?? 1) < (challenge.maxWear ?? 0.45);
  return false;
}

// A fresh, release-only save resets old purchases and progress once, then
// preserves everything earned from this reset onward.
const STORAGE_KEY = SAVE_KEY;
const validLevels = (value, max) => Number.isInteger(value) ? clamp(value, 0, max) : 0;
export const formatCredits = (credits) => `${credits.toLocaleString('en-US')} DC`;

export function normalizeProfile(raw) {
  const owned = {};
  const equipped = {};
  for (const [key, part] of Object.entries(PARTS)) {
    owned[key] = validLevels(raw?.owned?.[key], part.prices.length);
    equipped[key] = validLevels(raw?.equipped?.[key], owned[key]);
  }
  const records = EVENTS.map((event, index) => {
    const record = raw?.records?.[index];
    if (!Number.isInteger(record?.rank) || record.rank < 1 || record.rank > 6) return null;
    // Older saves recorded alternating Pine Ridge and Cedar Creek. Keep their unlocks,
    // but don't compare an old time with the new route's target.
    const legacy = record.course === undefined;
    const sameCourse = (legacy ? index % 2 : record.course) === event.course;
    const time = sameCourse && Number.isFinite(record.time) && record.time > 0 ? record.time : null;
    const stars = !sameCourse ? 0 : legacy
      ? scoreStars(record.rank, time ?? Infinity, timeGoal(COURSES[event.course], index), false)
      : validLevels(record.stars, 7);
    return { rank: record.rank, time, course: event.course, stars };
  });
  const ownedEngines = Array.isArray(raw?.ownedEngines)
    ? [...new Set(raw.ownedEngines.filter((id) => Object.hasOwn(ENGINES, id)))]
    : [DEFAULT_ENGINE];
  if (!ownedEngines.includes(DEFAULT_ENGINE)) ownedEngines.unshift(DEFAULT_ENGINE);
  const requestedEngine = engineChoice(raw?.engineType);
  const championshipResults = EVENTS.map((_, index) => {
    const order = raw?.championshipResults?.[index];
    return Array.isArray(order) && order.length === 6 && new Set(order).size === 6
      && order.every((driver) => Number.isInteger(driver) && driver >= 0 && driver < 6) ? [...order] : null;
  });
  const unlockedPaints = Array.isArray(raw?.unlockedPaints) ? [...new Set(raw.unlockedPaints.filter((index) => Number.isInteger(index) && PALETTES[index]?.rewardDay))] : [];
  const unlockedTyres = Array.isArray(raw?.unlockedTyres) ? [...new Set(raw.unlockedTyres.filter((id) => Object.hasOwn(TYRE_COMPOUNDS, id) && TYRE_COMPOUNDS[id].rewardDay))] : [];
  const requestedPalette = validLevels(raw?.palette, PALETTES.length - 1);
  // Retire the old reward body's orange factory finish once, preserving later paint
  // selections and every other body's saved livery.
  const oldRewardFinish = raw?.body === 'vesper' && requestedPalette === 9 && raw?.vesperLiveryVersion !== 1 && raw?.rewardLiveryVersion !== 1;
  const palette = !oldRewardFinish && canUsePalette({ unlockedPaints }, requestedPalette) ? requestedPalette : 0;
  const ownedTyres = Array.isArray(raw?.ownedTyres)
    ? [...new Set(raw.ownedTyres.filter((id) => Object.hasOwn(TYRE_COMPOUNDS, id) && !TYRE_COMPOUNDS[id].rewardDay))]
    : ['medium'];
  if (!ownedTyres.includes('medium')) ownedTyres.unshift('medium');
  // Keep the standard compound fitted in saves made before tyre purchases existed.
  if (!Array.isArray(raw?.ownedTyres) && Object.hasOwn(TYRE_COMPOUNDS, raw?.tyre)
    && !TYRE_COMPOUNDS[raw.tyre].rewardDay && !ownedTyres.includes(raw.tyre)) ownedTyres.push(raw.tyre);
  const tyre = ownsTyre({ unlockedTyres, ownedTyres }, raw?.tyre) ? raw.tyre : 'medium';
  return {
    ...normalizeBodies(raw),
    ...normalizeDriverProgress(raw),
    ...normalizeCrew(raw),
    ...normalizeExperience(raw),
    quickRecords: normalizeQuickRecords(raw?.quickRecords, COURSES.length),
    livery: normalizeLivery(raw?.livery),
    credits: Number.isSafeInteger(raw?.credits) ? clamp(raw.credits, 0, 9_999_999) : 0,
    palette, rewardLiveryVersion: 1,
    dailyRewards: normalizeDailyRewards(raw?.dailyRewards),
    unlockedPaints, unlockedTyres, ownedTyres,
    number: typeof raw?.number === 'string' && /^\d{1,2}$/.test(raw.number) ? raw.number.padStart(2, '0') : '27',
    engineType: ownedEngines.includes(requestedEngine) ? requestedEngine : DEFAULT_ENGINE,
    racesCompleted: Number.isSafeInteger(raw?.racesCompleted) ? clamp(raw.racesCompleted, 0, 1_000_000) : 0,
    ownedEngines,
    puristRecord: normalizePuristRecord(raw?.puristRecord),
    puristSetup: raw?.puristSetup && (ownedEngines.includes(raw.puristSetup.engineType) || raw.puristSetup.engineType === 'electric') ? {
      engineType: engineChoice(raw.puristSetup.engineType),
      equipped: Object.fromEntries(Object.keys(PARTS).map((key) => [key, validLevels(raw.puristSetup.equipped?.[key], owned[key])])),
    } : null,
    careerPoints: EVENTS.map((_, index) => validLevels(raw?.careerPoints?.[index], 100)),
    challengeCompleted: EVENTS.map((_, index) => Boolean(raw?.challengeCompleted?.[index])),
    championshipResults,
    championshipPoints: championshipPoints(championshipResults),
    tyre,
    owned, equipped, records,
  };
}

export function readProfile() {
  try {
    resetLegacyProgress();
    const stored = localStorage.getItem(STORAGE_KEY);
    const profile = normalizeProfile(JSON.parse(stored));
    // Rewrite migrated saves so removed settings and contracts leave storage too.
    if (stored !== null && stored !== JSON.stringify(profile)) saveProfile(profile);
    return profile;
  } catch {
    return normalizeProfile(null);
  }
}

export function setEngine(profile, id) {
  if (!Object.hasOwn(ENGINES, id)) return false;
  if (!profile.ownedEngines.includes(id)) {
    const price = ENGINES[id].price;
    if (!Number.isSafeInteger(price) || price > profile.credits) return false;
    profile.credits -= price;
    profile.ownedEngines.push(id);
  }
  profile.engineType = id;
  return true;
}

export function setTyre(profile, id) {
  if (!canUseTyre(profile, id)) return false;
  if (!ownsTyre(profile, id)) {
    const price = TYRE_COMPOUNDS[id].price;
    if (!Number.isSafeInteger(price) || price > profile.credits) return false;
    profile.credits -= price;
    profile.ownedTyres.push(id);
  }
  profile.tyre = id;
  return true;
}

export function saveProfile(profile) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
    return true;
  } catch {
    return false;
  }
}

export function setPart(profile, key, level) {
  if (!Object.hasOwn(PARTS, key)) return false;
  if (key === 'aero' && Number.isInteger(bodySpec(profile.body).fixedAero)) return false;
  const part = PARTS[key];
  if (!Number.isInteger(level) || level < 0 || level > part.prices.length) return false;
  const owned = profile.owned[key];
  if (level > owned) {
    const cost = part.prices[level - 1];
    if (level !== owned + 1 || cost > profile.credits) return false;
    profile.credits -= cost;
    profile.owned[key] = level;
  }
  profile.equipped[key] = level;
  return true;
}

export function careerUnlocked(profile) {
  let frontier = 0;
  while (frontier < EVENTS.length && profile.records[frontier]?.rank <= EVENTS[frontier].goal) frontier++;
  return frontier;
}

export function resetCareerProgress(profile) {
  profile.racesCompleted = 0;
  profile.records = EVENTS.map(() => null);
  profile.careerPoints = EVENTS.map(() => 0);
  profile.challengeCompleted = EVENTS.map(() => false);
  profile.championshipResults = EVENTS.map(() => null);
  profile.championshipPoints = Array(6).fill(0);
  profile.team.results = EVENTS.map(() => null);
}

// Quick-race rivals develop between completed races; Career rivals scale by event level.
// Their equipment never follows the player's build.
export function raceOpponents(profile, level = null) {
  const careerEvent = Number.isInteger(level) ? EVENTS[level] : null;
  const base = careerEvent ?? { pace: 1, cornering: 13.6, skill: 0.54 };

  // Career difficulty belongs to the selected event. Previously, completed races
  // pushed every event toward championship pace, which made Rookie Run too hard
  // after a few quick races. Quick races can still become a little more demanding
  // over time, but career levels keep their own predictable progression.
  const experience = clamp((profile?.racesCompleted ?? 0) / 18, 0, 1);
  const skill = careerEvent ? base.skill : base.skill + (1 - base.skill) * experience;
  return { ...base, skill,
    pace: careerEvent ? base.pace : Math.max(base.pace, 0.82 + skill * 0.22),
    cornering: careerEvent ? base.cornering : Math.max(base.cornering, 12.2 + skill * 2.4) };
}

export function careerReward(profile, level, rank, time, perfectStart = false, metrics = null) {
  if (!Number.isInteger(level) || !EVENTS[level] || level > careerUnlocked(profile) || !Number.isInteger(rank) || rank < 1 || rank > 6 || !Number.isFinite(time) || time <= 0) return null;
  const { goal, bonus, course } = EVENTS[level];
  const old = profile.records[level];
  const passed = rank <= goal;
  const firstClear = passed && !(old?.rank <= goal);
  const event = EVENTS[level];
  const challenge = !profile.challengeCompleted[level] && challengeComplete(event.challenge, metrics ?? {});
  const challengeBonus = challenge ? event.challenge.bonus : 0;
  if (challenge) profile.challengeCompleted[level] = true;
  const credits = 95 + level * 16 + (6 - rank) * 24 + (firstClear ? bonus : 0) + challengeBonus;
  profile.credits = Math.min(9_999_999, profile.credits + credits);
  const stars = scoreStars(rank, time, timeGoal(COURSES[course], level), perfectStart);
  profile.records[level] = { rank: Math.min(old?.rank ?? 6, rank), time: Math.min(old?.time ?? Infinity, time), course, stars: (old?.stars ?? 0) | stars };
  profile.careerPoints[level] = Math.max(profile.careerPoints[level] ?? 0, POINTS_BY_RANK[rank - 1]);
  const order = metrics?.standings;
  if (Array.isArray(order) && order.length === 6 && new Set(order).size === 6
    && order.every((driver) => Number.isInteger(driver) && driver >= 0 && driver < 6)) {
    const previousOrder = profile.championshipResults[level];
    if (!previousOrder || order.indexOf(0) < previousOrder.indexOf(0)) profile.championshipResults[level] = [...order];
    profile.championshipPoints = championshipPoints(profile.championshipResults);
  }
  return { credits, passed, firstClear, challenge, challengeBonus, points: profile.careerPoints[level] };
}

export function vehicleTune({ handling = 0, engine = 0, acceleration = 0, aero = 0, turbo = 0, nitro = 0, supercharger = 0, tyre = 'medium', body = 'stock' } = {}, type = DEFAULT_ENGINE) {
  aero = bodyAero(body, aero);
  const id = engineChoice(type);
  const powertrain = { id, ...ENGINES[id] };
  const topSpeed = Math.min(PEAK_SPEED, powertrain.topSpeed + engine * 2.5 + aero * 1.6);
  // Extend the upper gears with speed upgrades so the old redline cannot cap the car.
  powertrain.gears = powertrain.gears.map((cap, index, gears) =>
    cap + (topSpeed - powertrain.topSpeed) * (index / (gears.length - 1)) ** 2);
  const engineTorque = powertrain.torque + engine * 25;
  const superTorque = supercharger * 2.5;
  return {
    upgrades: { handling, engine, acceleration, aero, turbo, nitro, supercharger },
    aero, powertrain, tyre: TYRE_COMPOUNDS[tyre] ?? TYRE_COMPOUNDS.medium,
    width: 1 + aero * 0.036,
    steering: powertrain.steering * (1 + handling * 0.045),
    powerSteerLoss: supercharger * 0.036,
    grip: powertrain.grip * (1 + handling * 0.060),
    stability: 1 + handling * 0.12,
    spring: 138 + handling * 17,
    drag: 1 - aero * 0.076,
    downforce: aero * 0.049,
    torqueNm: engineTorque + superTorque * TORQUE_PER_DRIVE_UNIT,
    torque: engineTorque / (TORQUE_PER_DRIVE_UNIT * powertrain.mass),
    launch: acceleration * 2.1,
    topSpeed,
    turbo: (1.8 + turbo * 1.52) * powertrain.turboGain,
    superTorque,
    nitroPower: 7.7 + nitro * 1.48,
    nitroCapacity: 2.8 + nitro * 0.97,
    nitroDuration: 1.65 + nitro * 0.17,
  };
}
