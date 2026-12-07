const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');

function writeWave(path, pcm, rate) {
  const wav = Buffer.alloc(44 + pcm.length * 2);
  wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
  wav.write('data', 36); wav.writeUInt32LE(pcm.length * 2, 40);
  for (let i = 0; i < pcm.length; i++) wav.writeInt16LE(Math.round(Math.max(-1, Math.min(1, pcm[i])) * 32767), 44 + i * 2);
  fs.writeFileSync(path, wav);
}

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  const report = [];
  try {
    const page = await browser.newPage();
    await page.route('http://127.0.0.1:5194/raw-audio-qa', route => route.fulfill({ contentType: 'text/html', body: '<title>Audio QA</title>' }));
    await page.goto('http://127.0.0.1:5194/raw-audio-qa');
    for (const id of ['inline', 'v', 'w', 'flat', 'rotary']) {
      const rendered = await page.evaluate(async id => {
        const { createAudio } = await import('/audio.js');
        const { ENGINE_SAMPLE_COUNT } = await import('/engine-audio.js');
        const { vehicleTune } = await import('/profile.js');
        const { makeRace, stepRace, STEP, DRIVERS } = await import('/race.js');
        const { stagePowertrain } = await import('/engines.js');
        const { wrap } = await import('/math.js');
        const sampleRate = 32000, duration = 14;
        const offline = new OfflineAudioContext(1, sampleRate * duration, sampleRate);
        const Base = globalThis.AudioContext;
        let decoded = 0, ready;
        const loaded = new Promise(resolve => { ready = resolve; });
        const decode = offline.decodeAudioData.bind(offline);
        offline.decodeAudioData = async (...args) => { const data = await decode(...args); if (++decoded === ENGINE_SAMPLE_COUNT) ready(); return data; };
        globalThis.AudioContext = class { constructor() { return offline; } };
        try {
          const audio = createAudio(); audio.enable();
          await Promise.race([loaded, new Promise((_, reject) => setTimeout(() => reject(Error('Decode timeout')), 10000))]);
          const sample = (distance, lane = 0) => ({ s: wrap(distance, 20000), lane, x: lane, y: 0, z: -wrap(distance, 20000),
            tx: 0, tz: -1, nx: 1, nz: 0, curve: 0 });
          const track = { length: 20000, course: { weather: 'clear' }, weather: {}, sample,
            project: (x, z) => sample(-z, x), surfaceAt: () => 'asphalt' };
          const tune = vehicleTune({ turbo: 3, engine: 2 }, id);
          const race = makeRace(track, { tune, drivers: [{ ...DRIVERS[0], lane: 0, row: 0 }] });
          const car = race.player, gears = new Set(), states = [];
          const advance = (frame) => {
            const time = frame / 30;
            if (time >= 12.7) { audio.update(null); return; }
            const throttle = time < .5 || time >= 6 && time < 7.5 ? 0 : 1;
            const clutch = time >= 9.8 && time < 10.4;
            const input = { throttle, reverse: 0, brake: 0, steer: 0, clutch };
            if (time < .5) stagePowertrain(car, false, false, 1 / 30);
            else for (let step = 0; step < 3; step++) stepRace(race, input, STEP);
            if (clutch) { car.power.rpm = tune.powertrain.redline * .99; car.power.limiter = true; }
            audio.update(car);
            if (frame === 324 || frame === 345) audio.toggle();
            gears.add(car.power.gear);
            if (frame % 30 === 0) states.push({ time, rpm: Math.round(car.power.rpm), gear: car.power.gear, throttle });
          };
          advance(0);
          const stops = [];
          for (let frame = 1; frame < 419; frame++) stops.push(offline.suspend(frame / 30).then(() => { advance(frame); return offline.resume(); }));
          const rendering = offline.startRendering(); await Promise.all(stops);
          const buffer = await rendering, pcm = buffer.getChannelData(0);
          const rms = (start, end) => { const section = pcm.subarray(Math.round(start * sampleRate), Math.round(end * sampleRate));
            return Math.sqrt(section.reduce((sum, value) => sum + value ** 2, 0) / section.length); };
          let peak = 0, invalid = 0;
          for (const value of pcm) { peak = Math.max(peak, Math.abs(value)); if (!Number.isFinite(value)) invalid++; }
          return { id, decoded, peak, invalid, idleRms: rms(.15, .4), loadedRms: rms(3, 5),
            coastRms: rms(6.5, 7.25), mutedRms: rms(11.1, 11.4), tailRms: rms(13.7, 14), gears: [...gears], states, pcm: [...pcm], sampleRate };
        } finally { globalThis.AudioContext = Base; }
      }, id);
      const { pcm, ...metrics } = rendered;
      assert.equal(metrics.decoded, 9); assert.equal(metrics.invalid, 0);
      assert.ok(metrics.peak < .99, id + ': output clipped');
      assert.ok(metrics.loadedRms > metrics.idleRms * 1.5, id + ': throttle lacks dynamic impact');
      assert.ok(metrics.mutedRms < .002, id + ': mute failed');
      assert.ok(metrics.tailRms < .002, id + ': audio failed to stop');
      assert.ok(metrics.gears.length >= 3, id + ': drive did not exercise shifts');
      writeWave(`artifacts/engine-ride-${id}.wav`, pcm, metrics.sampleRate);
      report.push(metrics);
      console.log(id, JSON.stringify({ loadedRms: metrics.loadedRms, idleRms: metrics.idleRms, peak: metrics.peak, gears: metrics.gears }));
    }
    fs.writeFileSync('artifacts/raw-engine-ride-qa.json', JSON.stringify(report, null, 2));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
