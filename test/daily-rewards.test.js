import assert from 'node:assert/strict';
import { test } from 'node:test';
import { advanceDailyRewards, calendarDay, claimDailyReward, dailyRewardState } from '../src/daily-rewards.js';
import { canUsePalette, canUseTyre, normalizeProfile, resetCareerProgress } from '../src/profile.js';

const day = (offset = 0, hour = 12) => new Date(2026, 11, 5 + offset, hour);
const login = (profile, offset = 0) => advanceDailyRewards(profile, day(offset));

test('first login grants exactly 600 DC once, including after saving and reloading', () => {
  let profile = normalizeProfile(null);
  login(profile);
  assert.equal(dailyRewardState(profile).index, 0);
  assert.equal(claimDailyReward(profile, day()).credits, 600);
  assert.equal(profile.credits, 600);
  profile = normalizeProfile(JSON.parse(JSON.stringify(profile)));
  login(profile);
  assert.equal(claimDailyReward(profile, day(0, 23)), null);
  assert.equal(profile.credits, 600);
  login(profile, 1);
  assert.equal(claimDailyReward(profile, day(1)).credits, 800);
  assert.equal(profile.credits, 1400);
});

test('missed calendar days skip their awards and never reset or catch up the sequence', () => {
  const profile = normalizeProfile(null);
  login(profile); claimDailyReward(profile, day());
  login(profile, 3);
  const state = dailyRewardState(profile);
  assert.equal(state.index, 3);
  assert.deepEqual(state.statuses.slice(0, 5), ['claimed', 'skipped', 'skipped', 'today', 'upcoming']);
  assert.equal(claimDailyReward(profile, day(3)).credits, 1000);
  assert.equal(profile.credits, 1600);
  assert.deepEqual(profile.unlockedPaints, []);
});

test('unclaimed first login also expires at midnight and multiple missed days are lost', () => {
  const profile = normalizeProfile(null);
  login(profile);
  login(profile, 4);
  assert.deepEqual(dailyRewardState(profile).statuses.slice(0, 4), Array(4).fill('skipped'));
  assert.equal(claimDailyReward(profile, day(4)).tyre, 'rally');
  assert.equal(profile.credits, 0);
  assert.ok(canUseTyre(profile, 'rally'));
});

test('exclusive paints and tyre compounds stay locked until claimed and survive normalization', () => {
  let profile = normalizeProfile({ palette: 6, tyre: 'rally' });
  assert.equal(profile.palette, 0); assert.equal(profile.tyre, 'medium');
  assert.equal(canUsePalette(profile, 6), false); assert.equal(canUseTyre(profile, 'endurance'), false);
  login(profile);
  for (const offset of [2, 4, 6, 9, 11]) claimDailyReward(profile, day(offset));
  profile = normalizeProfile(JSON.parse(JSON.stringify({ ...profile, palette: 6, tyre: 'rally' })));
  assert.deepEqual(profile.unlockedPaints, [6, 7, 8]);
  assert.deepEqual(profile.unlockedTyres, ['rally', 'endurance']);
  assert.equal(profile.palette, 6); assert.equal(profile.tyre, 'rally');
  for (const index of [6, 7, 8]) assert.ok(canUsePalette(profile, index));
  resetCareerProgress(profile);
  assert.ok(canUseTyre(profile, 'endurance'));
  assert.equal(dailyRewardState(profile).available, false);
});

test('calendar repeats every 14 days and duplicate unlocks convert into money', () => {
  const profile = normalizeProfile(null);
  login(profile); claimDailyReward(profile, day()); claimDailyReward(profile, day(2));
  login(profile, 14);
  assert.equal(dailyRewardState(profile).cycle, 2); assert.equal(dailyRewardState(profile).index, 0);
  assert.equal(claimDailyReward(profile, day(14)).credits, 600);
  const duplicate = claimDailyReward(profile, day(16));
  assert.equal(duplicate.duplicate, true); assert.equal(duplicate.credits, 1000);
  assert.deepEqual(profile.unlockedPaints, [6]);
  assert.equal(profile.credits, 2200);
});

test('local midnight, month and year boundaries advance by calendar days', () => {
  const profile = normalizeProfile(null);
  const before = new Date(2026, 11, 31, 23, 59);
  const after = new Date(2027, 0, 1, 0, 1);
  assert.equal(calendarDay(after) - calendarDay(before), 1);
  advanceDailyRewards(profile, before); claimDailyReward(profile, before);
  assert.equal(claimDailyReward(profile, after).credits, 800);
  const leap = new Date(2028, 1, 28, 12);
  assert.equal(calendarDay(new Date(2028, 2, 1, 12)) - calendarDay(leap), 2);
});

test('moving the clock backwards cannot replay awards or move the calendar back', () => {
  const profile = normalizeProfile(null);
  login(profile); claimDailyReward(profile, day()); claimDailyReward(profile, day(4));
  assert.equal(claimDailyReward(profile, day(2)), null);
  assert.equal(dailyRewardState(profile).index, 4);
  assert.equal(profile.credits, 600); assert.deepEqual(profile.unlockedPaints, []);
});

test('old and malformed saves normalize safely without losing existing progress', () => {
  const profile = normalizeProfile({ credits: 5800, palette: 3, tyre: 'wet', owned: { aero: 2 }, equipped: { aero: 2 },
    unlockedPaints: [6, 6, -1, '6', 100, null], unlockedTyres: ['rally', 'rally', 'bad'],
    dailyRewards: { startDay: -1, lastSeenDay: Infinity, claimedDays: 'bad' } });
  assert.equal(profile.credits, 5800); assert.equal(profile.palette, 3); assert.equal(profile.tyre, 'wet');
  assert.equal(profile.equipped.aero, 2); assert.deepEqual(profile.unlockedPaints, [6]);
  assert.deepEqual(profile.unlockedTyres, ['rally']); assert.equal(dailyRewardState(profile), null);
  login(profile); assert.equal(claimDailyReward(profile, day()).credits, 600);
});
