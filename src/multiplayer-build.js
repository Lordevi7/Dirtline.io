import { PARTS, vehicleTune, PEAK_SPEED } from './profile.js';
import { ENGINES } from './engines.js';
import { bodyAero, CAR_BODIES } from './bodies.js';
export const UPGRADE_TOLERANCE = 2;
export function normalizeLoadout(raw) {
  if (!raw || !Object.hasOwn(ENGINES, raw.engineType) || !CAR_BODIES.some(b => b.id === raw.body)) return null;
  const equipped = {};
  for (const key of Object.keys(PARTS)) {
    const value = raw.equipped?.[key]; if (!Number.isInteger(value) || value < 0 || value > 7) return null;
    equipped[key] = key === 'aero' ? bodyAero(raw.body, value) : value;
  }
  return { engineType: raw.engineType, body: raw.body, tyre: ['soft', 'medium', 'hard', 'wet', 'rally', 'endurance'].includes(raw.tyre) ? raw.tyre : 'medium', equipped };
}
export function compatibleBuild(a, b) {
  a = normalizeLoadout(a); b = normalizeLoadout(b);
  return Boolean(a && b && Object.keys(PARTS).every(k => Math.abs(a.equipped[k] - b.equipped[k]) <= UPGRADE_TOLERANCE));
}
export function loadoutTune(loadout) {
  const b = normalizeLoadout(loadout); if (!b) throw new Error('Invalid multiplayer loadout');
  return vehicleTune({ ...b.equipped, tyre: b.tyre, body: b.body }, b.engineType);
}
// Includes all legitimate turbo/nitro speed boosts and the game's absolute cap.
export function maximumVehicleSpeed(loadout) {
  if (!normalizeLoadout(loadout)) return PEAK_SPEED;
  const tune = loadoutTune(loadout);
  return Math.min(PEAK_SPEED, tune.topSpeed + 1.8 + tune.turbo * .46 + 6.2);
}
export const multiplayerPrize = rank => [400, 350, 300][rank - 1] ?? 100;
export function awardMultiplayer(profile, result, raceId, mapId) {
  if (!result?.verified || result.status !== 'finished' || !Number.isInteger(result.rank) || result.rank < 1 || result.rank > 8
    || profile.multiplayerAwards.includes(raceId)) return null;
  const coins = multiplayerPrize(result.rank);
  profile.multiplayerAwards.push(raceId); profile.multiplayerAwards = profile.multiplayerAwards.slice(-100);
  profile.credits = Math.min(9999999, profile.credits + coins); profile.coins = profile.credits;
  profile.totalRaces++; profile.totalWins += Number(result.rank === 1); profile.xp += result.rank === 1 ? 100 : 50;
  if (Number.isSafeInteger(result.bestLapMs) && result.bestLapMs > 0) profile.bestLapTimesByMap[mapId] = Math.min(profile.bestLapTimesByMap[mapId] ?? Infinity, result.bestLapMs);
  return { coins, xp: result.rank === 1 ? 100 : 50 };
}
