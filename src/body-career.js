import { clamp } from './math.js';

export const BODY_CHARACTER = {
  stock: { strengths: 'Forgiving control and predictable braking. A dependable early Career car.', weaknesses: 'Lower acceleration and top speed.', ability: null, exhaust: 'Factory' },
  fastback: { strengths: 'Strong launches and straight-line acceleration.', weaknesses: 'More wheelspin and wider cornering.', ability: 'Launch Surge', duration: 3, cooldown: 22, exhaust: 'Deep muscle pulses' },
  coupe: { strengths: 'Precise steering and strong asphalt grip.', weaknesses: 'Less grip on mud and rough ground.', ability: 'RAPID-SHIFT MODE', duration: 5, cooldown: 24, exhaust: 'Crisp overrun crackle' },
  ravager: { strengths: 'Loose-surface traction and stability.', weaknesses: 'Heavy feel and slower direction changes.', ability: 'Traction Burst', duration: 5, cooldown: 25, exhaust: 'Side-exit rally bark' },
};
export const BODY_BRANCHES = {
  fastback: [{ id: 'drag', name: 'Drag Pack', detail: '+launch and torque; wider turning', price: 1800 }, { id: 'touring', name: 'Touring Pack', detail: '+stability and braking; less launch', price: 1800 }],
  coupe: [{ id: 'sprint', name: 'Sprint Gearbox', detail: '+acceleration and shorter ability cooldown', price: 2400 }, { id: 'apex', name: 'Apex Chassis', detail: '+asphalt grip and steering; less torque', price: 2400 }],
  ravager: [{ id: 'rally', name: 'Rally Raid', detail: '+rough-surface grip and torque; slower rotation', price: 3200 }, { id: 'cross', name: 'Rallycross', detail: '+steering and launch; less stability', price: 3200 }],
};
export const BODY_SERIES = [
  { id: 'comet-1', body: 'fastback', name: 'Comet / Muscle Mile', course: 5, goal: 3, pace: 1.02, rivalStage: 2 },
  { id: 'comet-2', body: 'fastback', name: 'Comet / Coast Thunder', course: 6, goal: 2, pace: 1.08, rivalStage: 2 },
  { id: 'comet-duel', body: 'fastback', name: 'Cruz / Muscle Duel', course: 0, goal: 1, pace: 1.14, rivalStage: 2, duel: true, rival: 1 },
  { id: 'apex-1', body: 'coupe', name: 'Apex / Precision Lines', course: 0, goal: 3, pace: 1.05, rivalStage: 2, clean: true },
  { id: 'apex-2', body: 'coupe', name: 'Apex / Summit Accuracy', course: 7, goal: 2, pace: 1.12, rivalStage: 2, clean: true },
  { id: 'apex-duel', body: 'coupe', name: 'Vale / Precision Duel', course: 6, goal: 1, pace: 1.17, rivalStage: 2, duel: true, rival: 2, clean: true },
  { id: 'rx-1', body: 'ravager', name: 'RX / Mud Masters', course: 8, goal: 3, pace: 1.12, rivalStage: 7 },
  { id: 'rx-2', body: 'ravager', name: 'RX / Quarry Assault', course: 9, goal: 2, pace: 1.18, rivalStage: 7 },
  { id: 'rx-invitational', body: 'ravager', name: 'Ravager / Champions Invitational', course: 11, goal: 1, pace: 1.24, rivalStage: 7, elite: true, duel: true, rival: 3 },
];
export const bodySeries = id => BODY_SERIES.find(event => event.id === id);
export const BODY_REACTIONS = {
  fastback: { rival:'M. Cruz', start:'That Comet launches hard. Let us see it turn.', win:'You made that muscle car work. Bring it to my duel.', lose:'Straight-line power is only half the battle.' },
  coupe: { rival:'J. Vale', start:'An Apex? Every missed apex will show.', win:'Precise lines. You have earned a proper precision duel.', lose:'Slow your entry. Let that chassis do its job.' },
  ravager: { rival:'R. Keane', start:'A numbered RX. The champion has arrived.', win:'That RX belongs at the Champions Invitational.', lose:'A champion car still needs a champion drive.' },
};
const count = n => Number.isSafeInteger(n) ? clamp(n, 0, 1000000) : 0;
export function normalizeBodyCareer(raw) {
  return { bodyCareer: Object.fromEntries(Object.keys(BODY_BRANCHES).map(id => {
    const old = raw?.bodyCareer?.[id] ?? {};
    const branches = BODY_BRANCHES[id].map(b => b.id).filter(b => Array.isArray(old.branches) && old.branches.includes(b));
    return [id, { wins: count(old.wins), cleanLaps: count(old.cleanLaps), abilityUses: count(old.abilityUses),
      series: BODY_SERIES.filter(e => e.body === id && Array.isArray(old.series) && old.series.includes(e.id)).map(e => e.id),
      branches, build: branches.includes(old.build) ? old.build : null,
      livery: old.livery === true, works: old.works === true }];
  })) };
}
export function masteryChallenges(profile, id) {
  const m = profile.bodyCareer?.[id];
  if (!m) return [];
  return [
    { label: 'Win 3 races', progress: m.wins, target: 3, reward: 'Exclusive heritage livery' },
    { label: 'Complete 5 clean laps', progress: m.cleanLaps, target: 5, reward: 'Progress toward Works version' },
    { label: 'Use signature ability 10 times', progress: m.abilityUses, target: 10, reward: 'Signature exhaust effect' },
    { label: 'Clear both series rounds', progress: m.series.filter(s => !bodySeries(s)?.duel).length, target: 2, reward: 'Race vents, arches and wing' },
    { label: 'Win the exclusive duel / invitational', progress: m.series.some(s => bodySeries(s)?.duel) ? 1 : 0, target: 1, reward: 'Final Works version (requires all challenges)' },
  ];
}
export const masteryLevel = (profile, id) => masteryChallenges(profile, id).filter(c => c.progress >= c.target).length;
export const worksUnlocked = (profile, id) => masteryLevel(profile, id) === 5;
export function selectBodyBuild(profile, id, branch) {
  const m = profile.bodyCareer?.[id];
  if (!m || !profile.ownedBodies.includes(id)) return false;
  if (branch === null) { m.build = null; return true; }
  const spec = BODY_BRANCHES[id].find(b => b.id === branch);
  if (!spec) return false;
  if (!m.branches.includes(branch)) {
    if (profile.credits < spec.price) return false;
    profile.credits -= spec.price; m.branches.push(branch);
  }
  m.build = branch; return true;
}
export const bodyLoadout = profile => ({ bodyBuild: profile.bodyCareer?.[profile.body]?.build,
  works: Boolean(profile.bodyCareer?.[profile.body]?.works && worksUnlocked(profile, profile.body)) });
export function bodyAppearance(profile, id = profile.body) {
  const m = profile.bodyCareer?.[id], challenges = masteryChallenges(profile, id);
  return { mastery: masteryLevel(profile, id),
    exhaustDetail: challenges[2]?.progress >= 10, raceKit: challenges[3]?.progress >= 2,
    works: Boolean(m?.works && worksUnlocked(profile, id)),
    heritage: Boolean(m?.livery && challenges[0]?.progress >= 3) };
}
export function applyBodyTune(tune, id, build, works) {
  // Stock keeps the original opening-game performance. Reward bodies have useful
  // advantages with costs; neither the engine choice nor owned stages change.
  const traits = id === 'fastback' ? { torque: 1.12, topSpeed: 1.05, steering: .94, stability: .96, launchGrip: .88 }
    : id === 'coupe' ? { torque: 1.04, topSpeed: 1.035, steering: 1.10, stability: 1.04, launchGrip: 1 }
    : id === 'ravager' ? { torque: 1.07, topSpeed: 1.025, steering: .89, stability: 1.16, launchGrip: 1.08 }
    : { torque: 1, topSpeed: 1, steering: 1, stability: 1, launchGrip: 1 };
  if (build === 'drag') { traits.torque *= 1.07; traits.steering *= .97; tune.launch += 2.5; }
  if (build === 'touring') { traits.stability *= 1.12; traits.launchGrip *= 1.09; tune.launch -= .5; tune.braking = 1.08; }
  if (build === 'sprint') { tune.launch += 2.2; traits.torque *= 1.035; }
  if (build === 'apex') { traits.steering *= 1.04; traits.torque *= .97; tune.grip *= 1.05; }
  if (build === 'rally') { traits.torque *= 1.04; traits.steering *= .97; }
  if (build === 'cross') { traits.steering *= 1.09; traits.stability *= .95; tune.launch += 1.7; }
  for (const key of ['torque','steering','stability']) tune[key] *= traits[key];
  tune.topSpeed = Math.min(90, tune.topSpeed * traits.topSpeed + (works && id !== 'stock' ? .8 : 0));
  const engine = tune.powertrain;
  const oldTop = engine.gears.at(-1);
  // Match the increased body speed without changing the fitted engine's identity.
  engine.gears = engine.gears.map((cap,i,gears) => cap + Math.max(0,tune.topSpeed-oldTop) * (i/(gears.length-1))**2);
  engine.launchGrip *= traits.launchGrip;
  tune.body = id; tune.bodyBuild = build; tune.works = works;
  return tune;
}
export function bodySurfaceGrip(tune, surface, active = false) {
  const loose = ['mud','dirt','gravel','grass','snow'].includes(surface);
  if (tune.body === 'coupe') return loose ? .84 : 1.075;
  if (tune.body === 'ravager') return loose ? (active ? 1.32 : tune.bodyBuild === 'rally' ? 1.20 : 1.14) : 1;
  return 1;
}
export function stepBodyAbility(car, input, dt) {
  const a = car.ability ??= { active: 0, cooldown: 0, uses: 0 };
  a.active = Math.max(0, a.active - dt); a.cooldown = Math.max(0, a.cooldown - dt);
  const spec = BODY_CHARACTER[car.tune.body];
  if (car.tune.boostDisabled || !spec?.ability) { a.active = 0; return; }
  if (input.ability && a.cooldown === 0 && car.recovery <= 0 && !car.finished) {
    a.active = spec.duration; a.cooldown = spec.cooldown - (car.tune.bodyBuild === 'sprint' ? 4 : 0); a.uses++;
  }
}
export function applyBodyResult(profile, race, rank) {
  if (race.bodyResultApplied || race.stage === 'qualifying' || race.solo || !race.player.finished) return [];
  race.bodyResultApplied = true;
  const id = race.player.tune.body, m = profile.bodyCareer?.[id];
  if (!m || !profile.ownedBodies.includes(id)) return [];
  const before = masteryLevel(profile,id), p = race.player;
  if (rank === 1) m.wins++;
  m.cleanLaps += p.cleanLaps || 0; m.abilityUses += p.ability?.uses || 0;
  const event = bodySeries(race.league);
  const passed = event && rank <= event.goal && (!event.clean || p.contactCount === 0 && !p.collisionSerial && p.offTrackTime < .05 && !p.recoveryCount);
  if (passed && !m.series.includes(event.id)) m.series.push(event.id);
  const messages = [];
  if (event) messages.push(passed ? `${event.name} cleared · mastery saved` : `${event.name}: target P${event.goal}${event.clean ? ' with no contact, recovery or off-track' : ''}`);
  if (masteryLevel(profile,id) > before) messages.push('BODY MASTERY REWARD UNLOCKED · see Bodywork');
  if (worksUnlocked(profile,id)) messages.push('WORKS VERSION UNLOCKED · fit it in Bodywork');
  return messages;
}
