// Driver indices are the persistent six-car single-player identities, regardless of grid order.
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
export const TEAM_POINTS = [100, 75, 60, 50, 40, 30];
export const TEAM_NAMES = ['Your team', 'Ridge Union', 'Summit Motorsport'];
const bounded = (value, max = 1_000_000) => Number.isSafeInteger(value) ? Math.max(0, Math.min(max, value)) : 0;
const rival = id => RIVALS.find(driver => driver.id === id);
export const validOrder = order => Array.isArray(order) && order.length === 6 && new Set(order).size === 6 && order.every(id => Number.isInteger(id) && id >= 0 && id < 6);
const validName = value => typeof value === 'string' && /^[\p{L}\p{N} .'-]{1,24}$/u.test(value.trim()) && /[\p{L}\p{N}]/u.test(value);
function pointsFor(order, teammate) {
  const other = RIVALS.filter(r => r.driver !== teammate.driver).map(r => r.driver);
  return [[0, teammate.driver], other.slice(0, 2), other.slice(2)].map(pair => pair.reduce((sum, id) => sum + TEAM_POINTS[order.indexOf(id)], 0));
}
export function normalizeCrew(raw) {
  const source = raw?.rivalry;
  const records = Object.fromEntries(RIVALS.map(({ id }) => {
    const record = source?.records?.[id], stage = bounded(record?.stage, RIVAL_CHALLENGES.length);
    const wins = bounded(record?.wins), streak = Math.min(wins, bounded(record?.streak));
    return [id, { wins, losses: bounded(record?.losses), streak, bestStreak: Math.min(wins, Math.max(streak, bounded(record?.bestStreak))), stage,
      progress: stage < RIVAL_CHALLENGES.length ? bounded(record?.progress, RIVAL_CHALLENGES[stage].target - 1) : 0 }];
  }));
  const recruits = RIVALS.filter(r => Array.isArray(raw?.team?.recruits) && raw.team.recruits.includes(r.id)).map(r => r.id);
  const teammate = recruits.includes(raw?.team?.teammate) ? raw.team.teammate : null;
  const active = rival(source?.active) && source.active !== teammate && records[source.active].stage < RIVAL_CHALLENGES.length ? source.active : null;
  const results = Array.from({ length: 60 }, (_, index) => {
    const entry = raw?.team?.results?.[index], mate = rival(entry?.teammate);
    return mate && recruits.includes(mate.id) && validOrder(entry.order) ? { teammate: mate.id, order: [...entry.order] } : null;
  });
  return { rivalry: { active, records }, team: { name: validName(raw?.team?.name) ? raw.team.name.trim() : 'Trail Works', teammate, recruits, results },
    crewResults: Array.isArray(raw?.crewResults) ? [...new Set(raw.crewResults.filter(id => typeof id === 'string' && id.length > 0 && id.length <= 100))].slice(-40) : [] };
}
export function selectRivalChallenge(profile, id) {
  if (id === null) { profile.rivalry.active = null; return true; }
  if (!rival(id) || profile.team.teammate === id || profile.rivalry.records[id].stage >= RIVAL_CHALLENGES.length) return false;
  profile.rivalry.active = id; return true;
}
export function recruitTeammate(profile, id) {
  if (id === null) { profile.team.teammate = null; return true; }
  const driver = rival(id); if (!driver) return false;
  if (!profile.team.recruits.includes(id)) {
    if (profile.credits < driver.fee) return false;
    profile.credits -= driver.fee; profile.team.recruits.push(id);
  }
  profile.team.teammate = id;
  if (profile.rivalry.active === id) profile.rivalry.active = null;
  return true;
}
export function renameTeam(profile, name) {
  if (!validName(name)) return false;
  profile.team.name = name.trim(); return true;
}
export function teamDrivers(drivers, profile, livery) {
  const mate = rival(profile.team.teammate);
  return drivers.map((driver, index) => ({ ...driver, ...(mate?.driver === index ? {
    ...livery, body: driver.body, number: driver.number, style: `${driver.style} / Teammate`,
  } : {}), team: mate ? index === 0 || index === mate.driver ? 0 : RIVALS.filter(r => r.driver !== mate.driver).findIndex(r => r.driver === index) < 2 ? 1 : 2 : null }));
}
export function teamStandings(profile, season = 1) {
  const start = (Math.max(1, Math.min(6, Number.isInteger(season) ? season : 1)) - 1) * 10;
  const results = profile.team.results.slice(start, start + 10).filter(Boolean);
  const points = [0, 0, 0];
  for (const entry of results) pointsFor(entry.order, rival(entry.teammate)).forEach((value, id) => { points[id] += value; });
  return { rounds: results.length, rows: TEAM_NAMES.map((name, id) => ({ id, name: id === 0 ? profile.team.name : name, points: points[id] }))
    .sort((a, b) => b.points - a.points || a.id - b.id) };
}
export function applyCrewResult(profile, result) {
  if (!result?.finished || result.qualifying || result.multiplayer || !validOrder(result.order)
    || typeof result.id !== 'string' || !result.id.length || result.id.length > 100 || profile.crewResults.includes(result.id)
    || result.level !== null && (!Number.isInteger(result.level) || result.level < 0 || result.level >= 60)) return null;
  profile.crewResults = [...profile.crewResults, result.id].slice(-40);
  const playerRank = result.order.indexOf(0), messages = [], career = result.level !== null;
  const mate = career && result.teammate === profile.team.teammate ? rival(result.teammate) : null;
  for (const driver of RIVALS) {
    if (driver.id === mate?.id) continue;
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
  let team = null;
  if (mate) {
    const points = pointsFor(result.order, mate), previous = profile.team.results[result.level];
    const oldPoints = previous ? pointsFor(previous.order, rival(previous.teammate))[0] : 0;
    if (points[0] > oldPoints) profile.team.results[result.level] = { teammate: mate.id, order: [...result.order] };
    team = { earned: Math.max(0, points[0] - oldPoints), points: Math.max(oldPoints, points[0]), teammateRank: result.order.indexOf(mate.driver) + 1 };
    messages.push(`${profile.team.name}: ${team.points} team points for this round (${team.earned ? `+${team.earned}` : 'best retained'}) / ${mate.name} P${team.teammateRank}`);
  }
  return { messages, team };
}
