export const CAR_BODIES = [
  { id: 'stock', name: 'Trail Stock', price: 0, detail: 'The original long-deck stock car. Included.', roofHeight: 1.48, roofFront: -.58, roofRear: .37, rearGlass: 1.43 },
  { id: 'fastback', name: 'Comet Fastback', price: 10_000, milestoneId: 'season-1', detail: 'Muscle racer: quad round lamps, power-bulge hood, boxed arches, five-spoke wheels and a ducktail. Claim the Season 1 milestone to unlock purchase.', roofHeight: 1.55, roofFront: -.62, roofRear: .55, rearGlass: 1.70, sillHeight: 1.075, rearSill: 1.09, cabinWidth: 1.04, fenderHeight: .11 },
  { id: 'coupe', name: 'Apex Coupe', price: 30_000, milestoneId: 'season-4', detail: 'Widebody GT: wedge nose, LED signatures, deep side intakes, flying buttresses, turbine wheels and a race diffuser. Claim the Season 4 milestone to unlock purchase.', roofHeight: 1.33, roofFront: -.69, roofRear: .12, rearGlass: 1.06, sillHeight: .985, rearSill: 1.035, cabinWidth: .93, fenderHeight: .24 },
  { id: 'ravager', name: 'Ravager RX', price: 50_000, milestoneId: 'season-6', factoryPalette: 0, fixedAero: 7, detail: 'Season 6 works stock car: riveted wide arches, cowl-induction hood, scowling lamps, deep mesh grille, twin side-exit exhausts and a braced race wing. Full racing cabin with window nets and maximum-stage aero. Clear all ten Season 6 events and claim its milestone to unlock purchase.', roofHeight: 1.60, roofFront: -.47, roofRear: .46 },
];
// Independent lower-body surfaces; wheelbase, collision hull and performance
// stay shared. Each row is longitudinal position, half-width, center-deck height.
export const BODY_PROFILES = {
  stock: [[-2.39,.88,.745],[-2.27,.996,.806],[-1.93,1.031,.881],[-1.55,1.073,.974],[-1.22,1.066,1.014],[-.86,1.012,1.044],[-.36,.988,1.044],[.27,.978,1.037],[.81,1.014,1.052],[1.32,1.069,1.047],[1.62,1.072,1.025],[1.94,1.047,.981],[2.20,1.003,.944],[2.34,.932,.883]],
  fastback: [[-2.39,.99,.94],[-2.23,1.075,1.00],[-1.96,1.105,1.055],[-1.55,1.13,1.075],[-1.20,1.10,1.075],[-.85,1.045,1.07],[-.32,1.035,1.07],[.32,1.035,1.065],[.86,1.105,1.08],[1.33,1.15,1.09],[1.68,1.145,1.085],[2.04,1.08,1.055],[2.34,1.015,1.035]],
  coupe: [[-2.39,.87,.63],[-2.20,1.02,.69],[-1.95,1.08,.78],[-1.52,1.145,.91],[-1.20,1.05,.965],[-.87,.95,.965],[-.30,.925,.955],[.30,.94,.96],[.86,1.07,1.00],[1.34,1.17,1.02],[1.69,1.155,1.005],[2.02,1.12,.93],[2.34,1.045,.855]],
};
export function sampleBody(id, z) {
  const points = BODY_PROFILES[id] ?? BODY_PROFILES.stock;
  for (let i = 1; i < points.length; i++) {
    const [b, widthB, topB] = points[i];
    if (z > b && i < points.length - 1) continue;
    const [a, widthA, topA] = points[i - 1];
    const t = Math.max(0, Math.min(1, (z - a) / (b - a)));
    const eased = t * .46 + t * t * (3 - 2 * t) * .54;
    return { width: widthA + (widthB - widthA) * eased, top: topA + (topB - topA) * eased };
  }
}
export const bodySpec = id => CAR_BODIES.find(body => body.id === id) ?? CAR_BODIES[0];
export const bodyAero = (id, fitted = 0) => bodySpec(id).fixedAero ?? fitted;
export function bodyUnlocked(profile, id) {
  const body = CAR_BODIES.find(body => body.id === id);
  return Boolean(body && (profile.ownedBodies.includes(id) || !body.milestoneId || profile.claimedMilestones.includes(body.milestoneId)));
}
export function normalizeBodies(raw) {
  // Exchange the retired reward body without charging owners or losing their selection.
  const requestedBody = raw?.body === 'vesper' ? 'ravager' : raw?.body;
  const inventory = Array.isArray(raw?.ownedBodies) ? raw.ownedBodies.map(id => id === 'vesper' ? 'ravager' : id) : [];
  // Earlier milestones awarded ownership. Preserve those gifts once; new claims
  // only unlock purchases and must never turn into free bodies on reload.
  const legacyRewards = raw?.bodyPurchaseVersion !== 1;
  const ownedBodies = ['stock', ...CAR_BODIES.filter(body => body.id !== 'stock' && (inventory.includes(body.id)
    || legacyRewards && body.milestoneId && Array.isArray(raw?.claimedMilestones) && raw.claimedMilestones.includes(body.milestoneId))).map(body => body.id)];
  return { bodyPurchaseVersion: 1, ownedBodies, body: ownedBodies.includes(requestedBody) ? requestedBody : 'stock' };
}
export function setBody(profile, id) {
  const body = CAR_BODIES.find(body => body.id === id);
  if (!body) return false;
  if (!profile.ownedBodies.includes(id)) {
    if (!bodyUnlocked(profile, id) || !Number.isSafeInteger(body.price)) return false;
    if (profile.credits < body.price) return false;
    profile.credits -= body.price;
    profile.ownedBodies.push(id);
  }
  if (profile.body !== id && Number.isInteger(body.factoryPalette)) profile.palette = body.factoryPalette;
  profile.body = id;
  return true;
}
