export const MILESTONES = [
  ...Array.from({ length: 6 }, (_, index) => ({ id: `season-${index + 1}`, name: `Season ${index + 1} graduate`, season: index + 1,
    target: 10, credits: (index + 1) * 1000, body: index === 0 ? 'fastback' : index === 3 ? 'coupe' : index === 5 ? 'ravager' : null })),
  ...[30, 90, 180].map((stars, index) => ({ id: `stars-${stars}`, name: `${stars} career stars`, stars, target: stars, credits: [1500, 4000, 10000][index] })),
];
export const SPONSORS = [
  { id: 'finish', name: 'Trail Supply', detail: 'Finish 3 solo races.', type: 'finish', target: 3, credits: 900 },
  { id: 'podium', name: 'Apex Oil', detail: 'Finish on the podium in 2 solo races.', type: 'podium', target: 2, credits: 1200 },
  { id: 'win', name: 'Comet Racing', detail: 'Win 2 solo races.', type: 'win', target: 2, credits: 2000 },
  { id: 'clean', name: 'Clearline', detail: 'Finish a solo race with no contacts and under 3 seconds off-course.', type: 'clean', target: 1, credits: 1000 },
  { id: 'launch', name: 'Greenlight', detail: 'Finish a solo race with a Perfect Start.', type: 'launch', target: 1, credits: 800 },
];
const count = (value, max) => Number.isSafeInteger(value) ? Math.max(0, Math.min(max, value)) : 0;
export function normalizeDriverProgress(raw) {
  const claimedMilestones = MILESTONES.filter(m => Array.isArray(raw?.claimedMilestones) && raw.claimedMilestones.includes(m.id)).map(m => m.id);
  const contracts = Object.fromEntries(SPONSORS.map(s => [s.id, count(raw?.contracts?.[s.id], s.target)]));
  const completedContracts = SPONSORS.filter(s => Array.isArray(raw?.completedContracts) && raw.completedContracts.includes(s.id)).map(s => s.id);
  for (const sponsor of SPONSORS) {
    // A ready-but-unpaid save resumes one step before completion, never inventing a claim.
    contracts[sponsor.id] = completedContracts.includes(sponsor.id) ? sponsor.target : Math.min(contracts[sponsor.id], sponsor.target - 1);
  }
  const activeContract = SPONSORS.some(s => s.id === raw?.activeContract) && !completedContracts.includes(raw.activeContract) ? raw.activeContract : null;
  return { claimedMilestones, contracts, completedContracts, activeContract };
}
export function milestoneState(profile, milestone, events) {
  const value = milestone.season ? events.reduce((sum, event, index) => sum + Number(event.season === milestone.season && Boolean(profile.records[index]) && profile.records[index].rank <= event.goal), 0)
    : profile.records.reduce((sum, record) => sum + [1, 2, 4].filter(bit => (record?.stars ?? 0) & bit).length, 0);
  return { value: Math.min(value, milestone.target), target: milestone.target, claimed: profile.claimedMilestones.includes(milestone.id), ready: value >= milestone.target };
}
export function claimMilestone(profile, id, events) {
  const milestone = MILESTONES.find(m => m.id === id);
  if (!milestone) return null;
  const state = milestoneState(profile, milestone, events);
  if (!state.ready || state.claimed) return null;
  profile.claimedMilestones.push(id);
  profile.credits += milestone.credits;
  const bodyAwarded = milestone.body && !profile.ownedBodies.includes(milestone.body) ? milestone.body : null;
  if (bodyAwarded) profile.ownedBodies.push(bodyAwarded);
  return { ...milestone, bodyAwarded };
}
export function selectContract(profile, id) {
  if (id === null) { profile.activeContract = null; return true; }
  if (!SPONSORS.some(s => s.id === id) || profile.completedContracts.includes(id)) return false;
  profile.activeContract = id;
  return true;
}
export function applySponsorResult(profile, result) {
  if (result.qualifying || result.multiplayer || !result.finished || !Number.isInteger(result.rank) || result.rank < 1 || result.rank > 6 || result.contract !== profile.activeContract) return null;
  const sponsor = SPONSORS.find(s => s.id === result.contract);
  if (!sponsor || profile.completedContracts.includes(sponsor.id)) return null;
  const success = sponsor.type === 'finish' || sponsor.type === 'podium' && result.rank <= 3 || sponsor.type === 'win' && result.rank === 1
    || sponsor.type === 'clean' && result.contacts === 0 && result.offTrack < 3
    || sponsor.type === 'launch' && result.perfectStart;
  if (!success) return null;
  profile.contracts[sponsor.id] = Math.min(sponsor.target, profile.contracts[sponsor.id] + 1);
  if (profile.contracts[sponsor.id] < sponsor.target) return { ...sponsor, paid: false };
  profile.completedContracts.push(sponsor.id);
  profile.activeContract = null;
  profile.credits += sponsor.credits;
  return { ...sponsor, paid: true };
}
