// Exhaust pressure over one complete engine cycle. Unequal bank strengths and
// small firing offsets retain the individual layouts' rhythm at every RPM.
const FIRING = {
  inline: { weights: [1, .91, 1, .86], offsets: [0, 0, .003, 0], edge: 25 },
  v: { weights: [1, .48, .81, .60, .95, .53, .76, .63], offsets: [0, .005, -.006, 0, .006, -.004, .003, 0], edge: 18 },
  w: { weights: [1, .72, .91, .63, .97, .70, .86, .66, 1, .75, .92, .64, .96, .71, .87, .67], offsets: [], edge: 32 },
  flat: { weights: [1, .73, .96, .77, .92, .81], offsets: [0, .008, 0, -.007, .003, 0], edge: 27 },
  rotary: { weights: [1, .70, .94, .76], offsets: [0, .016, 0, -.012], edge: 44 },
};

export function combustionWave(context, id, rasp = false) {
  const spec = FIRING[id] ?? FIRING.inline;
  const real = new Float32Array(129), imaginary = new Float32Array(129);
  for (let harmonic = 1; harmonic < real.length; harmonic++) {
    let re = 0, im = 0;
    for (let fire = 0; fire < spec.weights.length; fire++) {
      const phase = 2 * Math.PI * harmonic * (fire / spec.weights.length + (spec.offsets[fire] ?? 0));
      re += Math.cos(phase) * spec.weights[fire];
      im -= Math.sin(phase) * spec.weights[fire];
    }
    // A short exhaust-pressure attack followed by a decaying body, with the
    // upper partials emphasized separately for an open-pipe rasp under load.
    const edge = spec.edge * (rasp ? 1.7 : 1);
    const weight = (rasp ? Math.min(1, harmonic / 12) : 1) / (1 + (harmonic / edge) ** 1.7);
    real[harmonic] = re * weight;
    imaginary[harmonic] = im * weight;
  }
  return context.createPeriodicWave(real, imaginary);
}

export function createExhaustBus(context, output) {
  const input = context.createGain(), high = context.createBiquadFilter(), chest = context.createBiquadFilter();
  const bite = context.createBiquadFilter(), air = context.createBiquadFilter();
  high.type = 'highpass'; high.frequency.value = 32; high.Q.value = .65;
  chest.type = 'lowshelf'; chest.frequency.value = 155; chest.gain.value = 3.5;
  bite.type = 'peaking'; bite.frequency.value = 1050; bite.Q.value = .72;
  air.type = 'highshelf'; air.frequency.value = 2200;
  input.connect(high).connect(chest).connect(bite).connect(air);
  const dry = context.createGain(), drive = context.createGain(), saturate = context.createWaveShaper(), wet = context.createGain();
  dry.gain.value = .74; wet.gain.value = .33; drive.gain.value = 1;
  saturate.curve = Float32Array.from({ length: 4097 }, (_, i) => Math.tanh((i / 2048 - 1) * 2.2) / Math.tanh(2.2));
  saturate.oversample = '2x';
  const gate = context.createGain(), flutter = context.createOscillator(), flutterDepth = context.createGain();
  gate.gain.value = 1; flutter.type = 'square'; flutter.frequency.value = 18; flutterDepth.gain.value = 0;
  air.connect(dry).connect(gate);
  air.connect(drive).connect(saturate).connect(wet).connect(gate);
  flutter.connect(flutterDepth).connect(gate.gain); flutter.start();
  gate.connect(output);
  return {
    input,
    update(id, load, rev, pressure, limiter, shiftTime, effort = 0) {
      const now = context.currentTime, deep = id === 'v' || id === 'w';
      drive.gain.setTargetAtTime(1.10 + load * 1.25 + pressure * .35 + effort * .20, now, .014);
      bite.frequency.setTargetAtTime(id === 'rotary' ? 1250 : deep ? 540 : 850, now, .035);
      bite.gain.setTargetAtTime(.5 + load * 2.0, now, .020);
      air.gain.setTargetAtTime(-3.5 + load * 2.5, now, .022);
      chest.gain.setTargetAtTime((deep ? 4.5 : 3.5) + load * 2.0, now, .040);
      // Cut actual ignition output at the audio rate. Short simulation updates
      // cannot reproduce a rev limiter by scheduling isolated pops alone.
      gate.gain.setTargetAtTime((limiter ? .62 : 1) * (shiftTime > 0 ? .38 : 1), now, .006);
      flutterDepth.gain.setTargetAtTime(limiter ? .35 * (shiftTime > 0 ? .38 : 1) : 0, now, .004);
      flutter.frequency.setTargetAtTime(id === 'rotary' ? 22 : deep ? 15 : 19, now, .01);
    },
    silence() {
      gate.gain.setTargetAtTime(0, context.currentTime, .035);
      flutterDepth.gain.setTargetAtTime(0, context.currentTime, .01);
    },
  };
}
