export const DAILY_REWARDS = [
  { type: 'credits', amount: 600, name: '600 DC' },
  { type: 'credits', amount: 800, name: '800 DC' },
  { type: 'paint', palette: 6, name: 'Solar paint', color: '#ffc34d', duplicate: 1000 },
  { type: 'credits', amount: 1000, name: '1,000 DC' },
  { type: 'tyre', tyre: 'rally', name: 'Rally tyres', duplicate: 1200 },
  { type: 'credits', amount: 1200, name: '1,200 DC' },
  { type: 'paint', palette: 7, name: 'Arctic paint', color: '#eff6fa', duplicate: 1000 },
  { type: 'credits', amount: 1400, name: '1,400 DC' },
  { type: 'credits', amount: 1600, name: '1,600 DC' },
  { type: 'tyre', tyre: 'endurance', name: 'Endurance tyres', duplicate: 1200 },
  { type: 'credits', amount: 1800, name: '1,800 DC' },
  { type: 'paint', palette: 8, name: 'Pulse paint', color: '#ec5baf', duplicate: 1000 },
  { type: 'credits', amount: 2200, name: '2,200 DC' },
  { type: 'credits', amount: 3000, name: '3,000 DC' },
];

const validDay = (day) => Number.isInteger(day) && day >= 0 && day < 3_000_000;
// Compare local calendar dates, including across daylight-saving changes.
export const calendarDay = (date = new Date()) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000;

export function normalizeDailyRewards(raw) {
  const startDay = validDay(raw?.startDay) ? raw.startDay : null;
  const lastSeenDay = startDay === null ? null : validDay(raw?.lastSeenDay) ? Math.max(startDay, raw.lastSeenDay) : startDay;
  const cycleStart = startDay === null ? null : startDay + Math.floor((lastSeenDay - startDay) / DAILY_REWARDS.length) * DAILY_REWARDS.length;
  const claimedDays = Array.isArray(raw?.claimedDays) ? [...new Set(raw.claimedDays.filter((day) => validDay(day)
    && cycleStart !== null && day >= cycleStart && day <= lastSeenDay))].slice(-DAILY_REWARDS.length) : [];
  return { startDay, lastSeenDay, claimedDays };
}

export function advanceDailyRewards(profile, date = new Date()) {
  const daily = profile.dailyRewards;
  const today = calendarDay(date);
  if (!Number.isFinite(today)) return false;
  const previous = daily.lastSeenDay;
  if (daily.startDay === null) daily.startDay = today;
  daily.lastSeenDay = Math.max(today, daily.lastSeenDay ?? today, daily.startDay);
  const cycleStart = daily.startDay + Math.floor((daily.lastSeenDay - daily.startDay) / DAILY_REWARDS.length) * DAILY_REWARDS.length;
  daily.claimedDays = daily.claimedDays.filter((day) => day >= cycleStart);
  return previous !== daily.lastSeenDay;
}

export function dailyRewardState(profile) {
  const { startDay, lastSeenDay, claimedDays } = profile.dailyRewards;
  if (startDay === null || lastSeenDay === null) return null;
  const elapsed = lastSeenDay - startDay;
  const index = elapsed % DAILY_REWARDS.length;
  const cycleStart = lastSeenDay - index;
  return { index, cycle: Math.floor(elapsed / DAILY_REWARDS.length) + 1,
    available: !claimedDays.includes(lastSeenDay), reward: DAILY_REWARDS[index],
    statuses: DAILY_REWARDS.map((_, slot) => claimedDays.includes(cycleStart + slot) ? 'claimed'
      : slot < index ? 'skipped' : slot === index ? 'today' : 'upcoming') };
}

export function claimDailyReward(profile, date = new Date()) {
  advanceDailyRewards(profile, date);
  const state = dailyRewardState(profile);
  if (!state?.available) return null;
  const reward = state.reward;
  let credits = reward.amount ?? 0;
  let duplicate = false;
  if (reward.type === 'paint') {
    duplicate = profile.unlockedPaints.includes(reward.palette);
    if (!duplicate) profile.unlockedPaints.push(reward.palette);
  } else if (reward.type === 'tyre') {
    duplicate = profile.unlockedTyres.includes(reward.tyre);
    if (!duplicate) profile.unlockedTyres.push(reward.tyre);
  }
  if (duplicate) credits = reward.duplicate;
  profile.credits = Math.min(9_999_999, profile.credits + credits);
  profile.dailyRewards.claimedDays.push(profile.dailyRewards.lastSeenDay);
  return { ...reward, credits, duplicate };
}
