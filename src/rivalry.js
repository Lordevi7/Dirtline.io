// Recurring rival challenges and rewards.
export const RIVALS = [
  { id: 'cruz', driver: 1, name: 'M. Cruz', style: 'Late braker', fee: 6000, color: '#ffad62' },
  { id: 'vale', driver: 2, name: 'J. Vale', style: 'Patient passer', fee: 2500, color: '#62c9ff' },
  { id: 'keane', driver: 3, name: 'R. Keane', style: 'Hard charger', fee: 4500, color: '#f4a5e1' },
  { id: 'wynn', driver: 4, name: 'T. Wynn', style: 'Cautious', fee: 0, color: '#eec768' },
  { id: 'rook', driver: 5, name: 'S. Rook', style: 'Defensive', fee: 1500, color: '#ff6981' },
];
export const RIVAL_CHALLENGES = [
  { name: 'First blood', detail: 'Finish ahead in a solo race.', target: 1, credits: 350 },
  { name: 'Settle the score', detail: 'Finish ahead in 2 solo races.', target: 2, credits: 650 },
  { name: 'Clean sweep', detail: 'Finish ahead with no contacts and under 3 seconds off-course.', target: 1, credits: 1000 },
];
const bounded = (value, max = 1_000_000) => Number.isSafeInteger(value) ? Math.max(0, Math.min(max, value)) : 0;
const rival = id => RIVALS.find(driver => driver.id === id);
export const validOrder = order => Array.isArray(order) && order.length === 6 && new Set(order).size === 6 && order.every(id => Number.isInteger(id) && id >= 0 && id < 6);

export function normalizeRivalry(raw) {
  const source = raw?.rivalry;
  const records = Object.fromEntries(RIVALS.map(({ id }) => {
    const record = source?.records?.[id], stage = bounded(record?.stage, RIVAL_CHALLENGES.length);
    const wins = bounded(record?.wins), streak = Math.min(wins, bounded(record?.streak));
    return [id, { wins, losses: bounded(record?.losses), streak, bestStreak: Math.min(wins, Math.max(streak, bounded(record?.bestStreak))), stage,
      progress: stage < RIVAL_CHALLENGES.length ? bounded(record?.progress, RIVAL_CHALLENGES[stage].target - 1) : 0 }];
  }));
  const active = rival(source?.active) && records[source.active].stage < RIVAL_CHALLENGES.length ? source.active : null;
  return {
    rivalry: { active, records },
    rivalryResults: Array.isArray(raw?.rivalryResults)
      ? [...new Set(raw.rivalryResults.filter(id => typeof id === 'string' && id.length > 0 && id.length <= 100))].slice(-40)
      : [],
  };
}

export function selectRivalChallenge(profile, id) {
  if (id === null) { profile.rivalry.active = null; return true; }
  if (!rival(id) || profile.rivalry.records[id].stage >= RIVAL_CHALLENGES.length) return false;
  profile.rivalry.active = id; return true;
}

export function applyRivalryResult(profile, result) {
  if (!result?.finished || result.qualifying || !validOrder(result.order)
    || typeof result.id !== 'string' || !result.id.length || result.id.length > 100
    || profile.rivalryResults.includes(result.id)) return null;
  profile.rivalryResults = [...profile.rivalryResults, result.id].slice(-40);
  const playerRank = result.order.indexOf(0), messages = [];
  for (const driver of RIVALS) {
    const record = profile.rivalry.records[driver.id], won = playerRank < result.order.indexOf(driver.driver);
    if (won) { record.wins = Math.min(1_000_000, record.wins + 1); record.streak = Math.min(record.wins, record.streak + 1); record.bestStreak = Math.max(record.bestStreak, record.streak); }
    else { record.losses = Math.min(1_000_000, record.losses + 1); record.streak = 0; }
    if (driver.id !== result.challenge || driver.id !== profile.rivalry.active || !won) continue;
    const challenge = RIVAL_CHALLENGES[record.stage];
    if (!challenge || record.stage === 2 && !(result.contacts === 0 && Number.isFinite(result.offTrack) && result.offTrack >= 0 && result.offTrack < 3)) continue;
    record.progress++;
    if (record.progress >= challenge.target) {
      profile.credits = Math.min(9_999_999, profile.credits + challenge.credits);
      record.stage++; record.progress = 0; profile.rivalry.active = null;
      messages.push(`${driver.name}: ${challenge.name} complete! +${challenge.credits.toLocaleString('en-US')} DC`);
    } else messages.push(`${driver.name}: ${challenge.name} ${record.progress}/${challenge.target}`);
  }
  return { messages };
}
