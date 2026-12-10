import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAREER_BRANCHES, applyBranchReward, branchPotential, branchPurse, branchState, branchTargetTime, careerBranch } from '../src/career-branches.js';
import { EVENTS, careerReward, careerUnlocked, normalizeProfile, resetCareerProgress } from '../src/profile.js';
import { Circuit, COURSES } from '../src/track.js';
import { makeRace } from '../src/race.js';

const event = CAREER_BRANCHES[0];
function openGate(profile, target = event.gate) {
  for (let index = careerUnlocked(profile); index <= target; index++) careerReward(profile, index, 1, 200);
}
function finish(spec = event, overrides = {}) {
  const race = makeRace(new Circuit(COURSES[spec.course]), { laps: 2, opponents: spec });
  Object.assign(race, { careerBranch: spec.id, league: spec.id, level: null, stage: 'race', perfectStart: true }, overrides);
  Object.assign(race.player, { finished: true, finishTime: branchTargetTime(spec) - 1, cleanLaps: 1, nitroUsed: false });
  return race;
}

test('legacy profiles gain 36 bonus races without altering existing money, records or inventory', () => {
  const before = normalizeProfile({ credits: 7219, owned: { engine: 4 }, equipped: { engine: 2 }, records: [{ rank: 1, course: 0, time: 200, stars: 7 }] });
  assert.equal(Object.keys(before.branchRecords).length, 36);
  assert.equal(before.credits, 7219); assert.equal(before.owned.engine, 4); assert.equal(before.records[0].time, 200);
  assert.ok(Object.values(before.branchRecords).every(record => !record.cleared && !record.firstPaid));
  assert.deepEqual(normalizeProfile(JSON.parse(JSON.stringify(before))), before);
  const invalid = normalizeProfile({ branchRecords: { [event.id]: { rank: 0, time: Infinity, stars: -2, cleared: true, firstPaid: 'yes' }, unknown: {} }, branchRouteClaims: ['fake', '1-rush', '1-rush'] });
  assert.equal(invalid.branchRecords[event.id].cleared, false); assert.equal(invalid.branchRecords[event.id].time, null);
  assert.deepEqual(invalid.branchRouteClaims, ['1-rush']);
});

test('each chapter forks into two independent chains, with main-race gates and no skipped races', () => {
  assert.equal(new Set(CAREER_BRANCHES.map(item => item.id)).size, 36);
  const profile = normalizeProfile(), second = careerBranch('career-1-rush-2'), skill = careerBranch('career-1-skill-1');
  assert.equal(branchState(profile, event, EVENTS).unlocked, false);
  assert.equal(applyBranchReward(profile, finish(), 1, EVENTS), null);
  openGate(profile);
  assert.equal(branchState(profile, event, EVENTS).unlocked, true);
  assert.equal(branchState(profile, second, EVENTS).unlocked, false);
  assert.equal(branchState(profile, skill, EVENTS).unlocked, false);
  const core = structuredClone(profile.records), frontier = careerUnlocked(profile);
  applyBranchReward(profile, finish(), 1, EVENTS);
  assert.equal(branchState(profile, second, EVENTS).unlocked, true);
  assert.equal(careerUnlocked(profile), frontier); assert.deepEqual(profile.records, core);
  openGate(profile, skill.gate);
  assert.equal(branchState(profile, skill, EVENTS).unlocked, true);
});

test('missed goals still pay a finish purse, while clears pay first and contract bonuses once', () => {
  const profile = normalizeProfile(); openGate(profile);
  const start = profile.credits, missed = applyBranchReward(profile, finish(), 6, EVENTS);
  assert.equal(missed.credits, branchPurse(event, 6)); assert.equal(missed.passed, false); assert.equal(missed.next, null);
  const race = finish(), clear = applyBranchReward(profile, race, 1, EVENTS);
  assert.equal(clear.credits, branchPotential(normalizeProfile(), event));
  assert.equal(clear.firstBonus, event.firstBonus); assert.equal(clear.contractBonus, event.contractBonus);
  assert.equal(clear.next, 'career-1-rush-2'); assert.equal(profile.branchRecords[event.id].stars, 7);
  assert.equal(profile.credits, start + missed.credits + clear.credits);
  assert.equal(applyBranchReward(profile, race, 1, EVENTS), null, 'a result cannot be rewarded twice');
  const replay = applyBranchReward(profile, finish(), 4, EVENTS);
  assert.equal(replay.credits, branchPurse(event, 4)); assert.equal(replay.firstClear, false);
  assert.equal(profile.branchRecords[event.id].rank, 1); assert.equal(profile.branchRecords[event.id].stars, 7);
});

test('contract rewards use real lap, nitro and timing metrics and can be earned on a later clear', () => {
  for (const spec of CAREER_BRANCHES.filter(item => item.season === 1)) {
    const profile = normalizeProfile(); openGate(profile, spec.gate);
    for (let step = 1; step < spec.step; step++) applyBranchReward(profile, finish(careerBranch(`career-${spec.season}-${spec.route}-${step}`)), 1, EVENTS);
    const race = finish(spec); Object.assign(race.player, { nitroUsed: true, cleanLaps: 0, finishTime: branchTargetTime(spec) + 1 });
    const failed = applyBranchReward(profile, race, 4 - spec.step + 1, EVENTS);
    if (spec.contract !== 'podium') assert.equal(failed.contractBonus, 0);
    const passed = applyBranchReward(profile, finish(spec), 1, EVENTS);
    assert.equal(passed.contractBonus, failed.contractBonus ? 0 : spec.contractBonus);
  }
});

test('route chests pay once, persist through saves and cannot be farmed by resetting Career', () => {
  const profile = normalizeProfile(); openGate(profile);
  let last;
  for (let step = 1; step <= 3; step++) last = applyBranchReward(profile, finish(careerBranch(`career-1-rush-${step}`)), 1, EVENTS);
  assert.equal(last.routeBonus, 1800); assert.deepEqual(profile.branchRouteClaims, ['1-rush']);
  const saved = normalizeProfile(JSON.parse(JSON.stringify(profile)));
  assert.equal(applyBranchReward(saved, finish(careerBranch('career-1-rush-3')), 1, EVENTS).routeBonus, 0);
  resetCareerProgress(saved); assert.ok(Object.values(saved.branchRecords).every(record => !record.cleared));
  assert.equal(saved.branchRecords[event.id].firstPaid, true); assert.deepEqual(saved.branchRouteClaims, ['1-rush']);
  openGate(saved);
  for (let step = 1; step <= 3; step++) {
    const spec = careerBranch(`career-1-rush-${step}`), reward = applyBranchReward(saved, finish(spec), 1, EVENTS);
    assert.equal(reward.credits, branchPurse(spec, 1)); assert.equal(reward.routeBonus, 0);
  }
});

test('qualifying, incomplete races, wrong circuits, solo modes and malformed ranks award nothing', () => {
  const profile = normalizeProfile(); openGate(profile); const before = structuredClone(profile);
  for (const overrides of [{ stage: 'qualifying' }, { solo: {} }, { level: 0 }, { league: null }, { careerBranch: 'unknown' }]) {
    assert.equal(applyBranchReward(profile, finish(event, overrides), 1, EVENTS), null);
  }
  const incomplete = finish(); incomplete.player.finished = false;
  assert.equal(applyBranchReward(profile, incomplete, 1, EVENTS), null);
  const wrong = finish(); wrong.track = new Circuit(COURSES[1]);
  assert.equal(applyBranchReward(profile, wrong, 1, EVENTS), null);
  for (const rank of [0, 7, NaN, 1.5]) assert.equal(applyBranchReward(profile, finish(), rank, EVENTS), null);
  assert.deepEqual(profile, before);
});

test('all 36 races can be completed and add precisely their purses and unique bonuses', () => {
  const profile = normalizeProfile(); openGate(profile, EVENTS.length - 1);
  const core = structuredClone({ records: profile.records, careerPoints: profile.careerPoints, championshipPoints: profile.championshipPoints, owned: profile.owned });
  const start = profile.credits;
  let total = 0;
  for (const spec of CAREER_BRANCHES) {
    assert.equal(branchState(profile, spec, EVENTS).unlocked, true);
    const reward = applyBranchReward(profile, finish(spec), 1, EVENTS);
    total += branchPurse(spec, 1) + spec.firstBonus + spec.contractBonus + spec.routeBonus;
    assert.equal(reward.credits, branchPurse(spec, 1) + spec.firstBonus + spec.contractBonus + spec.routeBonus);
  }
  assert.equal(profile.credits, start + total); assert.equal(profile.branchRouteClaims.length, 12);
  assert.deepEqual({ records: profile.records, careerPoints: profile.careerPoints, championshipPoints: profile.championshipPoints, owned: profile.owned }, core);
  assert.deepEqual(normalizeProfile(profile), profile);
  profile.credits = 9_999_998;
  applyBranchReward(profile, finish(), 1, EVENTS); assert.equal(profile.credits, 9_999_999);
});
