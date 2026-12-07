const assert = require('node:assert/strict');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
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
  const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const report = { audio: [], controls: [], layouts: [], errors: [] };
  try {
    const { normalizeProfile } = await import('../src/profile.js');
    const { SAVE_KEY, RESET_KEY, SAVE_REVISION } = await import('../src/progression.js');
    const parts = { handling: 3, engine: 3, acceleration: 3, aero: 3, turbo: 3, nitro: 5, supercharger: 0 };
    const seed = normalizeProfile({ credits: 20000, owned: parts, equipped: parts,
      ownedEngines: ['inline', 'v', 'w', 'flat', 'rotary'] });
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, hasTouch: true });
    await context.addInitScript(({ seed, SAVE_KEY, RESET_KEY, SAVE_REVISION }) => {
      localStorage.setItem(RESET_KEY, SAVE_REVISION); localStorage.setItem(SAVE_KEY, JSON.stringify(seed));
      localStorage.setItem('dirtline.graphics.v1', 'low');
    }, { seed, SAVE_KEY, RESET_KEY, SAVE_REVISION });
    await context.route('**/main.js*', async route => {
      const response = await route.fetch();
      const source = (await response.text()).replace('function frame(timestamp) {',
        'function frame(timestamp) { if(globalThis.__freezeEngineQA){requestAnimationFrame(frame);return;}');
      await route.fulfill({ response, body: source.replace('startButton.disabled = false;', `
        globalThis.__freezeEngineQA = true;
        globalThis.__engineQA = { audio, profile, get race(){return race;}, get mode(){return mode;},
          start(){startRace(0); mode='race'; countdown=0; keys.add('KeyW'); ui.message('','');},
          tick(steps){for(let i=0;i<steps;i++)runRace(STEP);ui.update(race);chase(0,true);renderer.render(world.scene,camera);},
          garage(){showGarage(false);}, pause, resume };
        startButton.disabled = false;`) });
    });
    const page = await context.newPage();
    page.on('pageerror', error => report.errors.push(error.stack));
    await page.goto('http://127.0.0.1:5194/');
    await page.waitForFunction(() => globalThis.__engineQA, null, { timeout: 60000 });

    // Render the actual complete preview graph (samples, synthesis, exhaust and
    // compressor), with the audio clock suspended for each simulation update.
    for (const id of ['inline', 'v', 'w', 'flat', 'rotary']) {
      const rendered = await page.evaluate(async id => {
        const { createAudio } = await import('/audio.js');
        const { ENGINES } = await import('/engines.js');
        const { ENGINE_SAMPLE_COUNT } = await import('/engine-audio.js');
        const sampleRate = 24000, offline = new OfflineAudioContext(1, sampleRate * 4.7, sampleRate);
        const RealAudioContext = globalThis.AudioContext;
        const decode = offline.decodeAudioData.bind(offline);
        let decoded = 0, resolveDecoded;
        const allDecoded = new Promise(resolve => { resolveDecoded = resolve; });
        offline.decodeAudioData = async (...args) => { const buffer = await decode(...args); if (++decoded === ENGINE_SAMPLE_COUNT) resolveDecoded(); return buffer; };
        globalThis.AudioContext = class { constructor() { return offline; } };
        try {
          const sound = createAudio(); sound.enable();
          await Promise.race([allDecoded, new Promise((_, reject) => setTimeout(() => reject(Error('Sample decode timed out')), 10000))]);
          await new Promise(resolve => setTimeout(resolve, 0));
          sound.preview({ id, ...ENGINES[id] }); sound.previewFrame(0);
          const pauses = [];
          for (let frame = 1; frame <= 137; frame++) {
            pauses.push(offline.suspend(frame / 30).then(() => { sound.previewFrame(1 / 30); return offline.resume(); }));
          }
          const rendering = offline.startRendering();
          await Promise.all(pauses);
          const buffer = await rendering, pcm = buffer.getChannelData(0);
          const rms = (start, end) => { const slice = pcm.subarray(start * sampleRate, end * sampleRate); return Math.sqrt(slice.reduce((sum, value) => sum + value * value, 0) / slice.length); };
          let peak = 0, bad = 0;
          for (const sample of pcm) { peak = Math.max(peak, Math.abs(sample)); if (!Number.isFinite(sample)) bad++; }
          return { id, sampleRate, decoded, idleRms: rms(.15, .45), loadedRms: rms(1.15, 1.6),
            coastRms: rms(3.02, 3.3), tailRms: rms(4.6, 4.7), peak, bad, pcm: Array.from(pcm) };
        } finally { globalThis.AudioContext = RealAudioContext; }
      }, id);
      const { pcm, ...metrics } = rendered;
      assert.equal(metrics.decoded, 9);
      assert.equal(metrics.bad, 0);
      assert.ok(metrics.loadedRms > .025, id + ': inaudible loaded engine');
      assert.ok(metrics.idleRms > .004, id + ': inaudible idle');
      assert.ok(metrics.peak < .99, id + ': clipped audio');
      assert.ok(metrics.tailRms < .002, id + ': preview did not stop');
      writeWave(`artifacts/engine-preview-${id}.wav`, pcm, metrics.sampleRate);
      report.audio.push(metrics);
      console.log(`${id}: audio preview rendered, peak ${metrics.peak.toFixed(3)}`);
    }

    await page.evaluate(() => __engineQA.start());
    await page.keyboard.down('KeyW');
    await page.keyboard.down('Tab');
    await page.evaluate(() => __engineQA.tick(290));
    assert.equal(await page.evaluate(() => __engineQA.race.player.boosting), true);
    await page.keyboard.down('Tab'); // native repeat must not toggle again
    await page.evaluate(() => __engineQA.tick(1));
    assert.equal(await page.evaluate(() => __engineQA.race.player.boosting), true);
    await page.keyboard.up('Tab');
    const beforeStop = await page.evaluate(() => __engineQA.race.player.nitroFuel);
    await page.keyboard.press('Tab');
    await page.evaluate(() => __engineQA.tick(20));
    const stopped = await page.evaluate(() => ({ active: __engineQA.race.player.boosting, fuel: __engineQA.race.player.nitroFuel }));
    assert.equal(stopped.active, false); assert.equal(stopped.fuel, beforeStop);
    await page.keyboard.press('Tab'); await page.evaluate(() => __engineQA.tick(1));
    assert.equal(await page.evaluate(() => __engineQA.race.player.boosting), true);
    await page.evaluate(() => { __engineQA.pause(); __engineQA.resume(); __engineQA.tick(1); });
    assert.equal(await page.evaluate(() => __engineQA.race.player.boosting), false);
    report.controls.push('Tab starts continuous nitro', 'Tab repeat ignored', 'second tap stops and preserves fuel', 'pause cancels nitro');

    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 320, height: 568 }, { width: 844, height: 390 }]) {
      await page.setViewportSize(viewport);
      await page.evaluate(() => { __engineQA.start(); __engineQA.tick(180); });
      await page.keyboard.press('Tab'); await page.evaluate(() => __engineQA.tick(4));
      const layout = await page.evaluate(() => {
        const panel = document.querySelector('#boost-panel'), meter = document.querySelector('#turbo-meter'), r = panel.getBoundingClientRect();
        return { width: innerWidth, overflow: document.documentElement.scrollWidth > innerWidth,
          panelFits: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight,
          pressure: Number(meter.getAttribute('aria-valuenow')), turbo: document.querySelector('#turbo-status').textContent,
          nitro: document.querySelector('#nitro-status').textContent, button: document.querySelector('[data-drive-key="Tab"]').getAttribute('aria-pressed') };
      });
      assert.ok(!layout.overflow && layout.panelFits);
      assert.ok(layout.pressure > 0); assert.match(layout.turbo, /(?:BOOST|SPOOL) \d+%/);
      assert.equal(layout.button, 'true'); assert.match(layout.nitro, /TAB OFF/);
      await page.screenshot({ path: `artifacts/engine-boost-race-${viewport.width}.png` });
      if (viewport.width === 390) {
        await page.locator('[data-drive-key="Tab"]').tap(); await page.evaluate(() => __engineQA.tick(1));
        assert.equal(await page.evaluate(() => __engineQA.race.player.boosting), false);
        await page.locator('[data-drive-key="Tab"]').tap(); await page.evaluate(() => __engineQA.tick(1));
        assert.equal(await page.evaluate(() => __engineQA.race.player.boosting), true);
        report.controls.push('touch BOOST toggles on and off');
      }
      report.layouts.push({ ...viewport, ...layout });
    }

    // Decode every embedded WAV with all network access disabled.
    const offline = await browser.newContext({ viewport: { width: 1280, height: 720 }, offline: true });
    await offline.addInitScript(() => {
      const Base = globalThis.AudioContext;
      globalThis.__offlineDecoded = 0;
      globalThis.AudioContext = class extends Base {
        async decodeAudioData(...args) { const result = await super.decodeAudioData(...args); globalThis.__offlineDecoded++; return result; }
      };
      requestAnimationFrame = () => 0;
    });
    const file = await offline.newPage();
    file.on('pageerror', error => report.errors.push(error.stack));
    await file.goto(pathToFileURL(require('node:path').resolve('dist/index.html')).href);
    await file.waitForFunction(() => !document.querySelector('#start-race').disabled, null, { timeout: 60000 });
    await file.click('#start-race');
    await file.waitForFunction(() => __offlineDecoded === 9, null, { polling: 50 });
    assert.ok(await file.locator('#third-party-notices').textContent().then(text => text.includes('DerMeehdrescher') && text.includes('CC BY-SA 4.0')));
    report.offline = { embeddedSoundsDecoded: 9, creditsIncluded: true };
    await offline.close();
    assert.deepEqual(report.errors, []);
    console.log(JSON.stringify(report, null, 2));
  } finally {
    fs.writeFileSync('artifacts/engine-boost-qa.json', JSON.stringify(report, null, 2));
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
