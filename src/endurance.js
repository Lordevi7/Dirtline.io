export const ENDURANCE_EVENTS = [
  { id: 'ridge-6', name: 'Ridge Enduro', course: 0, laps: 6, wearPerLap: .12, purse: 1200, detail: 'Six laps in the forest. Choose your starting compound and manage tyre wear to the finish.' },
  { id: 'flood-9', name: 'Floodplain 9', course: 3, laps: 9, wearPerLap: .13, purse: 1800, detail: 'Nine laps with repeated showers and drying spells. Choose tyres for changing grip before the start.' },
  { id: 'coast-12', name: 'Coast Marathon', course: 6, laps: 12, wearPerLap: .12, purse: 2600, detail: 'Twelve laps at twilight. Balance compound life and boost supply over the full distance.' },
];
export const enduranceEvent = id => ENDURANCE_EVENTS.find(event => event.id === id);
const count = value => Number.isSafeInteger(value) ? Math.max(0, Math.min(1_000_000, value)) : 0;
export function normalizeEndurance(raw) {
  return Object.fromEntries(ENDURANCE_EVENTS.map(({ id }) => {
    const record = raw?.[id];
    const finishes = count(record?.finishes), wins = Math.min(finishes, count(record?.wins));
    return [id, { finishes, wins, rank: finishes && Number.isInteger(record?.rank) && record.rank >= 1 && record.rank <= 6 ? record.rank : null,
      time: finishes && Number.isFinite(record?.time) && record.time > 0 ? record.time : null }];
  }));
}
export function enduranceReward(profile, id, rank, time) {
  const event = enduranceEvent(id);
  if (!event || !Number.isInteger(rank) || rank < 1 || rank > 6 || !Number.isFinite(time) || time <= 0) return null;
  const old = profile.enduranceRecords[id], firstWin = rank === 1 && old.wins === 0;
  const credits = event.purse + (6 - rank) * 90 + (firstWin ? 600 : 0);
  profile.credits = Math.min(9_999_999, profile.credits + credits);
  profile.enduranceRecords[id] = { finishes: Math.min(1_000_000, old.finishes + 1), wins: Math.min(1_000_000, old.wins + Number(rank === 1)),
    rank: Math.min(old.rank ?? 6, rank), time: Math.min(old.time ?? Infinity, time) };
  return { credits, league: 'endurance', passed: true, firstWin, name: event.name };
}
export const averageWear = car => car.tyreWear.reduce((sum, value) => sum + value, 0) / car.tyreWear.length;
export function enduranceGrip(wear) {
  return Math.max(.40, 1 - wear * .38 - Math.max(0, wear - .5) * .65);
}
