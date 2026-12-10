import { clamp } from './math.js';

// These voices are separate, continuously running layers. RPM and throttle drive
// their pitch, filtering, and gain so the race loop has no sample seams.
const VOICES = {
  inline: { cylinders: 4, order: 0.96, ratio: 2.03, wave: 'sawtooth', harmonic: 'sawtooth', brightness: 1500,
    body: 0.21, sub: 0.075, harmonicMix: 0.34, exhaust: 0.11, induction: 0.068, pulse: 0.42,
    turbo: 0.073, compressor: 0.035, gear: 0.012, overrun: 0.055, crackle: 1.15, bark: 0.9, bang: 0.8, spool: 1.0 },
  v: { cylinders: 8, order: 0.64, ratio: 1.48, wave: 'sawtooth', harmonic: 'triangle', brightness: 1040,
    body: 0.25, sub: 0.15, harmonicMix: 0.28, exhaust: 0.15, induction: 0.031, pulse: 0.55,
    turbo: 0.028, compressor: 0.012, gear: 0.016, overrun: 0.065, crackle: 1.26, bark: 1.24, bang: 1.35, spool: 0.55 },
  w: { cylinders: 16, order: 0.61, ratio: 1.94, wave: 'sawtooth', harmonic: 'sawtooth', brightness: 1150,
    body: 0.23, sub: 0.18, harmonicMix: 0.24, exhaust: 0.13, induction: 0.102, pulse: 0.35,
    turbo: 0.073, compressor: 0.065, gear: 0.014, overrun: 0.044, crackle: 0.82, bark: 0.82, bang: 0.92, spool: 1.15 },
  flat: { cylinders: 6, order: 1.08, ratio: 2.38, wave: 'sawtooth', harmonic: 'triangle', brightness: 1780,
    body: 0.20, sub: 0.09, harmonicMix: 0.35, exhaust: 0.105, induction: 0.025, pulse: 0.32,
    turbo: 0.021, compressor: 0.01, gear: 0.033, overrun: 0.063, crackle: 0.92, bark: 1.05, bang: 0.88, spool: 0.48 },
  rotary: { cylinders: 3, order: 1.67, ratio: 2.47, wave: 'sawtooth', harmonic: 'sawtooth', brightness: 2450,
    body: 0.18, sub: 0.035, harmonicMix: 0.52, exhaust: 0.12, induction: 0.053, pulse: 0.2,
    turbo: 0.032, compressor: 0.018, gear: 0.011, overrun: 0.083, crackle: 1.42, bark: 1.1, bang: 0.95, spool: 0.63 },
  electric: { cylinders: 0, order: 0, ratio: 2.36, wave: 'sine', harmonic: 'sine', brightness: 4200,
    body: 0.12, sub: 0.045, harmonicMix: 0.5, exhaust: 0, induction: 0, pulse: 0,
    turbo: 0, compressor: 0, gear: 0.024, overrun: 0, crackle: 0, bark: 0, bang: 0, spool: 0 },
};

const set = (param, value, time, smoothing = 0.055) => param.setTargetAtTime(Math.max(0, value), time, smoothing);

export function createAudio() {
  let adMuted = false;
  let context;
  let master;
  let noiseBuffer;
  let engine;
  let harmonic;
  let engineFilter;
  let engineGain;
  let harmonicGain;
  let pulse;
  let pulseDepth;
  let sub;
  let subFilter;
  let subGain;
  let exhaustGain;
  let exhaustHigh;
  let exhaustLow;
  let inductionGain;
  let inductionHigh;
  let inductionLow;
  let overrunGain;
  let overrunFilter;
  let turbo;
  let turboFilter;
  let turboGain;
  let compressor;
  let compressorFilter;
  let compressorGain;
  let gearbox;
  let gearboxFilter;
  let gearboxGain;
  let tireFilter;
  let tireGain;
  let voiceId;
  let lastState;
  let nextPop = 0;
  let demo;
  let unavailable = false;
  let muted = false;
  try {
    muted = localStorage.getItem('dirtline.sound') === 'off';
  } catch { /* Sound remains available when storage is blocked. */ }

  function oscillator(type, frequency, filter, gain) {
    const node = context.createOscillator();
    node.type = type;
    node.frequency.value = frequency;
    node.connect(filter).connect(gain).connect(master);
    node.start();
    return node;
  }

  function initialize() {
    context = new AudioContext();
    master = context.createGain();
    master.gain.value = muted || adMuted ? 0 : 0.62;
    master.connect(context.destination);

    noiseBuffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const samples = noiseBuffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

    engineFilter = context.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 540;
    engineGain = context.createGain();
    engineGain.gain.value = 0;
    engine = context.createOscillator();
    engine.type = 'sawtooth';
    engine.frequency.value = 42;
    engine.connect(engineFilter).connect(engineGain).connect(master);

    harmonicGain = context.createGain();
    harmonicGain.gain.value = 0;
    harmonic = context.createOscillator();
    harmonic.type = 'triangle';
    harmonic.frequency.value = 84;
    harmonic.connect(harmonicGain).connect(engineFilter);

    pulseDepth = context.createGain();
    pulseDepth.gain.value = 0;
    pulse = context.createOscillator();
    pulse.type = 'square';
    pulse.frequency.value = 48;
    pulse.connect(pulseDepth).connect(engineGain.gain);

    subFilter = context.createBiquadFilter();
    subFilter.type = 'lowpass';
    subFilter.frequency.value = 170;
    subGain = context.createGain();
    subGain.gain.value = 0;
    sub = context.createOscillator();
    sub.type = 'sine';
    sub.frequency.value = 30;
    sub.connect(subFilter).connect(subGain).connect(master);

    exhaustHigh = context.createBiquadFilter();
    exhaustHigh.type = 'highpass';
    exhaustHigh.frequency.value = 80;
    exhaustLow = context.createBiquadFilter();
    exhaustLow.type = 'lowpass';
    exhaustLow.frequency.value = 1500;
    exhaustGain = context.createGain();
    exhaustGain.gain.value = 0;
    const exhaust = context.createBufferSource();
    exhaust.buffer = noiseBuffer;
    exhaust.loop = true;
    exhaust.connect(exhaustHigh).connect(exhaustLow).connect(exhaustGain).connect(master);
    exhaust.start();

    inductionHigh = context.createBiquadFilter();
    inductionHigh.type = 'highpass';
    inductionHigh.frequency.value = 520;
    inductionLow = context.createBiquadFilter();
    inductionLow.type = 'lowpass';
    inductionLow.frequency.value = 6200;
    inductionGain = context.createGain();
    inductionGain.gain.value = 0;
    const intake = context.createBufferSource();
    intake.buffer = noiseBuffer;
    intake.loop = true;
    intake.connect(inductionHigh).connect(inductionLow).connect(inductionGain).connect(master);
    intake.start();

    overrunFilter = context.createBiquadFilter();
    overrunFilter.type = 'bandpass';
    overrunFilter.frequency.value = 2600;
    overrunFilter.Q.value = 0.72;
    overrunGain = context.createGain();
    overrunGain.gain.value = 0;
    const overrun = context.createBufferSource();
    overrun.buffer = noiseBuffer;
    overrun.loop = true;
    overrun.connect(overrunFilter).connect(overrunGain).connect(master);
    overrun.start();

    turboFilter = context.createBiquadFilter();
    turboFilter.type = 'lowpass';
    turboFilter.frequency.value = 430;
    turboFilter.Q.value = 0.55;
    turboGain = context.createGain();
    turboGain.gain.value = 0;
    turbo = oscillator('sine', 420, turboFilter, turboGain);

    compressorFilter = context.createBiquadFilter();
    compressorFilter.type = 'lowpass';
    compressorFilter.frequency.value = 390;
    compressorFilter.Q.value = 0.58;
    compressorGain = context.createGain();
    compressorGain.gain.value = 0;
    compressor = oscillator('triangle', 210, compressorFilter, compressorGain);

    gearboxFilter = context.createBiquadFilter();
    gearboxFilter.type = 'bandpass';
    gearboxFilter.frequency.value = 900;
    gearboxFilter.Q.value = 0.9;
    gearboxGain = context.createGain();
    gearboxGain.gain.value = 0;
    gearbox = oscillator('sine', 300, gearboxFilter, gearboxGain);

    tireFilter = context.createBiquadFilter();
    tireFilter.type = 'lowpass';
    tireFilter.frequency.value = 280;
    tireGain = context.createGain();
    tireGain.gain.value = 0;
    const tire = context.createBufferSource();
    tire.buffer = noiseBuffer;
    tire.loop = true;
    tire.connect(tireFilter).connect(tireGain).connect(master);
    tire.start();

    engine.start();
    harmonic.start();
    pulse.start();
    sub.start();
  }

  function enable() {
    if (unavailable || !window.AudioContext) return;
    try {
      if (!context) initialize();
      if (context.state === 'suspended') context.resume().catch(() => {});
    } catch {
      context?.close().catch(() => {});
      context = undefined;
      unavailable = true;
    }
  }

  function noiseBurst(time, center, peak, duration, q = 0.75) {
    if (!context || muted) return;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const envelope = context.createGain();
    source.buffer = noiseBuffer;
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(center, time);
    filter.frequency.exponentialRampToValueAtTime(Math.max(100, center * 0.48), time + duration);
    filter.Q.value = q;
    envelope.gain.setValueAtTime(0.0001, time);
    envelope.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), time + 0.008);
    envelope.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    source.connect(filter).connect(envelope).connect(master);
    source.start(time, Math.random() * 1.6, duration + 0.025);
    source.stop(time + duration + 0.03);
  }

  function toneBurst(time, from, to, duration, peak, wave = 'sine') {
    if (!context || muted) return;
    const node = context.createOscillator();
    const envelope = context.createGain();
    node.type = wave;
    node.frequency.setValueAtTime(Math.max(20, from), time);
    node.frequency.exponentialRampToValueAtTime(Math.max(20, to), time + duration);
    envelope.gain.setValueAtTime(0.0001, time);
    envelope.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), time + 0.009);
    envelope.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    node.connect(envelope).connect(master);
    node.start(time);
    node.stop(time + duration + 0.025);
  }

  function transience(engineType, kind, time, strength = 1) {
    if (!context || muted || engineType.id === 'electric') return;
    const data = VOICES[engineType.id];
    const rotary = engineType.id === 'rotary';
    const deep = engineType.id === 'v' || engineType.id === 'w';
    if (kind === 'blowoff') {
      noiseBurst(time, 3600, 0.075 * data.spool * strength, 0.13, 1.4);
      toneBurst(time, 1450, 620, 0.16, 0.035 * data.spool * strength, 'sine');
      return;
    }
    if (kind === 'shift') {
      const center = rotary ? 2600 : deep ? 780 : engineType.id === 'flat' ? 1880 : 1450;
      const peak = 0.105 * data.bang * strength;
      noiseBurst(time, center, peak, deep ? 0.11 : 0.075, deep ? 0.56 : 0.9);
      toneBurst(time, deep ? 118 : 195, deep ? 42 : 78, deep ? 0.15 : 0.09, deep ? 0.105 * data.bang : 0.047 * data.bang, 'sine');
      if (engineType.id === 'flat') toneBurst(time + 0.025, 1150, 760, 0.12, 0.018, 'sine');
      return;
    }
    if (kind === 'bark') {
      noiseBurst(time, rotary ? 3200 : deep ? 900 : 1750, 0.12 * data.bark * strength, 0.085, deep ? 0.6 : 0.9);
      toneBurst(time, deep ? 142 : 235, deep ? 58 : 102, 0.085, 0.065 * data.bark * strength, 'sawtooth');
      return;
    }
    if (kind === 'limiter') {
      noiseBurst(time, rotary ? 3400 : deep ? 1050 : 2100, 0.105 * data.crackle * strength, rotary ? 0.055 : 0.072, deep ? 0.65 : 1.05);
      if (engineType.id === 'inline' || rotary) toneBurst(time, rotary ? 510 : 180, rotary ? 120 : 64, 0.07, 0.052 * data.crackle, 'triangle');
      return;
    }
    noiseBurst(time, rotary ? 2900 : deep ? 1250 : 2250, 0.066 * data.crackle * strength, 0.052, deep ? 0.65 : 1.1);
    if (rotary && Math.random() < 0.55) toneBurst(time, 460, 180, 0.07, 0.035, 'sawtooth');
  }

  function voice(engineType, rev, pedal, pressure, limiter, speed, shiftTime = 0, gear = 1, boosting = false, turboOn = false, bodyId = 'stock') {
    const now = context.currentTime;
    const id = engineType.id;
    const data = VOICES[id];
    const load = clamp(pedal, 0, 1);
    const rpm = Math.max(0, rev) * engineType.redline;
    const velocity = Math.max(0, speed);
    const electric = id === 'electric';
    const shiftCut = shiftTime > 0 ? 0.38 : 1;

    if (voiceId !== id) {
      engine.type = data.wave;
      harmonic.type = data.harmonic;
      voiceId = id;
    }

    const crankHz = electric
      ? 42 + velocity * 19 + rev * 76 + load * 135
      : 17 + rpm / 60 * data.order;
    const motorPitch = electric && load < 0.08 && velocity > 2 ? 0.77 : 1;
    const baseHz = crankHz * motorPitch;
    const firingHz = electric ? 24 : clamp(rpm / 60 * data.cylinders / 2, 20, 720);
    const bodyLevel = electric
      ? data.body * (0.22 + rev * 0.52 + load * 0.35)
      : data.body * (0.38 + rev * 0.48 + load * 0.52) * shiftCut;
    const exhaustTone=bodyId==='fastback'?.76:bodyId==='coupe'?1.25:bodyId==='ravager'?.93:1;
    const exhaustLevel = electric ? 0 : data.exhaust * 1.48 * (0.18 + rev * 0.24 + load * 0.76) * shiftCut;
    const inductionLevel = electric ? 0 : data.induction * load ** 1.45 * (0.35 + rev * 0.65) + (boosting ? 0.018 : 0);
    const idleRev = (engineType.idle ?? 0) / Math.max(engineType.redline, 1);
    const overrun = electric ? 0 : clamp((1 - load) * (rev - idleRev) * 3.5, 0, 1) * clamp(velocity / 7, 0, 1);
    const turboLoad = electric ? 0 : clamp(pressure, 0, 1) * (turboOn ? 0.12 + load * 0.88 : 0.055);
    const gearboxLoad = electric ? 0.28 + load * 0.52 : (0.16 + load * 0.84) * clamp(velocity / 5, 0.24, 1);

    engine.frequency.setTargetAtTime(baseHz, now, electric ? 0.025 : 0.045);
    harmonic.frequency.setTargetAtTime(baseHz * data.ratio, now, 0.05);
    sub.frequency.setTargetAtTime(electric ? Math.max(28, baseHz * 0.42) : Math.max(20, baseHz * 0.48), now, 0.075);
    pulse.frequency.setTargetAtTime(firingHz, now, 0.04);
    engineFilter.frequency.setTargetAtTime(data.brightness * (0.4 + rev * 0.64 + load * 0.42), now, 0.075);
    subFilter.frequency.setTargetAtTime(105 + rev * 235 + load * 70, now, 0.08);
    harmonicGain.gain.setTargetAtTime(bodyLevel * data.harmonicMix, now, 0.06);
    engineGain.gain.setTargetAtTime(bodyLevel * (1 - data.pulse * 0.48), now, 0.055);
    pulseDepth.gain.setTargetAtTime(bodyLevel * data.pulse * 0.48, now, 0.05);
    subGain.gain.setTargetAtTime(data.sub * (electric ? 0.35 + rev * 0.5 + load * 0.3 : 0.32 + rev * 0.43 + load * 0.26), now, 0.09);

    exhaustHigh.frequency.setTargetAtTime(72 + rev * 90, now, 0.08);
    exhaustLow.frequency.setTargetAtTime(data.brightness * exhaustTone * (0.85 + load * 0.48), now, 0.08);
    exhaustGain.gain.setTargetAtTime(exhaustLevel, now, 0.07);
    inductionHigh.frequency.setTargetAtTime(450 + rev * 950 + load * 700, now, 0.08);
    inductionLow.frequency.setTargetAtTime(2700 + rev * 2600 + load * 1500, now, 0.08);
    inductionGain.gain.setTargetAtTime(inductionLevel, now, 0.07);
    overrunFilter.frequency.setTargetAtTime((id === 'rotary' ? 3300 : id === 'flat' ? 2450 : 1700) + rev * 1050, now, 0.08);
    overrunGain.gain.setTargetAtTime(overrun * data.overrun * 0.18, now, 0.055);

    const whinePitch = 300 + turboLoad * 1180 * data.spool;
    turbo.frequency.setTargetAtTime(whinePitch, now, 0.045);
    turboFilter.frequency.setTargetAtTime(Math.min(560, whinePitch * 0.54), now, 0.06);
    turboGain.gain.setTargetAtTime(turboLoad * data.turbo * 0.075, now, 0.085);
    compressor.frequency.setTargetAtTime(whinePitch * 0.49, now, 0.06);
    compressorFilter.frequency.setTargetAtTime(300 + turboLoad * 190, now, 0.07);
    compressorGain.gain.setTargetAtTime(turboLoad * data.compressor * 0.075, now, 0.09);

    const gearPitch = electric ? 165 + velocity * 24 + rev * 140 : 125 + rev * 330 + Math.max(0, gear - 1) * 12;
    gearbox.frequency.setTargetAtTime(gearPitch, now, 0.06);
    gearboxFilter.frequency.setTargetAtTime(gearPitch * 1.75, now, 0.07);
    gearboxGain.gain.setTargetAtTime(data.gear * gearboxLoad * 0.22 * (electric && load < 0.08 ? 0.66 : 1), now, 0.09);

  }

  function observe(engineType, rev, load, pressure, limiter, speed, gear) {
    const now = context.currentTime;
    const id = engineType.id;
    if (!lastState || lastState.id !== id) {
      lastState = { id, rev, load, pressure, limiter, speed, gear };
      nextPop = now;
      return;
    }
    if (gear !== lastState.gear) transience(engineType, 'shift', now, load > 0.55 ? 1 : 0.72);
    if (lastState.load > 0.53 && load < 0.14 && rev > 0.25 && speed > 5) {
      transience(engineType, 'overrun', now, 1);
      if (lastState.pressure > 0.18) transience(engineType, 'blowoff', now + 0.018, lastState.pressure);
      for (let i = 0; i < 3; i++) {
        if (Math.random() < (id === 'rotary' ? 0.88 : 0.58)) transience(engineType, 'crackle', now + 0.045 * (i + 1), 0.7 + Math.random() * 0.55);
      }
    }
    if (lastState.load < 0.18 && load > 0.78 && rev > 0.18) transience(engineType, 'bark', now, 0.85 + load * 0.3);
    if (limiter && now >= nextPop) {
      transience(engineType, 'limiter', now, 0.85 + Math.random() * 0.3);
      nextPop = now + (id === 'inline' ? 0.105 : id === 'rotary' ? 0.12 : 0.17) + Math.random() * 0.055;
    }
    lastState = { id, rev, load, pressure, limiter, speed, gear };
  }

  function silence() {
    if (!context) return;
    const now = context.currentTime;
    for (const gain of [engineGain, harmonicGain, pulseDepth, subGain, exhaustGain, inductionGain, overrunGain,
      turboGain, compressorGain, gearboxGain, tireGain]) set(gain.gain, 0, now, 0.07);
    lastState = null;
  }

  function tone(hz, delay, duration, peak) {
    if (!context || muted) return;
    const oscillatorNode = context.createOscillator();
    const envelope = context.createGain();
    const time = context.currentTime + delay;
    oscillatorNode.type = 'triangle';
    oscillatorNode.frequency.value = hz;
    envelope.gain.setValueAtTime(0.0002, time);
    envelope.gain.exponentialRampToValueAtTime(peak, time + 0.012);
    envelope.gain.exponentialRampToValueAtTime(0.0002, time + duration);
    oscillatorNode.connect(envelope).connect(master);
    oscillatorNode.start(time);
    oscillatorNode.stop(time + duration + 0.01);
  }

  return {
    enable,
    get muted() { return muted; },
    setAdMuted(value) { adMuted = Boolean(value); if (context) master.gain.setValueAtTime(muted || adMuted ? 0 : 0.62, context.currentTime); },
    toggle() {
      muted = !muted;
      enable();
      if (context) master.gain.setTargetAtTime(muted || adMuted ? 0 : 0.62, context.currentTime, 0.06);
      try { localStorage.setItem('dirtline.sound', muted ? 'off' : 'on'); } catch { /* Optional setting. */ }
    },
    preview(engineType) {
      enable();
      if (context) {
        demo = { engineType, time: 0, gear: 1 };
        lastState = null;
      }
    },
    previewFrame(dt) {
      if (!demo || !context) return;
      demo.time += dt;
      const t = demo.time;
      if (t >= 4.25) {
        demo = null;
        silence();
        return;
      }
      const { engineType } = demo;
      let load;
      let rev;
      let gear = 1;
      if (t < 0.52) {
        load = 0.07;
        rev = engineType.idle / engineType.redline;
      } else if (t < 1.7) {
        const pull = clamp((t - 0.52) / 1.18, 0, 1);
        load = 0.22 + pull * 0.76;
        rev = 0.12 + pull * 0.67;
      } else if (t < 1.86) {
        load = 0.12;
        rev = 0.76;
        gear = 2;
      } else if (t < 2.92) {
        const pull = clamp((t - 1.86) / 1.06, 0, 1);
        load = 0.9;
        rev = 0.57 + pull * 0.37;
        gear = 2;
      } else if (t < 3.35) {
        load = 0.03;
        rev = 0.9 - (t - 2.92) * 0.82;
        gear = 2;
      } else {
        load = 0.05;
        rev = Math.max(engineType.idle / engineType.redline, 0.22 - (t - 3.35) * 0.1);
        gear = 2;
      }
      const pressure = engineType.gears ? clamp(load * 0.8 + Math.max(0, rev - 0.4) * 0.55, 0, 1) : 0;
      const limiter = t > 1.5 && t < 1.7 && Boolean(engineType.gears);
      observe(engineType, rev, load, pressure, limiter, load * 48, gear);
      voice(engineType, rev, load, pressure, limiter, load * 48, gear === 2 && t < 1.86 ? 0.08 : 0, gear,
        false, pressure > 0.1 && load > 0.25);
    },
    update(car) {
      demo = null;
      if (!context) return;
      if (!car) {
        silence();
        return;
      }
      const now = context.currentTime;
      const speed = Math.abs(car.speed);
      const engineType = car.tune.powertrain;
      const power = car.power;
      const rev = clamp(power.rpm / engineType.redline, 0, 1);
      voice(engineType, rev, power.throttle, power.pressure, power.limiter, speed, car.tune.body === 'coupe' && car.ability?.active > 0 ? 0 : power.shiftTime,
        power.gear, car.boosting, car.turboOn, car.tune.body);
      observe(engineType, rev, power.throttle, power.pressure, power.limiter, speed, power.gear);
      const grit = clamp(1 - car.grip, 0, 1) * clamp(speed / 26, 0, 1) * 0.29
        + (car.drifting ? 0.093 : 0) + car.impact * 0.28;
      set(tireGain.gain, grit, now, 0.09);
      tireFilter.frequency.setTargetAtTime(car.drifting ? 1350 : 165 + speed * 17, now, 0.08);
    },
    countdown(last) { tone(last ? 780 : 435, 0, last ? 0.29 : 0.15, 0.24); },
    boost() {
      if (context && !muted) noiseBurst(context.currentTime, 1050, 0.078, 0.24, 0.42);
      tone(220, 0, 0.18, 0.13);
      tone(322, 0.07, 0.24, 0.15);
    },
    turboKick() {
      if (!context || muted) return;
      const now = context.currentTime;
      noiseBurst(now, 155, 0.095, 0.17, 0.66);
      tone(78, 0, 0.16, 0.16);
      noiseBurst(now + 0.02, 310, 0.035, 0.08, 0.8);
    },
    finish(won) {
      for (const [i, note] of (won ? [440, 554, 659, 880] : [392, 494, 587]).entries()) tone(note, i * 0.11, 0.24, 0.18);
    },
  };
}
