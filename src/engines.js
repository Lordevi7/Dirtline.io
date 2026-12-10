import { clamp, damp, mix, smoothstep, TAU } from './math.js';

// Convert engine output in Nm into the game's arcade drive-force units.
export const TORQUE_PER_DRIVE_UNIT = 20;

export const ENGINES = {
  inline: {
    name: 'Inline', price: 0, layout: 'Turbo inline-4 · RWD', color: '#9be5ff',
    factoryTurbo:true,
    detail: 'A sharp throttle and a popping launch limiter. Clean initial bite turns into a hard boost surge midway through first.',
    tip: 'Stage the revs, then short-shift or lift if the turbo breaks traction on a tight exit.',
    idle: 1290, staged: 6650, redline: 9250, gears: [15.4, 24.7, 35.5, 47.8, 64.0], shiftAt: 0.94, shiftDelay: 0.10,
    torque: 304, topSpeed: 53, mass: 1, response: 31, band: [0.96, 1.02, 1.035],
    grip: 1, steering: 1, centerOfGravity: 1, launchGrip: 1, spin: 0.07, control: 0.98,
    turboGain: 1, spool: 14, surge: 3.4, vibration: 0.003,
  },
  v: {
    name: 'V Series', price: 65_000, layout: 'Cross-plane V8 · RWD', color: '#ff9270',
    detail: 'A deep-chested V8 with immediate torque, strong straight-line pull and easy rear wheelspin on a full-throttle launch.',
    tip: 'Use Shift to stage the clutch. Let it engage while feathering W for cleaner rear grip.',
    idle: 950, staged: 4800, redline: 8450, gears: [16.8, 26.6, 38.2, 51.0, 65.5], shiftAt: 0.92, shiftDelay: 0.16,
    torque: 348, topSpeed: 55, mass: 1.07, response: 32, band: [1.10, 1.035, 1.09],
    grip: 0.99, steering: 0.98, centerOfGravity: 1.10, launchGrip: 0.99, spin: 0.34, control: 1.04,
    turboGain: 0.82, spool: 8.5, surge: 0, vibration: 0.012,
  },
  w: {
    name: 'W Series', price: 75_000, layout: 'Triple-bank W · AWD', color: '#e9c36f', awd: true,
    factoryTurbo:true,
    detail: 'A heavy, high-boost W engine. Launch control squats the chassis and feeds all four wheels before the long top-end pull.',
    tip: 'Full throttle works well at launch. Brake earlier for tight turns to account for the extra weight.',
    idle: 920, staged: 5700, redline: 8650, gears: [17.8, 28.4, 40.0, 53.5, 66.5], shiftAt: 0.94, shiftDelay: 0.088,
    torque: 396, topSpeed: 57.5, mass: 1.19, response: 23, band: [1.02, 1.075, 1.14],
    grip: 1.015, steering: 0.949, centerOfGravity: 1.14, launchGrip: 1.29, spin: 0.012, control: 0.23,
    turboGain: 1.48, spool: 6.7, surge: 0, vibration: 0.006,
  },
  flat: {
    name: 'Flat', price: 50_000, layout: 'Boxer flat-six · RWD', color: '#b2ef82',
    detail: 'A low boxer that puts power down cleanly, keeps body roll low and rotates crisply into tight corners.',
    tip: 'Stay smooth on the throttle through corner entry. This setup gives up top speed for balance.',
    idle: 1100, staged: 5400, redline: 8900, gears: [15.0, 24.4, 34.3, 46.2, 63.2], shiftAt: 0.93, shiftDelay: 0.12,
    torque: 296, topSpeed: 51.5, mass: 0.985, response: 27, band: [1.02, 1.01, 0.98],
    grip: 1.09, steering: 1.094, centerOfGravity: 0.65, launchGrip: 1.14, spin: 0.018, control: 0.57,
    turboGain: 0.77, spool: 9.6, surge: 0, vibration: 0.003,
  },
  rotary: {
    name: 'Rotary', price: 55_000, layout: 'Twin rotor · RWD', color: '#dfa7fc',
    detail: 'Light and quick to rev, with an uneven idle and a screaming top end. Low-RPM launches bog; high revs wake it up.',
    tip: 'Hold Shift + W on the grid and release Shift on green. In manual, take it close to redline before shifting.',
    idle: 1770, staged: 10300, redline: 11800, gears: [13.9, 21.0, 30.1, 41.0, 53.8, 65.2], shiftAt: 0.97, shiftDelay: 0.075,
    torque: 304, topSpeed: 54, mass: 0.932, response: 44, band: [0.55, 0.96, 1.19],
    grip: 1.026, steering: 1.035, centerOfGravity: 0.86, launchGrip: 1.01, spin: 0.056, control: 0.85,
    turboGain: 1.04, spool: 15, surge: 0, vibration: 0.005,
  },
};

export const DEFAULT_ENGINE = 'inline';

// Gauge limits describe the engine, rather than a generic percentage dial.
const REDLINES={inline:[7000,6500],v:[7500,7000],w:[6500,6500],flat:[7500,7000],rotary:[9000,9000]};
export function rpmSpecification(id,boosted=false) {
  const redline=(REDLINES[id]??REDLINES.inline)[Number(boosted)];
  return {idle:1000,redline,staged:redline*(id==='rotary'?.91:.76),gaugeMax:redline>8000?10000:8000,
    midrange:id==='rotary'?[4500,6800]:boosted?[1750,4000]:[2500,4500]};
}
for(const [id,engine] of Object.entries(ENGINES))Object.assign(engine,rpmSpecification(id,engine.factoryTurbo===true));

export const engineChoice = (id) => Object.hasOwn(ENGINES, id) ? id : DEFAULT_ENGINE;

export function createPowertrain(engine) {
  return { gear: 1, manual: false, rpm: engine.idle, throttle: 0, coupling: 1, shiftTime: 0, pressure: 0, limiter: false, phase: 0 };
}

export function stagePowertrain(car, throttle, clutch, dt) {
  const { power, tune } = car;
  const engine = tune.powertrain;
  power.throttle = Number(throttle);
  power.coupling = engine.gears && clutch ? 0 : 1;
  const target = throttle ? engine.staged : engine.idle;
  power.rpm = damp(power.rpm, target, engine.response * 0.44, dt);
  power.limiter = Boolean(engine.gears && throttle && power.rpm > engine.staged * 0.96);
  power.phase = (power.phase + power.rpm * dt * 0.065) % TAU;
}

function requestedGear(power, engine, input, speed) {
  const gear = power.gear;
  if (power.manual) {
    const request = clamp(gear + (input.gearShift ?? 0), 1, engine.gears.length);
    return speed <= engine.gears[request - 1] * 1.055 ? request : gear;
  }
  if (input.reverse > 0 || speed < 4) return 1;
  if (gear < engine.gears.length && speed >= engine.gears[gear - 1] * engine.shiftAt) return gear + 1;
  if (gear > 1 && speed < engine.gears[gear - 2] * 0.73) return gear - 1;
  return gear;
}

function torqueBand(engine, rpm) {
  const [low, mid, high] = engine.band;
  const [start,end]=engine.midrange??[engine.redline*.25,engine.redline*.55];
  return rpm<start?mix(low,mid,(rpm-engine.idle)/Math.max(1,start-engine.idle))
    :rpm<=end?mid:mix(mid,high,(rpm-end)/Math.max(1,engine.redline-end));
}

// Estimated peak mechanical horsepower at full load. Use the same torque band
// and turbo contribution as the driving model; nitro is a temporary assist.
export function peakHorsepower(tune) {
  const engine = tune.powertrain;
  const torque = tune.torqueNm + (tune.turbo ?? 0) * 1.8 * TORQUE_PER_DRIVE_UNIT;
  let peak = 0;
  for (let step = 0; step <= 100; step++) {
    const rev = step / 100, rpm = engine.idle + (engine.redline - engine.idle) * rev;
    peak = Math.max(peak, torque * torqueBand(engine, rpm) * rpm / 7120.909);
  }
  return Math.round(peak);
}

export function updatePowertrain(car, input, speed, dt) {
  const { power, tune } = car;
  const engine = tune.powertrain;
  const speedAbs = Math.abs(speed);
  power.throttle = input.throttle > 0 ? damp(power.throttle, input.throttle, engine.response, dt) : 0;
  power.shiftTime = Math.max(0, power.shiftTime - dt);
  if (power.shiftTime === 0) {
    const gear = requestedGear(power, engine, input, Math.max(0, speed));
    if (gear !== power.gear) {
      power.lastShift = Math.sign(gear-power.gear);
      power.shiftSerial = (power.shiftSerial || 0) + 1;
      power.gear = gear;
      power.shiftTime = engine.shiftDelay;
    }
  }

  power.coupling = input.clutch ? 0 : damp(power.coupling, 1, engine.id === 'v' ? 11 : Math.max(16, engine.response * 0.57), dt);
  const ratio = speedAbs / engine.gears[power.gear - 1];
  const driveRpm = engine.idle + (engine.redline - engine.idle) * clamp(ratio, 0, 1);
  const slipFloor = engine.staged * (engine.id === 'rotary' ? 0.46 : 0.61);
  const launchRpm = engine.idle + (slipFloor - engine.idle) * power.throttle * (1 - smoothstep(4, 10, speedAbs));
  const freeRpm = engine.idle + ((speedAbs < 7 ? engine.staged : engine.redline * 0.994) - engine.idle) * power.throttle;
  const target = input.clutch ? freeRpm : Math.max(driveRpm, launchRpm);
  const fallRate = speedAbs < 8 && power.throttle > 0 ? 3.5 : power.shiftTime > 0 ? 28 : 19;
  power.rpm = damp(power.rpm, target, target >= power.rpm ? engine.response * 0.64 : fallRate, dt);
  power.limiter = power.throttle > 0.25 && (ratio > 0.986 || Boolean(input.clutch && speedAbs < 7 && power.rpm > engine.staged * 0.96));
  power.phase = (power.phase + power.rpm * dt * 0.065) % TAU;

  const rev = clamp((power.rpm - engine.idle) / (engine.redline - engine.idle), 0, 1);
  const bog = power.manual && power.gear > 1 ? mix(0.53, 1, smoothstep(0.05, 0.37, ratio)) : 1;
  const cut = 1 - smoothstep(0.973, 1.035, ratio) * 0.985;
  const stagedPull = engine.id === 'rotary' && power.gear === 1 ? 0.37 * smoothstep(0.65, 0.85, rev) * (1 - smoothstep(4, 10, speedAbs)) : 0;
  return power.throttle * (torqueBand(engine, power.rpm) + stagedPull) * bog * cut * power.coupling * (power.shiftTime > 0 && !(tune.body === 'coupe' && car.ability?.active > 0) ? 0.16 : 1);
}
