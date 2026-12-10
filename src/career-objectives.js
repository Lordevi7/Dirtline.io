export const CAREER_LAPS = 2;
export const OBJECTIVES = {
  none: 'No optional objective', clean: 'Complete a clean lap',
  slipstream: 'Accumulate five seconds of slipstream', noNitro: 'Finish without nitro',
};
export const objectiveChoice = value => Object.hasOwn(OBJECTIVES, value) ? value : 'none';
export function objectiveComplete(id, metrics = {}) {
  if (id === 'clean') return metrics.cleanLaps > 0;
  if (id === 'slipstream') return metrics.slipstreamSeconds >= 5 - 1e-6;
  if (id === 'noNitro') return metrics.nitroUsed === false;
  return false;
}
export function objectiveProgress(race) {
  const id = race.objective, p = race.player;
  if (!id || id === 'none') return '';
  const detail = id === 'clean' ? `${p.cleanLaps || 0}/1 clean laps${p.lapValid === false ? ' · current lap spoiled' : ''}`
    : id === 'slipstream' ? `${Math.min(5, p.slipstreamSeconds || 0).toFixed(1)}/5.0 seconds`
    : p.nitroUsed ? 'Nitro used · failed' : 'Nitro unused · finish to complete';
  return `${OBJECTIVES[id]} · ${detail}${race.objectiveEligible ? ' · +100 DC' : ' · practice / reward unavailable'}`;
}
