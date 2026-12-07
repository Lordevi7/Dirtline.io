import inlineIdle from './assets/audio/exhaust-inline-idle.wav';
import inlinePull from './assets/audio/exhaust-inline-pull.wav';
import v8Idle from './assets/audio/exhaust-v8-idle.wav';
import v8Pull from './assets/audio/exhaust-v8-pull.wav';
import flatIdle from './assets/audio/exhaust-flat-idle.wav';
import flatPull from './assets/audio/exhaust-flat-pull.wav';
import supercarPull from './assets/audio/exhaust-supercar-pull.wav';
import multiPull from './assets/audio/raw-v12.wav';
import mechanical from './assets/audio/raw-block.wav';
import { clamp, smoothstep } from './math.js';

// Close exhaust recordings carry the engine. Keep their formants in a narrow
// pitch range so high game RPM cannot turn them into a small motor buzz.
const SAMPLES = { inlineIdle, inlinePull, v8Idle, v8Pull, flatIdle, flatPull, supercarPull, multiPull, mechanical };
export const ENGINE_SAMPLE_COUNT = Object.keys(SAMPLES).length;
const MIXES = {
  inline: { idle: 'inlineIdle', pull: 'inlinePull', top: 'supercarPull', pitch: [.61, 1.16],
    topPitch: [.65, 1.08], level: 1.38, low: 47, body: 195, rasp: 1050, ceiling: 5100 },
  v: { idle: 'v8Idle', pull: 'v8Pull', top: 'inlinePull', pitch: [.56, 1.08],
    topPitch: [.50, .87], level: 1.52, low: 33, body: 115, rasp: 720, ceiling: 4200 },
  w: { idle: 'v8Idle', pull: 'multiPull', top: 'v8Pull', pitch: [.56, 1.02],
    topPitch: [.52, .85], level: 1.42, low: 31, body: 135, rasp: 880, ceiling: 4800 },
  flat: { idle: 'flatIdle', pull: 'flatPull', top: 'supercarPull', pitch: [.62, 1.24],
    topPitch: [.70, 1.12], level: 1.43, low: 43, body: 185, rasp: 1150, ceiling: 5400 },
  rotary: { idle: 'inlineIdle', pull: 'supercarPull', top: 'mechanical', pitch: [.72, 1.38],
    topPitch: [.74, 1.34], level: 1.36, low: 57, body: 240, rasp: 1550, ceiling: 6500 },
};

export function createEngineSamples(context, output) {
  const buffers = new Map();
  let active;
  const ready = Promise.all(Object.entries(SAMPLES).map(async ([id, url]) => {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Engine audio: ${response.status}`);
      buffers.set(id, await context.decodeAudioData(await response.arrayBuffer()));
    } catch { /* The pressure-wave fallback keeps driving audible. */ }
  }));

  function retire() {
    if (!active) return;
    const retiring = active, now = context.currentTime;
    for (const layer of retiring.layers) {
      layer.gain.gain.setTargetAtTime(0, now, .022);
      layer.source.stop(now + .16);
      layer.source.onended = () => { layer.source.disconnect(); layer.high.disconnect(); layer.gain.disconnect(); };
    }
    retiring.layers.at(-1).source.addEventListener('ended', () => {
      for (const node of retiring.filters) node.disconnect();
    }, { once: true });
    active = null;
  }

  return {
    ready,
    update(id, rpm, load, rev, shiftTime, limiter, pressure = 0) {
      const mix = MIXES[id] ?? MIXES.inline;
      if (![mix.idle, mix.pull, mix.top].every(key => buffers.has(key))) return false;
      const now = context.currentTime;
      if (active?.id !== id) {
        retire();
        const high = context.createBiquadFilter(), body = context.createBiquadFilter();
        const rasp = context.createBiquadFilter(), low = context.createBiquadFilter();
        high.type = 'highpass'; high.frequency.value = mix.low; high.Q.value = .65;
        body.type = 'peaking'; body.frequency.value = mix.body; body.Q.value = .7; body.gain.value = 2;
        rasp.type = 'peaking'; rasp.frequency.value = mix.rasp; rasp.Q.value = .55;
        low.type = 'lowpass'; low.Q.value = .55;
        high.connect(body).connect(rasp).connect(low).connect(output);
        const layers = [['idle', mix.idle], ['pull', mix.pull], ['top', mix.top]].map(([role, key]) => {
          const source = context.createBufferSource(), layerHigh = context.createBiquadFilter(), gain = context.createGain();
          source.buffer = buffers.get(key); source.loop = true; gain.gain.value = 0;
          layerHigh.type = 'highpass'; layerHigh.frequency.value = role === 'top' ? 470 : 25;
          source.connect(layerHigh).connect(gain).connect(high); source.start(now);
          return { source, high: layerHigh, gain, role };
        });
        active = { id, layers, filters: [high, body, rasp, low], rasp, low };
      }
      const normalized = clamp(rev, 0, 1), rising = smoothstep(.12, .95, normalized);
      const pedal = clamp(load, 0, 1), opening = smoothstep(.03, .85, pedal);
      const levels = {
        idle: (.32 + normalized * .10) * (1 - opening * .80),
        pull: (.045 + opening * .98) * (.66 + normalized * .34 + pressure * .10),
        top: opening * (.07 + rising * .24),
      };
      for (const layer of active.layers) {
        const range = layer.role === 'top' ? mix.topPitch : mix.pitch;
        const rate = layer.role === 'idle' ? .72 + normalized * .51 : range[0] + rising * (range[1] - range[0]);
        layer.source.playbackRate.setTargetAtTime(rate, now, shiftTime > 0 ? .007 : .020);
        layer.gain.gain.setTargetAtTime(levels[layer.role] * mix.level, now, pedal > .4 ? .010 : .025);
      }
      active.rasp.gain.setTargetAtTime(1.0 + opening * 3.1, now, .015);
      active.low.frequency.setTargetAtTime(mix.ceiling * (.43 + opening * .57), now, .020);
      return true;
    },
    silence: retire,
  };
}
