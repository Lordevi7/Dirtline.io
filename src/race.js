import { botInput } from './ai.js';
import { createPowertrain, updatePowertrain } from './engines.js';
import { clamp, damp, heading, mix, smoothstep, wrap } from './math.js';
import { KMPH, PEAK_SPEED, vehicleTune } from './profile.js';
import { GRID_LANE, GRID_ROWS, GRAVEL_EDGE, RUT_LANES, RUT_SPACING, rutIndex, startingGridSlot, SURFACES, WALL_EDGE } from './track.js';
import { puristEligibility, puristTune } from './purist.js';
import { enduranceGrip } from './endurance.js';
import { bodySurfaceGrip, stepBodyAbility } from './body-career.js';
import { stepSoloMode, policeInput, soloStandings } from './solo-modes.js';
import { prepareCompetitiveCar, stepCompetitiveCar } from './competitive-rules.js';
import { dragBotInput, prepareDragInput, stepDragStaging } from './drag-race.js';

export { botInput } from './ai.js';

export const LAPS = 3;
export const STEP = 1 / 90;
export const WHEEL_RADIUS = 0.442;
export const WHEELS = [[-0.915, -1.39], [0.915, -1.39], [-0.915, 1.39], [0.915, 1.39]];
export const MAX_JOUNCE = 0.105;
export const PERFECT_START_WINDOW = 0.27;

function ambientTemperature(track) {
  if (track.weather.precipitation === 'snow') return -5;
  if (track.weather.precipitation === 'rain') return 11;
  if (track.course.weather === 'dust') return 27;
  if (track.course.weather === 'alpine') return 5;
  if (track.course.weather === 'coast') return 15;
  return 20;
}

export const DRIVERS = [
  { name: 'You', number: '27', paint: '#183d50', accent: '#dcff52', ink: '#17241e', lane: 0, row: 4, pace: 52, aggression: 0.5, style: 'Driver' },
  { name: 'M. Cruz', number: '08', paint: '#742920', accent: '#ffad62', ink: '#351b16', lane: -GRID_LANE, row: 0, pace: 40.5, aggression: 0.86, style: 'Late braker' },
  { name: 'J. Vale', number: '16', paint: '#21374d', accent: '#62c9ff', ink: '#172940', lane: GRID_LANE, row: 0, pace: 39.5, aggression: 0.34, style: 'Patient passer' },
  { name: 'R. Keane', number: '41', paint: '#4b2859', accent: '#f4a5e1', ink: '#381d43', lane: -GRID_LANE, row: 1, pace: 38.6, aggression: 0.96, style: 'Hard charger' },
  { name: 'T. Wynn', number: '63', paint: '#3c4928', accent: '#eec768', ink: '#2a2f1b', lane: GRID_LANE, row: 1, pace: 37.5, aggression: 0.22, style: 'Cautious' },
  { name: 'S. Rook', number: '92', paint: '#682b38', accent: '#ff6981', ink: '#401e2b', lane: -GRID_LANE, row: 2, pace: 36.5, aggression: 0.68, style: 'Defensive' },
];

const HALF_WIDTH = 1.02;
const HALF_LENGTH = 2.19;
const AXLE_LENGTH = 2.78;
const STOCK_TUNE = vehicleTune();
const QUICK_OPPONENTS = { pace: 1, cornering: 13.6, skill: 0.54 };

function rivalTune(track, opponents, driver, index, modifiers, playerTune) {
  const stage = opponents.rivalStage === 7 ? 7 : Math.min(2, Math.floor(clamp(opponents.skill, 0, 1) * 2.99));
  const type = stage >= 2 ? ['inline', 'inline', 'flat', 'v', 'w', 'rotary'][index] : 'inline';
  const tyre = modifiers.oneCompound ? playerTune.tyre : null;
  const spec = vehicleTune({ handling: modifiers.purist ? Math.max(1, stage) : stage,
    engine: stage, acceleration: stage, aero: modifiers.purist ? Math.max(1, stage) : stage,
    turbo: modifiers.purist ? 0 : stage, nitro: modifiers.purist ? 0 : stage,
    supercharger: modifiers.purist ? 0 : stage === 7 ? 7 : stage === 2 && driver.aggression > 0.8 ? 1 : 0,
    body: driver.body ?? 'stock', tyre: track.weather.precipitation === 'rain' ? 'wet' : modifiers.endurance ? driver.aggression > .75 ? 'soft' : driver.aggression < .4 ? 'hard' : 'medium' : 'medium' }, type);
  const fitted = tyre ? { ...spec, tyre } : spec;
  return modifiers.purist ? puristTune(fitted) : fitted;
}

export function makeRace(track, { livery, tune = STOCK_TUNE, opponents = QUICK_OPPONENTS, modifiers = {}, gridOrder = null, laps = LAPS, drivers = DRIVERS, opponentTunes = null, playerIndex = 0, multiplayer = false } = {}) {
  if (multiplayer) modifiers = {};
  if (modifiers.endurance) modifiers = { ...modifiers, wearPerLap: Number.isFinite(modifiers.wearPerLap) ? clamp(modifiers.wearPerLap, .06, .3) : .12 };
  if (modifiers.purist) {
    if (!puristEligibility({ engineType: tune.powertrain.id, equipped: tune.upgrades ?? {} }).eligible) {
      throw new Error('Car does not meet Purist League requirements.');
    }
    tune = puristTune(tune);
  }
  const order = gridOrder ?? (modifiers.reverseGrid ? drivers.map((_, i) => drivers.length - i - 1) : null);
  const grid = order ? new Map(order.map((driverIndex, position) => [driverIndex, position])) : null;
  const cars = drivers.map((entry, index) => {
    const driver = index === playerIndex ? { ...entry, ...(!multiplayer ? livery : {}) } : entry;
    const spec = multiplayer || index === playerIndex ? tune : opponentTunes?.[index - 1] ?? rivalTune(track, opponents, driver, index, modifiers, tune);
    const position = grid?.get(index);
    const box = multiplayer ? startingGridSlot(driver.slot) : null;
    const progress = box?.progress ?? (position === undefined ? GRID_ROWS[driver.row] : -(7 + position * 7));
    const lane = box?.lane ?? (position === undefined ? driver.lane : (position % 2 ? 1 : -1) * (position < 2 ? GRID_LANE * 0.62 : GRID_LANE));
    const point = track.sample(progress, lane);
    const ambient = ambientTemperature(track);
    return {
      index, driver: opponentTunes && index !== 0 ? { ...driver, body: spec.body } : driver, tune: spec, modifiers, power: createPowertrain(spec.powertrain),
      pace: multiplayer || index === playerIndex ? driver.pace : spec.topSpeed * mix(0.94, 1, opponents.skill)
        // Career event pace starts at the Rookie value and rises with each level.
        // The previous 0.80 floor made the first two levels equally fast.
        * clamp(opponents.pace, 0.72, 1.28) * mix(0.96, 1.01, driver.aggression),
      point, progress, furthest: progress, lap: 0, finishTime: null,
      x: point.x, z: point.z, yaw: heading(point.tx, point.tz), turnRate: 0, vx: 0, vz: 0,
      speed: 0, lateral: 0, acceleration: 0, steer: 0, drifting: false, braking: false,
      surface: 'asphalt', grip: 1, grade: 0, crossfall: 0, dirt: 0, impact: 0, wallContact: false, stuck: 0, wrongWay: 0,
      line: driver.lane, targetLine: driver.lane, nextDecision: index * 0.057, passTarget: null, passUntil: 0,
      driftUntil: 0, driftCooldown: 0,
      started: false, lastLapAt: 0, bestLap: null, lapSplit: null, recovery: 0, finished: false, disconnected: false,
      wheels: new Float32Array(4), ride: new Float32Array(4), suspensionVelocity: new Float32Array(4),
      tyreLoad: new Float32Array(4), tyreSpeed: new Float32Array(4), tyreSlip: new Float32Array(4), tyreSurface: new Array(4),
      tyreTemp: new Float32Array(4).fill(ambient + 47), tyreWear: new Float32Array(4), ambientTemp: ambient,
      damage: 0,
      wearPerMeter: modifiers.endurance ? modifiers.wearPerLap / track.length : 0,
      lapValid: true, lastLapValid: true, ghostLapValid: true, lastGhostLapValid: true, cleanLaps: 0, slipstreamSeconds: 0, nitroUsed: false, recoveryCount: 0, collisionSerial: 0,
      offTrackTime: 0, contactCount: 0, overtakes: 0, previousRank: index + 1,
      draft: 0, drafting: false, battling: false, rutDepth: 0,
      turboOn: false, boosting: false, wheelspin: 0, brakePedal: 0, rearLocked: false, launchTime: 0,
      nitroCapacity: spec.nitroCapacity * (modifiers.limitedBoost ? 0.5 : 1),
      nitroFuel: spec.nitroCapacity * (modifiers.limitedBoost ? 0.5 : 1), nitroBurst: 0,
      nitroToggle: multiplayer || index === playerIndex,
    };
  });
  [...cars].sort((a, b) => b.progress - a.progress).forEach((car, rank) => { car.previousRank = rank + 1; });
  const ruts = new Float32Array(Math.ceil(track.length / RUT_SPACING) * RUT_LANES);
  const conditions = { wetness: track.weather.precipitation === 'rain' ? 0.28 : 0, raining: track.weather.precipitation === 'rain' };
  for (const car of cars) { car.ruts = ruts; car.conditions = conditions; sampleWheels(track, car); }
  return { track, cars, player: cars[playerIndex], opponents, modifiers, laps, time: 0, perfectStart: false, multiplayer,
    ruts, conditions };
}

export function minimumChassisHeight(contacts, origin, pitch, roll, width = 1) {
  const sinPitch = Math.sin(pitch);
  const across = Math.cos(pitch) * Math.sin(roll) * width;
  let height = -Infinity;
  for (let i = 0; i < WHEELS.length; i++) {
    const [x, z] = WHEELS[i];
    height = Math.max(height, contacts[i] - origin - x * across + z * sinPitch - MAX_JOUNCE);
  }
  return height;
}

function sampleWheels(track, car, dt = 0) {
  const cos = Math.cos(car.yaw);
  const sin = Math.sin(car.yaw);
  const cg = car.tune.powertrain.centerOfGravity;
  const transfer = clamp(car.acceleration * (0.0065 * cg), -0.14, 0.145);
  const roll = clamp(car.turnRate * car.speed * (0.0062 * cg), -0.15, 0.15);
  const damping = Math.exp(-Math.sqrt(car.tune.spring) * 1.55 * dt);
  let front = 0;
  let rear = 0;
  let drag = 0;
  let limit = 0;
  let mud = 0;
  car.rutDepth = 0;
  for (let i = 0; i < WHEELS.length; i++) {
    const [x, dz] = WHEELS[i];
    const dx = x * car.tune.width;
    const contact = track.project(car.x + dx * cos + dz * sin, car.z - dx * sin + dz * cos, car.point.s);
    const name = track.surfaceAt(contact.s, contact.lane);
    const surface = SURFACES[name];
    const rutDepth = car.ruts?.[rutIndex(track, contact.s, contact.lane)] ?? 0;
    car.rutDepth = Math.max(car.rutDepth, rutDepth);
    car.wheels[i] = contact.y;
    if (dt > 0) {
      const target = contact.y + (dz < 0 ? transfer : -transfer) + Math.sign(dx) * roll;
      const speed = (car.suspensionVelocity[i] + (target - car.ride[i]) * car.tune.spring * dt) * damping;
      const ride = car.ride[i] + speed * dt;
      const travel = clamp(ride, contact.y - MAX_JOUNCE, contact.y + 0.21);
      car.ride[i] = travel;
      car.suspensionVelocity[i] = ride === travel ? speed : 0;
    } else {
      car.ride[i] = contact.y;
      car.suspensionVelocity[i] = 0;
    }
    car.tyreSurface[i] = name;
    const load = clamp(1 + (contact.y - car.ride[i]) * 0.88, 0.79, 1.13);
    car.tyreLoad[i] = load;
    const water = surface.water ?? 0;
    const dynamicWetness = car.conditions?.wetness ?? 0;
    const wetLoss = water * (0.34 + smoothstep(24, 51, Math.abs(car.speed)) * 0.26);
    const hydroplane = smoothstep(31, 57, Math.abs(car.speed)) * smoothstep(0.045, 0.16, water) * 0.22;
    const compound = car.tune.tyre ?? { dryGrip: 1, wetGrip: 1, optimum: 84 };
    const wetAffinity = clamp(Math.max(water, dynamicWetness) * 7, 0, 1);
    const compoundGrip = mix(compound.dryGrip, compound.wetGrip, wetAffinity);
    const temperatureGrip = clamp(1 - Math.abs((car.tyreTemp?.[i] ?? 84) - compound.optimum) * 0.0045, 0.72, 1.03);
    const wearGrip = car.modifiers.endurance ? enduranceGrip(car.tyreWear?.[i] ?? 0) : Math.max(0.60, 1 - (car.tyreWear?.[i] ?? 0) * 0.42);
    const dynamicLoss = dynamicWetness * (name === 'wet' ? 0.09 : 0.27);
    const modifierGrip = car.modifiers?.reducedGrip ? 0.79 : 1;
    const grooveGrip = name === 'dirt' || name === 'mud' ? 1 + rutDepth * 0.11 : 1;
    const contactGrip = surface.grip * bodySurfaceGrip(car.tune, name, car.ability?.active > 0) * modifierGrip * grooveGrip * load * Math.max(0.28, 1 - wetLoss - hydroplane - dynamicLoss)
      * compoundGrip * temperatureGrip * wearGrip;
    if (i < 2) front += contactGrip;
    else rear += contactGrip;
    drag += surface.drag;
    limit += surface.limit;
    mud += Number(name === 'mud');
  }
  car.surface = track.surfaceAt(car.point.s, car.point.lane);
  car.grip = (front + rear) * 0.25;
  car.frontGrip = front * 0.5;
  car.rearGrip = rear * 0.5;
  const [fl, fr, rl, rr] = car.wheels;
  const slope = (fl + fr - rl - rr) / (2 * AXLE_LENGTH);
  const crossfall = (fr + rr - fl - rl) / (3.66 * car.tune.width);
  car.grade = dt > 0 ? damp(car.grade, slope, 10, dt) : slope;
  car.crossfall = dt > 0 ? damp(car.crossfall, crossfall, 11, dt) : crossfall;
  car.drag = drag / 4;
  car.limit = limit / 4;
  car.mudContact = mud / 4;
  if(car.grounded===false){car.grip=car.frontGrip=car.rearGrip=0;car.tyreLoad.fill(0);}
}

function spinTyres(car, dt) {
  for (let i = 0; i < WHEELS.length; i++) {
    const [x, z] = WHEELS[i];
    const rolling = car.speed - car.turnRate * x * car.tune.width;
    const locked = car.rearLocked && i > 1;
    const driveAxle = i > 1 || car.tune.powertrain.awd;
    const wheelspin = driveAxle && !locked ? car.wheelspin * (9.8 / Math.max(.1,car.tyreLoad[i])) : 0;
    const spin = rolling * (locked ? 0.16 : 1 - car.brakePedal * 0.09) + wheelspin;
    car.tyreSpeed[i] = damp(car.tyreSpeed[i], spin, locked ? 22 : 16, dt);
    const side = car.lateral - car.turnRate * z;
    car.tyreSlip[i] = clamp((Math.abs(spin - rolling) + Math.abs(side) * 0.76) / (6 + Math.abs(rolling) * 0.26), 0, 1.5);
    const water = SURFACES[car.tyreSurface[i]]?.water ?? 0;
    const targetTemp = car.ambientTemp + 47 + Math.abs(car.speed) * 0.43
      + car.tyreSlip[i] * 22 + car.brakePedal * 13 - water * 19;
    car.tyreTemp[i] = damp(car.tyreTemp[i], targetTemp, water > 0.08 ? 0.68 : 0.92, dt);
    const compound = car.tune.tyre ?? { wearRate: 1 };
    const wearRate = (0.000035 + Math.abs(car.speed) * 0.0000015
      + car.tyreSlip[i] ** 1.6 * 0.00023 + car.brakePedal * 0.000035) * compound.wearRate;
    car.tyreWear[i] = clamp(car.tyreWear[i] + (wearRate + Math.abs(car.speed) * (car.wearPerMeter ?? 0) * compound.wearRate * (1 + car.tyreSlip[i] * .15)) * dt, 0, 0.94);
  }
}

function applyBoost(car, input, speed, dt) {
  if (car.tune.boostDisabled) {
    car.boosting = car.turboOn = false;
    car.nitroBurst = car.nitroFuel = car.power.pressure = 0;
    return 0;
  }
  const engine = car.tune.powertrain;
  const disengaged = engine.gears && input.clutch;
  if (input.brake || input.reverse || input.inactive || speed < -0.45 || disengaged) car.nitroBurst = 0;
  else if (input.nitro) {
    if (car.nitroBurst > 0) car.nitroBurst = 0;
    else if (car.nitroFuel >= 0.18 && (input.throttle > 0 || speed > 1)) {
      car.nitroBurst = car.nitroToggle ? car.nitroFuel : Math.min(car.nitroFuel, car.tune.nitroDuration);
    }
  }
  const used = Math.min(car.nitroBurst, car.nitroFuel, dt);
  car.nitroBurst = Math.max(0, car.nitroBurst - used);
  car.nitroFuel = Math.max(0, car.nitroFuel - used);
  // A driver's toggle stays on across a lap refill. AI retain timed bursts.
  if (car.nitroToggle && used > 0) car.nitroBurst = car.nitroFuel;
  car.boosting = used > 0;
  if (car.boosting) car.nitroUsed = true;
  car.turboOn = Boolean(car.tune.induction?.turbo && car.tune.turbo > 0 && !disengaged && !input.brake && !input.reverse
    && input.throttle > 0 && car.power.rpm >= engine.redline * .40);
  const stage = car.tune.upgrades?.turbo ?? 0;
  const rev = car.power.rpm / engine.redline;
  const target = car.turboOn ? input.throttle * smoothstep(.40, .60, rev)
    * (car.power.shiftTime > 0 && !(car.tune.body === 'coupe' && car.ability?.active > 0) ? .52 : 1) : 0;
  car.power.pressure = damp(car.power.pressure, target, car.turboOn ? engine.spool * (.26 + stage * .035) : 12, dt);
  return car.tune.nitroPower * used / dt;
}

function drive(car, input, dt) {
  const { tune, power } = car;
  const engine = tune.powertrain;
  if(car.grounded===false){updatePowertrain(car,input,car.speed,dt);car.x+=car.vx*dt;car.z+=car.vz*dt;car.boosting=false;return;}
  stepBodyAbility(car, input, dt);
  car.impact = Math.max(0, car.impact - dt * 2.5);
  car.recovery = Math.max(0, car.recovery - dt);
  car.steer = damp(car.steer, input.steer, input.steer === 0 ? 18 : 9.5, dt);
  let forwardX = -Math.sin(car.yaw);
  let forwardZ = -Math.cos(car.yaw);
  const initialSpeed = car.vx * forwardX + car.vz * forwardZ;
  const speedAbs = Math.abs(initialSpeed);
  const delivery = updatePowertrain(car, input, initialSpeed, dt);
  const initialLateral = car.vx * -forwardZ + car.vz * forwardX;
  const slipAngle = Math.atan2(Math.abs(initialLateral), Math.max(1, speedAbs));
  const driftSpeed = smoothstep(7, 14, initialSpeed);
  // Grip follows the actual slide, so a brake tap can transition into a power drift.
  const slide = smoothstep(0.07, 0.24, slipAngle) * driftSpeed;
  const countersteer = smoothstep(0.05, 0.45, car.steer * Math.sign(initialLateral));
  const handbrake = input.brake > 0 && (input.drift ?? input.handbrake)
    && initialSpeed > 8 && (Math.abs(car.steer) > 0.24 || slide > 0.2);
  const driftGrip = handbrake ? driftSpeed : slide * mix(0.38, 0.86, power.throttle)
    * (1 - countersteer * 0.48) * (1 - smoothstep(0.65, 1.15, slipAngle));
  car.brakePedal = input.brake;
  car.rearLocked = handbrake;
  const boost = applyBoost(car, input, initialSpeed, dt);
  const aeroGrip = tune.downforce * (speedAbs / 49) ** 2;
  const grip = car.grip * tune.grip + aeroGrip;
  const frontLoad = clamp(0.52 - car.acceleration * 0.013 * engine.centerOfGravity, 0.35, 0.68);
  const driveDirection = input.throttle > 0 ? 1 : -Number(input.reverse > 0);
  const towardWall = (forwardX * car.point.nx + forwardZ * car.point.nz) * Math.sign(car.point.lane);
  // The wall can cancel the car's motion without stopping the driven wheels from turning it away.
  const pushingWall = car.wallContact && speedAbs < 0.9 && driveDirection * towardWall > 0.20;
  const steeringSpeed = pushingWall ? 4.8 : speedAbs;
  const steerSpeed = Math.min(steeringSpeed * 0.205, 1) * (2.2 / (1 + steeringSpeed * 0.027));
  const frontGrip = (car.frontGrip * tune.grip + aeroGrip) * (0.67 + frontLoad * 0.64);
  const steering = tune.steering * (1 - tune.powerSteerLoss * input.throttle);
  const rotation = steerSpeed * (0.58 + frontGrip * 0.42) * steering * (handbrake ? 1.33 : 1);
  const targetRate = car.steer * rotation * (pushingWall ? driveDirection : Math.sign(initialSpeed));
  car.turnRate = damp(car.turnRate, targetRate, mix(input.steer === 0 ? 25 : 19, 8 + countersteer * 8, slide), dt);
  car.yaw -= car.turnRate * dt;
  forwardX = -Math.sin(car.yaw);
  forwardZ = -Math.cos(car.yaw);
  const rightX = -forwardZ;
  const rightZ = forwardX;

  let longitudinal = car.vx * forwardX + car.vz * forwardZ;
  let lateral = car.vx * rightX + car.vz * rightZ;
  if (speedAbs > 0.15 || input.throttle > 0 || input.reverse > 0) lateral -= car.crossfall * 9.81 * dt;
  const naturalCap = Math.min(tune.topSpeed, car.limit + (tune.topSpeed - STOCK_TUNE.topSpeed) * 0.68);
  // Boost adds both wheel torque and usable speed; previously the ordinary speed
  // cap discarded turbo power at the end of every straight.
  const turboPressure = car.turboOn ? power.pressure : 0;
  const turboSpeed = turboPressure * (1.8 + tune.turbo * .46);
  const maxSpeed = Math.min(PEAK_SPEED, naturalCap + turboSpeed + (car.boosting ? 6.2 : 0));
  const gearing = tune.launch * Math.max(0, 1 - speedAbs / 42);
  const launch = car.launchTime / 0.80;
  car.launchTime = Math.max(0, car.launchTime - dt);
  const spool = turboPressure * tune.turbo * 1.80;
  const surge = power.gear === 1 ? engine.surge * power.pressure * smoothstep(6.5, 11, speedAbs) : 0;
  const torque = tune.torque + gearing + tune.superTorque + spool + surge + launch * 7.1;
  const driveForce = torque * (0.76 + grip * 0.24) * Math.max(0, 1 - Math.max(0, longitudinal) / (maxSpeed * 1.58));
  const draftForce = car.draft * (0.7 + speedAbs * 0.065);
  const signature = car.ability?.active > 0 ? tune.body === 'fastback' ? 1.22 : tune.body === 'ravager' && ['dirt','mud','gravel','snow'].includes(car.surface) ? 1.14 : 1 : 1;
  const demand = delivery * driveForce * signature + boost + draftForce;
  const rearGrip = (car.rearGrip * tune.grip + aeroGrip) * (0.72 + (1 - frontLoad) * 0.58);
  const launchGrip = 1 - smoothstep(6, 23, speedAbs);
  const driveGrip = engine.awd ? mix(rearGrip, frontGrip, 0.44) : rearGrip;
  const traction = (18.8 + launch * 3.5) * (0.56 + driveGrip * 0.44) * mix(1, engine.launchGrip, launchGrip)
    * (1 + turboPressure * smoothstep(10, 30, speedAbs) * .22);
  const slip = engine.spin * launchGrip * smoothstep(0.68, 1, power.throttle) * power.coupling;
  car.wheelspin = clamp((Math.max(0, (demand - traction) / traction) + slip + tune.superTorque * power.throttle * power.coupling * 0.042) * engine.control, 0, 0.76);
  const resistance = 0.30 + speedAbs * car.drag + speedAbs ** 2 * 0.0019 * tune.drag;
  const reversing = input.reverse > 0 && longitudinal < 0.9 && input.throttle === 0;
  const brakeForce = input.brake * (handbrake ? 12 : 26) * (tune.braking ?? 1) * (0.60 + car.grip * 0.40)
    + (input.reverse > 0 && !reversing ? 16.0 : 0) + (input.throttle > 0 && longitudinal < -0.9 ? 12 : 0);
  const coast = (resistance + brakeForce / engine.mass) * dt;
  longitudinal -= car.grade * 9.81 * dt;
  longitudinal = Math.sign(longitudinal) * Math.max(0, Math.abs(longitudinal) - coast);
  const delivered = Math.min(demand, traction * 1.12) * (1 - car.wheelspin * (engine.awd ? 0.24 : 0.48));
  longitudinal += (delivered - (reversing ? 7.1 * input.reverse * power.coupling : 0)) * dt;
  longitudinal = clamp(longitudinal, -10.5, Math.max(maxSpeed, initialSpeed - dt * 5));
  const combinedGrip = 1 - Math.min(1, demand / traction) * 0.13 - car.wheelspin * 0.27;
  const stability = mix(tune.stability ?? 1, 1, driftGrip);
  const friction = mix(8.1, 1.65, driftGrip) * rearGrip ** 1.30 * combinedGrip * stability;
  const lateralChange = lateral * (1 - Math.exp(-(friction + (speedAbs < 3 ? 5 : 0)) * dt));
  const lateralLimit = mix(30, 12, driftGrip) * grip * combinedGrip * stability * dt;
  lateral -= clamp(lateralChange, -lateralLimit, lateralLimit);
  car.vx = forwardX * longitudinal + rightX * lateral;
  car.vz = forwardZ * longitudinal + rightZ * lateral;
  car.x += car.vx * dt;
  car.z += car.vz * dt;
  car.acceleration = damp(car.acceleration, (longitudinal - initialSpeed) / dt, 8, dt);
  const driftAngle = Math.atan2(Math.abs(lateral), Math.max(1, Math.abs(longitudinal)));
  car.drifting = longitudinal > 8 && Math.abs(lateral) > 2
    && driftAngle > 0.085 && driftAngle < 1.15;
  car.braking = brakeForce > 1;
  if (car.mudContact > 0 || car.surface === 'dirt' || car.surface === 'gravel') {
    const splatter = car.mudContact * 0.0082 + (car.surface === 'dirt' ? 0.00037 : 0.0001);
    car.dirt = clamp(car.dirt + speedAbs * splatter * dt, 0, 1);
  }
}

function constrain(track, car) {
  const point = track.project(car.x, car.z, car.point.s);
  const alongRight = Math.cos(car.yaw) * point.nx - Math.sin(car.yaw) * point.nz;
  const alongFront = -Math.sin(car.yaw) * point.nx - Math.cos(car.yaw) * point.nz;
  const limit = WALL_EDGE - Math.abs(alongRight) * HALF_WIDTH * car.tune.width - Math.abs(alongFront) * HALF_LENGTH - 0.06;
  car.wallContact = Math.abs(point.lane) >= limit - 0.035;
  if (Math.abs(point.lane) <= limit) return point;

  const edge = Math.sign(point.lane);
  const nx = point.nx * edge;
  const nz = point.nz * edge;
  const overlap = Math.abs(point.lane) - limit;
  car.x -= nx * overlap;
  car.z -= nz * overlap;
  const outward = car.vx * nx + car.vz * nz;
  if (outward > 0) {
    const loss = clamp(0.993 - outward * 0.008, 0.72, 0.993);
    car.vx = (car.vx - outward * nx * 1.20) * loss;
    car.vz = (car.vz - outward * nz * 1.20) * loss;
    car.turnRate *= clamp(1 - outward * 0.018, 0.63, 1);
    const impact = clamp((outward - 1.2) * 0.062, 0, 1);
    car.impact = Math.max(car.impact, impact);
  }
  return track.project(car.x, car.z, point.s);
}

function footprint(car) {
  const x = Math.cos(car.yaw);
  const z = -Math.sin(car.yaw);
  return { right: [x, z], forward: [z, -x], halfWidth: HALF_WIDTH * car.tune.width };
}

function extent({ right, forward, halfWidth }, x, z) {
  return halfWidth * Math.abs(right[0] * x + right[1] * z) + HALF_LENGTH * Math.abs(forward[0] * x + forward[1] * z);
}

function collide(a, b) {
  if(Math.abs((a.verticalY??a.point.y)-(b.verticalY??b.point.y))>2)return;
  if (a.finished || a.disconnected || b.finished || b.disconnected) return;
  if (a.recovery > 0 || b.recovery > 0) return;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  if (dx * dx + dz * dz > 26) return;
  const axesA = footprint(a);
  const axesB = footprint(b);
  let penetration = Infinity;
  let nx = 0;
  let nz = 0;
  for (const [x, z] of [axesA.right, axesA.forward, axesB.right, axesB.forward]) {
    const distance = dx * x + dz * z;
    const overlap = extent(axesA, x, z) + extent(axesB, x, z) - Math.abs(distance);
    if (overlap <= 0) return;
    if (overlap < penetration) {
      penetration = overlap;
      nx = x * (distance >= 0 ? 1 : -1);
      nz = z * (distance >= 0 ? 1 : -1);
    }
  }
  a.lapValid = b.lapValid = false;
  a.collisionSerial++; b.collisionSerial++;
  const correction = penetration * 0.515;
  a.x -= nx * correction;
  a.z -= nz * correction;
  b.x += nx * correction;
  b.z += nz * correction;
  const closing = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
  if (closing > 0) {
    const impulse = closing * 0.54;
    a.vx -= nx * impulse;
    a.vz -= nz * impulse;
    b.vx += nx * impulse;
    b.vz += nz * impulse;
    const impact = clamp((closing - 1.7) * 0.052, 0, 0.85);
    a.impact = Math.max(a.impact, impact);
    b.impact = Math.max(b.impact, impact);
  }
}

function updateBattleAndDraft(race, car) {
  const { track } = race;
  car.draft = 0;
  car.battling = false;
  for (const other of race.cars) {
    if (other === car || other.finished || other.disconnected || other.recovery > 0) continue;
    const half = track.length * 0.5;
    const gap = wrap(other.point.s - car.point.s + half, track.length) - half;
    const separation = Math.abs(other.point.lane - car.point.lane);
    if (gap > 3.5 && gap < 24 && separation < 3.2) {
      const gapFactor = 1 - smoothstep(4, 24, gap);
      const laneFactor = 1 - smoothstep(1.5, 3.2, separation);
      car.draft = Math.max(car.draft, gapFactor * laneFactor);
    }
    if (Math.abs(gap) < 7.5 && separation > 1.9 && separation < 6.3) car.battling = true;
  }
  car.drafting = car.draft > 0.18;
}

export function recover(race, car = race.player) {
  if (race.drag) return;
  const { track } = race;
  if (car.eliminated || car.finished) return;
  car.recoveryCount = (car.recoveryCount || 0) + 1; car.lapValid = car.ghostLapValid = false;
  if (race.solo?.id === 'pursuit') race.solo.bust = Math.min(1, race.solo.bust + .20);
  const spots = [0, -3.6, 3.6].map((lane) => track.sample(car.point.s, lane));
  const point = spots.find((spot) => race.cars.every((other) => other === car || Math.hypot(spot.x - other.x, spot.z - other.z) > 4.9)) ?? spots[0];
  car.x = point.x;
  car.z = point.z;
  car.point = point;
  if(car.verticalY!==undefined){car.verticalY=point.y;car.verticalVelocity=0;car.grounded=true;}
  car.yaw = heading(point.tx, point.tz);
  car.vx = car.vz = car.speed = car.lateral = car.steer = car.stuck = car.wrongWay = car.acceleration = car.impact = 0;
  car.turnRate = car.nitroBurst = car.wheelspin = car.launchTime = 0;
  car.passTarget = null;
  car.driftUntil = car.driftCooldown = 0;
  car.tyreSpeed.fill(0);
  car.tyreSlip.fill(0);
  const manual = car.power.manual;
  car.power = createPowertrain(car.tune.powertrain);
  car.power.manual = manual;
  car.drifting = car.braking = car.wallContact = false;
  car.boosting = car.turboOn = false;
  car.recovery = 0.8;
  sampleWheels(track, car);
}

// Predict only this driver's motion. Race clocks, other cars, collision results,
// laps, finishes, weather, and road grooves remain authoritative on the host.
export function stepPredictedCar(race, car, input, dt = STEP) {
  if (car.finished || car.disconnected) return;
  if (!input.inactive) car.power.manual = Boolean(input.manual);
  if (race.countdown > 0) return;
  if (input.launch && input.throttle > 0 && !input.clutch && race.time <= PERFECT_START_WINDOW) car.launchTime = 0.8;
  updateBattleAndDraft(race, car);
  drive(car, input, dt);
  car.point = constrain(race.track, car);
  car.speed = -Math.sin(car.yaw) * car.vx - Math.cos(car.yaw) * car.vz;
  car.lateral = Math.cos(car.yaw) * car.vx - Math.sin(car.yaw) * car.vz;
  sampleWheels(race.track, car, dt); spinTyres(car, dt);
}

function stepDragRace(race,playerInput,dt) {
  if (race.complete) return;
  race.time+=dt;
  if (race.drag.phase==='armed' && race.time>=race.drag.greenAt) race.drag.phase='racing';
  for (const car of race.cars) {
    if (car.finished) continue;
    const input=prepareDragInput(race,car,car===race.player?playerInput:dragBotInput(race,car),dt);
    const oldProgress=car.progress;
    drive(car,input,dt);
    if (car.burningOut || (input.brake && Math.abs(car.vx)<.3)) {
      car.x=oldProgress;car.vx=car.vz=car.speed=0;
      if(car.burningOut)car.wheelspin=.76;
    }
    if (race.drag.phase!=='racing') car.vx=clamp(car.vx,-1.5,3);
    car.point=race.track.sample(car.x,car.dragLane);
    car.x=car.point.x;car.z=car.point.z;car.vz=0;car.yaw=-Math.PI/2;
    car.speed=car.vx;car.progress=car.point.s;car.furthest=Math.max(car.furthest,car.progress);
    stepCompetitiveCar(race,car,oldProgress,dt);
    sampleWheels(race.track,car,dt);spinTyres(car,dt);
    if (race.complete) break;
  }
  stepDragStaging(race,dt);
  if (race.cars.every(c=>c.finished)) {
    race.complete=true;race.drag.phase='results';race.drag.winner=standings(race)[0].index;
  }
}

export function stepRace(race, playerInput, dt = STEP) {
  if (race.drag) {stepDragRace(race,playerInput,dt);return;}
  if (race.solo?.done) return;
  const { track, cars } = race;
  const clutchHeld = race.player.tune.powertrain.gears && playerInput.clutch;
  if (race.multiplayer) {
    for (const car of cars) {
      const input = race.inputsByIndex?.[car.index] ?? (car === race.player ? playerInput : null);
      if (input?.launch && input.throttle > 0 && !input.clutch && race.time <= PERFECT_START_WINDOW) car.launchTime = 0.8;
    }
    race.perfectStart = cars.some(car => car.launchTime > 0);
  } else if (!race.perfectStart && playerInput.launch && playerInput.throttle > 0 && !clutchHeld && race.time <= PERFECT_START_WINDOW) {
    race.perfectStart = true;
    race.player.launchTime = 0.8;
  }
  race.time += dt;
  const previous = cars.map((car) => car.point.s);
  const priorImpacts = cars.map((car) => car.impact);

  for (const car of cars) {
    if (car.finished) continue;
    updateBattleAndDraft(race, car);
    let input = race.multiplayer
      ? race.inputsByIndex?.[car.index] ?? (car === race.player ? playerInput : { throttle: 0, reverse: 0, steer: 0, brake: 0, clutch: false, nitro: false })
      : car === race.player ? playerInput : car.police ? policeInput(race, car, dt)
        : botInput(race, car, dt);
    input=prepareCompetitiveCar(race,car,input);
    drive(car, input, dt);
    car.point = constrain(track, car);
    if(race.competitive?.mode==='championship')car.verticalY=car.point.y;
  }
  for (let a = 0; a < cars.length; a++) {
    for (let b = a + 1; b < cars.length; b++) collide(cars[a], cars[b]);
  }
  for (const car of cars) {
    if (car.finished) continue;
    car.point = constrain(track, car);
    car.conditions = race.conditions;
    const roadSurface = track.surfaceAt(car.point.s, car.point.lane);
    if (roadSurface === 'dirt' || roadSurface === 'mud' || roadSurface === 'snow') {
      const index = rutIndex(track, car.point.s, car.point.lane);
      race.ruts[index] = Math.min(1, race.ruts[index] + dt * (race.multiplayer ? 0.04 : car.index === 0 ? 0.033 : 0.045));
    }
    const sin = Math.sin(car.yaw);
    const cos = Math.cos(car.yaw);
    car.speed = -sin * car.vx - cos * car.vz;
    car.lateral = cos * car.vx - sin * car.vz;
    const delta = wrap(car.point.s - previous[car.index] + track.length / 2, track.length) - track.length / 2;
    if (Math.abs(car.point.lane) > GRAVEL_EDGE) { car.offTrackTime += dt; car.lapValid = car.ghostLapValid = false; }
    if (car.recovery > 0) car.lapValid = car.ghostLapValid = false;
    if (car.drafting && car.speed > 30 / 3.6 && car === race.player) car.slipstreamSeconds += dt;
    const oldProgress = car.progress;
    car.progress += delta;
    car.furthest = Math.max(car.progress, car.furthest);
    car.wrongWay = delta < -0.023 ? Math.min(2, car.wrongWay + dt) : Math.max(0, car.wrongWay - dt * 1.6);
    const startTime = race.time - dt;
    if (oldProgress < 0 && car.progress >= 0 && !car.started) {
      car.started = true;
      car.lastLapAt = startTime + dt * -oldProgress / delta;
    }
    if (car.impact > priorImpacts[car.index] + 0.08) { car.contactCount++; car.lapValid = false; }
    const completed = Math.min(race.laps, Math.floor(Math.max(0, car.furthest) / track.length));
    if (completed > car.lap) {
      const crossing = startTime + dt * clamp((completed * track.length - oldProgress) / delta, 0, 1);
      car.lastGhostLapValid = car.started && car.ghostLapValid;
      car.ghostLapValid = true;
      car.lastLapValid = car.started && car.lapValid;
      if (car.lastLapValid) car.cleanLaps++;
      car.lapValid = true;
      car.lapSplit = crossing - car.lastLapAt;
      car.bestLap = car.bestLap === null ? car.lapSplit : Math.min(car.bestLap, car.lapSplit);
      car.lastLapAt = crossing;
      car.lap = completed;
      car.nitroFuel = Math.min(car.nitroCapacity, car.nitroFuel + car.nitroCapacity * (race.modifiers.endurance ? .08 : .55));
      if (completed === race.laps) {
        car.penaltySeconds = !race.multiplayer && !race.competitive && !race.solo && car.index === 0 && car.offTrackTime > 3 ? Math.ceil((car.offTrackTime - 3) * 2) : 0;
        car.finishTime = crossing + car.penaltySeconds;
        car.finished = true;
      }
    }
    stepCompetitiveCar(race,car,oldProgress,dt);
    sampleWheels(track, car, dt);
    spinTyres(car, dt);
    if (!race.multiplayer && car !== race.player) {
      car.stuck = Math.abs(delta) < 0.021 ? car.stuck + dt : Math.max(0, car.stuck - dt * 2);
      if (car.stuck > 3.3 || car.wrongWay > 1.65) recover(race, car);
    }
  }
  stepSoloMode(race, dt);
  const playerRank = standings(race).indexOf(race.player) + 1;
  if (playerRank < race.player.previousRank) race.player.overtakes++;
  race.player.previousRank = playerRank;
  const baseWet = track.weather.precipitation === 'rain';
  const weatherTime = race.modifiers.endurance ? race.time % 300 : race.time;
  const shower = !baseWet || weatherTime < 42 ? 0 : weatherTime < 105 ? (weatherTime - 42) / 63 : weatherTime < 168 ? 1 - (weatherTime - 105) / 63 : 0;
  const rainfall = baseWet
    ? weatherTime < 42 ? 0.28 : weatherTime < 105 ? 0.28 + shower * 0.64 : weatherTime < 168 ? 0.92 - (weatherTime - 105) / 63 * 0.88 : 0.04
    : shower * 0.64;
  race.conditions.wetness = clamp(rainfall, 0, 0.92);
  race.conditions.raining = race.conditions.wetness > 0.18;
}

export function standings(race) {
  if (race.solo?.id === 'elimination') return soloStandings(race);
  return race.cars.filter(car => !car.disconnected).sort((a, b) => {
    if (a.finishTime !== null || b.finishTime !== null) return (a.finishTime ?? Infinity) - (b.finishTime ?? Infinity);
    return b.progress - a.progress || a.index - b.index;
  });
}

// Equipment benchmark on a level road, using the actual drivetrain and contact model.
const benchmarkCache=new Map();
export function measureVehicle(tune) {
  const key=JSON.stringify([tune.powertrain.id,tune.upgrades,tune.body,tune.bodyBuild,tune.works,tune.tyre]);
  if(benchmarkCache.has(key))return benchmarkCache.get(key);
  const point=(s,lane=0)=>({s:wrap(s,100000),lane,x:s,z:lane,y:0,tx:1,tz:0,nx:0,nz:1,curve:0,offset:Math.abs(lane)});
  const track={length:100000,weather:{},course:{weather:'clear'},sample:point,project:(x,z)=>point(x,z),surfaceAt:()=> 'asphalt'};
  const r=makeRace(track,{tune,drivers:[DRIVERS[0]]}),c=r.player,dt=.1;
  const input={throttle:1,brake:0,steer:0,reverse:0};let acceleration=0;
  for(let i=0;i<300;i++){
    drive(c,input,dt);c.point=point(c.x,c.z);c.speed=c.vx;sampleWheels(track,c,dt);spinTyres(c,dt);
    if(i===39)acceleration=c.speed/4;
  }
  const topSpeed=c.speed;c.vx=25;c.vz=0;c.speed=25;
  for(let i=0;i<5;i++){drive(c,{...input,throttle:0,brake:1},dt);c.speed=c.vx;}
  const braking=(25-c.speed)/.5,tyre=tune.tyre;
  const result={acceleration,topSpeed,braking,asphalt:tune.grip*tyre.dryGrip*bodySurfaceGrip(tune,'asphalt'),dirt:tune.grip*tyre.dryGrip*.8*bodySurfaceGrip(tune,'dirt')};
  benchmarkCache.set(key,result);return result;
}
