import { COURSES } from './courses.js';

export const CAREER_CHAPTERS = [
  { name: 'FIRST IGNITION', subtitle: 'Every legend starts somewhere', accent: '#baff39' },
  { name: 'FIND YOUR LINE', subtitle: 'Take the road less travelled', accent: '#54ddff' },
  { name: 'FULL THROTTLE', subtitle: 'Build a name. Break away.', accent: '#ffba53' },
  { name: 'NO LIMITS', subtitle: 'Own every corner of the tour', accent: '#b5a1ff' },
  { name: 'AGAINST THE ODDS', subtitle: 'The climb gets steeper', accent: '#ff75a7' },
  { name: 'BECOME A LEGEND', subtitle: 'One last chapter. Everything to win.', accent: '#f9df82' },
];

const ROUTES = [
  { key: 'rush', name: 'Credit Run', gate: 1, names: ['Forest Payday', 'Coast to Cash', 'The Big Payout'], courses: [0, 1, 5], objectives: ['podium', 'noNitro', 'podium'] },
  { key: 'skill', name: 'Skill Contract', gate: 4, names: ['Clean Getaway', 'Precision Pays', 'Winner Takes More'], courses: [2, 3, 6], objectives: ['clean', 'noNitro', 'time'] },
];

export const CAREER_BRANCHES = CAREER_CHAPTERS.flatMap((_, chapter) => ROUTES.flatMap(route => route.names.map((name, step) => ({
  id: `career-${chapter + 1}-${route.key}-${step + 1}`, name,
  season: chapter + 1, route: route.key, routeName: route.name, step: step + 1,
  gate: chapter * 10 + route.gate, previous: step ? `career-${chapter + 1}-${route.key}-${step}` : null,
  course: chapter === 0 ? route.courses[step] : (route.courses[step] + chapter * 2) % COURSES.length,
  goal: 4 - step, firstBonus: 700 + (chapter + 1) * 300 + (step + 1) * 250,
  purse: 170 + (chapter + 1) * 90 + (step + 1) * 50,
  contract: route.objectives[step], contractBonus: 200 + (chapter + 1) * 100,
  routeBonus: step === 2 ? 1200 + (chapter + 1) * 600 : 0,
  pace: chapter === 0 ? .77 + step * .055 + (route.key === 'skill' ? .10 : 0) : 1.12 + chapter * .012 + step * .008,
  cornering: chapter === 0 ? 11 + step * .7 + (route.key === 'skill' ? 1.5 : 0) : 16.4 + chapter * .5,
  skill: chapter === 0 ? .2 + step * .12 : 1, rivalStage: chapter === 0 ? 0 : 2,
}))));

const byId = new Map(CAREER_BRANCHES.map(event => [event.id, event]));
export const careerBranch = id => byId.get(id);
export const routeId = event => `${event.season}-${event.route}`;
export const branchTargetTime = event => Math.round(COURSES[event.course].goalTime * 2 / 3 * (1.06 - (event.season - 1) * .018 - (event.step - 1) * .012));
export const branchPurse = (event, rank) => event.purse + (6 - rank) * 35;
export const branchContractLabel = event => event.contract === 'clean' ? 'Finish with one clean lap'
  : event.contract === 'noNitro' ? 'Finish without using nitro' : event.contract === 'time' ? 'Beat the target time' : 'Finish on the podium';

export function normalizeCareerBranches(raw) {
  return {
    branchRecords: Object.fromEntries(CAREER_BRANCHES.map(event => {
      const old = raw?.branchRecords?.[event.id];
      const rank = Number.isInteger(old?.rank) && old.rank >= 1 && old.rank <= 6 ? old.rank : null;
      return [event.id, { rank, time: rank && Number.isFinite(old?.time) && old.time > 0 ? old.time : null,
        stars: rank && Number.isInteger(old?.stars) ? Math.max(0, Math.min(7, old.stars)) : 0,
        cleared: rank !== null && rank <= event.goal,
        firstPaid: old?.firstPaid === true, contractPaid: old?.contractPaid === true }];
    })),
    branchRouteClaims: CAREER_BRANCHES.filter(event => event.step === 3 && Array.isArray(raw?.branchRouteClaims)
      && raw.branchRouteClaims.includes(routeId(event))).map(routeId),
  };
}

export function branchState(profile, event, events) {
  const record = profile.branchRecords?.[event.id];
  // Previously earned branch progress remains usable after a championship reset.
  const gate = profile.records[event.gate]?.rank <= events[event.gate].goal;
  const previous = event.previous && profile.branchRecords?.[event.previous]?.cleared;
  const unlocked = Boolean(record?.cleared || (event.previous ? previous : gate));
  return { unlocked, cleared: Boolean(record?.cleared), record,
    lock: unlocked ? '' : event.previous ? `Clear ${careerBranch(event.previous).name}` : `Clear main race ${String(event.gate + 1).padStart(2, '0')}` };
}

export function branchPotential(profile, event) {
  const record = profile.branchRecords?.[event.id];
  return branchPurse(event, 1) + (record?.firstPaid ? 0 : event.firstBonus)
    + (record?.contractPaid ? 0 : event.contractBonus)
    + (profile.branchRouteClaims?.includes(routeId(event)) ? 0 : event.routeBonus);
}

export function applyBranchReward(profile, race, rank, events) {
  const event = careerBranch(race.careerBranch);
  if (!event || race.branchRewarded || race.solo || race.stage !== 'race' || race.level !== null
    || race.league !== event.id || race.track.course !== COURSES[event.course]
    || !race.player.finished || !Number.isInteger(rank) || rank < 1 || rank > 6
    || !Number.isFinite(race.player.finishTime) || race.player.finishTime <= 0
    || !branchState(profile, event, events).unlocked) return null;
  race.branchRewarded = true;
  const record = profile.branchRecords[event.id], player = race.player;
  const passed = rank <= event.goal, firstClear = passed && !record.firstPaid;
  const contractMet = event.contract === 'clean' ? player.cleanLaps >= 1
    : event.contract === 'noNitro' ? player.nitroUsed === false
    : event.contract === 'time' ? player.finishTime < branchTargetTime(event) : rank <= 3;
  const contract = passed && contractMet && !record.contractPaid;
  const stars = (rank === 1 ? 1 : 0) | (player.finishTime < branchTargetTime(event) ? 2 : 0) | (race.perfectStart ? 4 : 0);
  record.rank = Math.min(record.rank ?? 6, rank);
  record.time = Math.min(record.time ?? Infinity, player.finishTime);
  record.stars |= stars;
  record.cleared ||= passed;
  record.firstPaid ||= firstClear;
  record.contractPaid ||= contract;
  const route = routeId(event);
  const routeComplete = passed && !profile.branchRouteClaims.includes(route)
    && CAREER_BRANCHES.filter(item => routeId(item) === route).every(item => profile.branchRecords[item.id].cleared);
  const routeBonus = routeComplete ? 1200 + event.season * 600 : 0;
  if (routeComplete) profile.branchRouteClaims.push(route);
  const purse = branchPurse(event, rank), firstBonus = firstClear ? event.firstBonus : 0;
  const contractBonus = contract ? event.contractBonus : 0;
  const credits = purse + firstBonus + contractBonus + routeBonus;
  profile.credits = Math.min(9_999_999, profile.credits + credits);
  return { league: 'career-branch', credits, passed, firstClear, firstBonus, purse, contract, contractBonus, routeBonus, stars,
    next: passed && event.step < 3 ? `career-${event.season}-${event.route}-${event.step + 1}` : null };
}

export function resetBranchProgress(profile) {
  for (const record of Object.values(profile.branchRecords)) {
    record.rank = record.time = null; record.stars = 0; record.cleared = false;
  }
}
