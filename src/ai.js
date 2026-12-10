import { angleDelta, clamp, damp, heading, mix, wrap } from './math.js';
import { rutIndex, SURFACES } from './track.js';
import { enduranceGrip } from './endurance.js';

const PASS_LANES = [-4.15, 0, 4.15];
const BRAKE_LOOKAHEAD = [0, 9, 21, 38, 60, 82, 112, 146];

function gapTo(race, car, other) {
  const half = race.track.length * 0.5;
  return wrap(other.point.s - car.point.s + half, race.track.length) - half;
}

function planLane(race, car, skill, speed) {
  const traffic = race.cars.filter((entry) => entry !== car && !entry.finished && entry.recovery === 0);
  const horizon = 15 + speed * 0.49 + skill * 18;
  const leader = traffic.filter((other) => {
    const gap = gapTo(race, car, other);
    return gap > 2.5 && gap < horizon && Math.abs(car.point.lane - other.point.lane) < 2.25
      && Math.min(car.pace, speed + 6) - other.speed > mix(2.0, 0.72, skill);
  }).reduce((nearest, other) => !nearest || gapTo(race, car, other) < gapTo(race, car, nearest) ? other : nearest, null);

  const passing = traffic.find((other) => other.index === car.passTarget);
  if (passing && gapTo(race, car, passing) > -7.5 && race.time < car.passUntil) return car.targetLine;
  car.passTarget = null;

  let bestLane = car.targetLine;
  let bestScore = Infinity;
  const curve = race.track.sample(car.point.s + 19 + speed * 0.52).curve;
  const entryCurve = race.track.sample(car.point.s + 8 + speed * 0.18).curve;
  const exitCurve = race.track.sample(car.point.s + 30 + speed * 0.85).curve;
  // Set up outside the corner, clip the apex, then unwind onto the exit.
  const racingLine = clamp((entryCurve * 2.1 - exitCurve * 1.4) * 180, -3.8, 3.8);
  for (const lane of [racingLine, car.targetLine, ...PASS_LANES]) {
    let score = Math.abs(lane - car.driver.lane) * 0.05 + Math.abs(lane - car.line) * 0.10
      + Math.abs(lane - racingLine) * (0.17 + skill * 0.20);
    score -= curve * lane * (2.4 + skill * 11);
    const targetS = car.point.s + 19 + speed * 0.52;
    const targetSurface = race.track.surfaceAt(targetS, lane);
    if (targetSurface === 'dirt' || targetSurface === 'mud' || targetSurface === 'snow') {
      score -= (race.ruts?.[rutIndex(race.track, targetS, lane)] ?? 0) * (0.22 + skill * 0.35);
    }
    for (const other of traffic) {
      const gap = gapTo(race, car, other);
      if (gap < -32 || gap > horizon + 8) continue;
      const relativeSpeed = other.speed - speed;
      const futureGap = gap + relativeSpeed * mix(0.56, 1.32, skill);
      const passingLane = other.index === 0 ? other.point.lane : mix(other.point.lane, other.targetLine, skill * 0.79);
      const separation = Math.min(Math.abs(lane - passingLane), Math.abs(lane - other.point.lane) + 0.32);
      const inLane = clamp(1 - separation / 3.38, 0, 1);
      // Leave room in both directions, including a faster car closing from behind.
      const pinch = Math.min(Math.abs(gap), Math.abs(futureGap));
      const clearance = 6.6 + Math.max(0, -Math.sign(gap) * relativeSpeed) * (0.16 + skill * 0.36);
      score += inLane * (pinch < clearance ? 32 * (1 - pinch / (clearance + 3)) : 0);
      if (leader === other) score += inLane * (4.6 + skill * 4.7) * (1 - Math.max(0, gap - 8) / (horizon + 8));
      else if (gap > 0 && gap < horizon) score += inLane * 1.25 * (1 - gap / horizon);
    }
    if (score < bestScore) {
      bestScore = score;
      bestLane = lane;
    }
  }
  if (leader && Math.abs(bestLane - leader.point.lane) > 2.55) {
    car.passTarget = leader.index;
    car.passUntil = race.time + mix(4.4, 7.5, skill);
  }
  return bestLane;
}

export function botInput(race, car, dt) {
  const { track } = race;
  const aggression = car.driver.aggression ?? 0.5;
  // The finale asks every rival to drive at championship pace, including the
  // normally cautious drivers. Equipment, grip, and boost still obey race physics.
  const elite = race.opponents.elite === true && car !== race.player;
  const skill = elite ? 1 : clamp(race.opponents.skill * 0.72 + aggression * 0.28, 0, 1);
  const speed = Math.max(0, car.speed);
  if (race.time >= car.nextDecision) {
    car.targetLine = planLane(race, car, skill, speed);
    car.nextDecision = race.time + (elite ? 0.10 + car.index * 0.004 : mix(0.55, 0.19, skill) + car.index * 0.018);
  }
  car.line = damp(car.line, car.targetLine, elite ? 3.6 : 2.17 + skill * 0.78, dt);
  const aim = track.sample(car.point.s + 6.2 + speed * 0.39, car.line);
  const aimYaw = heading(aim.x - car.x, aim.z - car.z);
  const error = angleDelta(car.yaw, aimYaw);
  let steer = clamp(-error * (2.03 + speed * 0.023) + car.lateral * (0.027 + skill * 0.012), -1, 1);

  let desired = car.pace * (0.955 + aggression * 0.09);
  const changingWetness = race.conditions?.wetness ?? 0;
  const tyre = car.tune.tyre;
  const tyreGrip = mix(tyre.dryGrip, tyre.wetGrip, clamp(changingWetness * 7, 0, 1));
  const temperatureGrip = car.tyreTemp.reduce((sum, temperature) => sum
    + clamp(1 - Math.abs(temperature - tyre.optimum) * 0.0045, 0.72, 1.03), 0) / car.tyreTemp.length;
  const conditionGrip = car.modifiers.endurance ? enduranceGrip(Math.max(...car.tyreWear)) * temperatureGrip : Math.max(0.60, (1 - Math.max(...car.tyreWear) * 0.18) * temperatureGrip);
  for (const distance of BRAKE_LOOKAHEAD) {
    const ahead = track.sample(car.point.s + distance);
    const surfaceName = track.surfaceAt(ahead.s, car.line);
    const surface = SURFACES[surfaceName];
    // Mud also contains water, but loses much more grip in a shower than wet asphalt.
    const wetMultiplier = Math.max(0.50, 1 - changingWetness * (surfaceName === 'wet' ? 0.10 : 0.34)
      - (surface.water ?? 0) * 0.60);
    const bank = Math.abs(track.bankAt(ahead.curve));
    const lateralBudget = race.opponents.cornering * (elite ? 1.4 : 1) * car.tune.grip * tyreGrip * conditionGrip
      * (car.modifiers.reducedGrip ? 0.79 : 1) * (surface.grip * wetMultiplier) ** 0.52 + bank * 9.81;
    const cornerSpeed = Math.sqrt(lateralBudget / Math.max(0.003, Math.abs(ahead.curve)));
    const surfaceLimit = surface.limit + (car.tune.topSpeed - 53) * 0.68;
    const safeSpeed = Math.min(surfaceLimit * mix(0.94, 0.995, skill) * Math.sqrt(wetMultiplier), cornerSpeed, car.pace);
    const braking = (elite ? 15 : mix(8.8, 12.6, skill)) * (0.69 + surface.grip * 0.31) / car.tune.powertrain.mass;
    desired = Math.min(desired, Math.sqrt(safeSpeed * safeSpeed + 2 * braking * distance));
  }
  let clear = true;
  for (const other of race.cars) {
    if (other === car || other.recovery > 0) continue;
    const gap = gapTo(race, car, other);
    if (Math.abs(gap) < 13 && Math.abs(other.point.lane - car.point.lane) < 3.8) clear = false;
    if (gap <= 0 || gap > 22) continue;
    const separation = Math.abs(other.point.lane - car.point.lane);
    const closing = Math.max(0, speed - other.speed);
    const clearance = mix(8.8, 7.0, skill) + closing * 0.41;
    if (separation < 2.23 && gap < clearance + 8) {
      desired = Math.min(desired, Math.max(4, other.speed + (gap - clearance) * 1.55));
    }
  }
  if (Math.abs(error) > 0.77) desired = Math.min(desired, 16);
  const corner = track.sample(car.point.s + 9 + speed * 0.20).curve;
  const loose = ['dirt', 'gravel', 'mud', 'snow'].includes(car.surface);
  const slip = Math.atan2(car.lateral, Math.max(6, speed));
  // A short rear-lock initiates rotation; releasing it and countersteering catches the slide.
  const canDrift = !elite && skill > 0.38 && loose && changingWetness < 0.65 && clear
    && speed > 19 && speed < 43 && Math.abs(corner) > 0.009
    && Math.abs(error) > 0.07 && Math.abs(error) < 0.42 && Math.abs(slip) < 0.12
    && Math.abs(car.point.lane) < 4.8 && speed < desired + 2;
  if (canDrift && race.time >= car.driftCooldown && race.time >= car.driftUntil) {
    car.driftUntil = race.time + mix(0.11, 0.22, aggression);
    car.driftCooldown = race.time + mix(3.8, 2.4, skill);
  }
  const handbrake = race.time < car.driftUntil && loose && clear && speed > 16
    && Math.abs(slip) < 0.20 && Math.abs(car.point.lane) < 5.2;
  if (handbrake) steer = clamp(steer + Math.sign(corner) * 0.24, -1, 1);
  const slideCatch = Math.abs(slip) > 0.23;
  const throttle = handbrake ? 0.38 : clamp((elite ? 0.85 : 0.58) + (desired - speed) * 0.38, 0, slideCatch ? 0.55 : 1);
  const brake = handbrake ? 0.32 : clamp((speed - desired - 0.5) * 0.28, 0, 1);
  // Spend the same finite boost tank as the player on open straights and passing exits.
  const straight = (elite ? [0, 20, 40, 60] : [0, 25, 55, 85])
    .every((distance) => Math.abs(track.sample(car.point.s + distance).curve) < 0.0055);
  const nitro = skill > 0.35 && clear && straight && !slideCatch && !handbrake && brake === 0
    && throttle > 0.9 && speed > (elite ? 18 : 23) && desired - speed > (elite ? 1.5 : 3) && Math.abs(error) < 0.14
    && car.nitroFuel > 0.5 && car.nitroBurst === 0;
  return {
    steer, throttle: brake > 0 && !handbrake ? 0 : throttle,
    brake, reverse: 0, handbrake, nitro,
  };
}
