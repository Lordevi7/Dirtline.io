import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

// Keep the original downloads in engine-audio-source for attribution/reprocessing.
function readWave(path) {
  const file = readFileSync(new URL(path, import.meta.url));
  let format, samples;
  for (let offset = 12; offset + 8 <= file.length;) {
    const name = file.toString('ascii', offset, offset + 4), size = file.readUInt32LE(offset + 4);
    if (name === 'fmt ') format = { encoding: file.readUInt16LE(offset + 8), channels: file.readUInt16LE(offset + 10),
      rate: file.readUInt32LE(offset + 12), bits: file.readUInt16LE(offset + 22) };
    if (name === 'data') samples = file.subarray(offset + 8, offset + 8 + size);
    offset += 8 + size + size % 2;
  }
  if (!format || !samples || format.encoding !== 1 || format.bits !== 16) throw new Error(`Unsupported WAV: ${path}`);
  const stride = 2 * format.channels;
  const mono = Float32Array.from({ length: samples.length / stride }, (_, i) => {
    let sum = 0;
    for (let channel = 0; channel < format.channels; channel++) sum += samples.readInt16LE(i * stride + channel * 2) / 32768;
    return sum / format.channels;
  });
  return { samples: mono, rate: format.rate };
}

mkdirSync(new URL('../src/assets/audio/', import.meta.url), { recursive: true });
for (const [output, spec] of Object.entries({
  'inline': { input: 'inline.wav' }, 'v8-load': { input: 'v8/Acc_05570.wav' }, 'v8-coast': { input: 'v8/Dec_05581.wav' },
  'flat-load': { input: 'flat6/acc_5500.wav' }, 'flat-coast': { input: 'flat6/dec_5500.wav' },
  'raw-block': { input: 'raw/contact.wav', start: 8.18, duration: .73 },
  'raw-v8': { input: 'raw/bigblock.wav', start: .06, duration: .67 },
  'raw-v12': { input: 'raw/v12.wav', start: 60.11, duration: .55 },
  'exhaust-inline-idle': { input: 'raw/escortIdle.wav', start: 2.1, duration: 1.42 },
  'exhaust-inline-pull': { input: 'raw/escort.wav', start: 3.10, duration: 1.03 },
  'exhaust-v8-idle': { input: 'raw/bigblock.wav', start: 2.1, duration: .70 },
  'exhaust-v8-pull': { input: 'raw/amg.wav', start: 3.03, duration: .68 },
  'exhaust-flat-idle': { input: 'raw/wrx.wav', start: 3.0, duration: 1.42 },
  'exhaust-flat-pull': { input: 'raw/wrx.wav', start: 16.0, duration: 1.05 },
  'exhaust-supercar-pull': { input: 'raw/supercar.wav', start: 6.35, duration: .83 },
})) {
  const wave = readWave(`engine-audio-source/${spec.input}`);
  if (spec.duration) wave.samples = wave.samples.slice(Math.round(spec.start * wave.rate), Math.round((spec.start + spec.duration) * wave.rate));
  const overlap = Math.min(Math.round(wave.rate * .028), Math.floor(wave.samples.length / 8));
  const samples = wave.samples.slice(overlap);
  // Overlap-add the join: the final blended sample leads into the loop's first sample.
  for (let i = 0; i < overlap; i++) {
    const t = i / overlap;
    samples[samples.length - overlap + i] = samples[samples.length - overlap + i] * (1 - t) + wave.samples[i] * t;
  }
  const mean = samples.reduce((sum, value) => sum + value, 0) / samples.length;
  let squares = 0, peak = 0;
  for (let i = 0; i < samples.length; i++) { samples[i] -= mean; squares += samples[i] ** 2; peak = Math.max(peak, Math.abs(samples[i])); }
  const gain = Math.min(.22 / Math.sqrt(squares / samples.length), .88 / peak);
  const wav = Buffer.alloc(44 + samples.length * 2);
  wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(wave.rate, 24); wav.writeUInt32LE(wave.rate * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
  wav.write('data', 36); wav.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) wav.writeInt16LE(Math.round(samples[i] * gain * 32767), 44 + i * 2);
  writeFileSync(new URL(`../src/assets/audio/${output}.wav`, import.meta.url), wav);
  console.log(output, `${(samples.length / wave.rate).toFixed(3)}s`, `${wav.length} bytes`);
}
