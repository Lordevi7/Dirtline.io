import { ENGINES, TORQUE_PER_DRIVE_UNIT, rpmSpecification } from './engines.js';
import { bodyAero } from './bodies.js';
import { setEngine, rememberEngineUpgrade } from './profile.js';

export const PURIST_ENGINES = ['v', 'w', 'rotary', 'flat', 'inline'];
export const PURIST_PARTS = ['turbo', 'supercharger', 'nitro'];
export const PURIST_LEAGUE = {
  name: 'Purist League', course: 1, laps: 3,
  opponents: { pace: 1.04, cornering: 15.2, skill: 0.82 },
  prizes: [2500, 900, 650, 450, 300, 200],
};

export function puristEligibility(profile) {
  const equipped = profile.equipped;
  const combined = equipped.handling + bodyAero(profile.body, equipped.aero);
  const checks = [
    { key: 'engine', pass: PURIST_ENGINES.includes(profile.engineType),
      label: PURIST_ENGINES.includes(profile.engineType) ? 'Combustion engine' : 'Choose a valid engine',
      detail: 'Use Inline, V, W, Rotary, or Flat in naturally aspirated spec.' },
    ...PURIST_PARTS.map((key) => ({ key, pass: equipped[key] === 0,
      label: `${key === 'supercharger' ? 'Supercharger' : key === 'turbo' ? 'Turbo' : 'Nitro'} ${equipped[key] === 0 ? 'off' : `— turn off T${equipped[key]}`}`,
      detail: 'Fit Off in Upgrades, or use Enter Purist Spec. Owned parts are kept.' })),
    { key: 'chassis', pass: combined >= 2, label: `Handling + Aero ${combined}/2`,
      detail: 'Fit at least 2 tiers combined: 2 + 0, 1 + 1, or 0 + 2 all qualify.' },
  ];
  return { eligible: checks.every((check) => check.pass), checks };
}

// Store the previous loadout once, never the purchased inventory or wallet.
export function enterPuristSpec(profile) {
  profile.puristSetup ??= { engineType: profile.engineType, equipped: { ...profile.equipped } };
  for (const key of PURIST_PARTS) profile.equipped[key] = 0;
  if (!PURIST_ENGINES.includes(profile.engineType)) {
    setEngine(profile, PURIST_ENGINES.find((id) => profile.ownedEngines.includes(id)) ?? 'inline');
  }
  let missing = Math.max(0, 2 - profile.equipped.handling - bodyAero(profile.body, profile.equipped.aero));
  for (const key of ['handling', 'aero']) {
    const fit = Math.min(missing, Math.max(0, profile.owned[key] - profile.equipped[key]));
    profile.equipped[key] += fit;
    missing -= fit;
  }
  return puristEligibility(profile);
}

export function restorePuristSetup(profile) {
  if (!profile.puristSetup) return false;
  const { engineType, equipped } = profile.puristSetup;
  if (profile.ownedEngines.includes(engineType)) setEngine(profile, engineType);
  for (const key of Object.keys(profile.equipped)) {
    profile.equipped[key] = Math.min(profile.owned[key], equipped[key] ?? 0);
  }
  profile.puristSetup = null;
  rememberEngineUpgrade(profile);
  return true;
}

// Level 0 normally still includes a base turbo and boost tank. Remove those,
// including the Inline's built-in surge, for every car on the Purist grid.
export function puristTune(tune) {
  if (!PURIST_ENGINES.includes(tune.powertrain.id)) throw new Error('Purist League requires a combustion engine.');
  return {
    ...tune, boostDisabled: true, turbo: 0, superTorque: 0, powerSteerLoss: 0,
    upgrades: { ...tune.upgrades, turbo: 0, supercharger: 0, nitro: 0 },
    torqueNm: tune.torqueNm - tune.superTorque * TORQUE_PER_DRIVE_UNIT,
    nitroPower: 0, nitroCapacity: 0, nitroDuration: 0,
    powertrain: { ...tune.powertrain, ...rpmSpecification(tune.powertrain.id,false), turboGain: 0, surge: 0,
      layout: `${ENGINES[tune.powertrain.id].name} · Naturally aspirated · ${tune.powertrain.awd ? 'AWD' : 'RWD'}` },
  };
}

export function normalizePuristRecord(raw) {
  const count = (value) => Number.isSafeInteger(value) ? Math.max(0, Math.min(1_000_000, value)) : 0;
  const races = count(raw?.races);
  return { races, wins: Math.min(races, count(raw?.wins)),
    bestRank: Number.isInteger(raw?.bestRank) && raw.bestRank >= 1 && raw.bestRank <= 6 ? raw.bestRank : null,
    bestTime: Number.isFinite(raw?.bestTime) && raw.bestTime > 0 ? raw.bestTime : null };
}

export function puristReward(profile, rank, time) {
  if (!Number.isInteger(rank) || rank < 1 || rank > 6 || !Number.isFinite(time) || time <= 0
    || !puristEligibility(profile).eligible) return null;
  const credits = PURIST_LEAGUE.prizes[rank - 1];
  profile.credits = Math.min(9_999_999, profile.credits + credits);
  const old = normalizePuristRecord(profile.puristRecord);
  profile.puristRecord = { races: old.races + 1, wins: old.wins + Number(rank === 1),
    bestRank: Math.min(old.bestRank ?? 6, rank), bestTime: Math.min(old.bestTime ?? Infinity, time) };
  return { credits, league: 'purist', passed: rank === 1 };
}
