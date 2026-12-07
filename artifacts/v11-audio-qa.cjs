const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');

(async () => {
  const root = path.resolve(__dirname, '..');
  const previous = path.resolve(root, '../Dirtline v11');
  assert.ok(fs.readFileSync(path.join(root, 'src/audio.js')).equals(fs.readFileSync(path.join(previous, 'src/audio.js'))));
  const server = http.createServer((request, response) => {
    const match = /^\/(v11|v12)\/(audio|math)\.js$/.exec(request.url);
    response.writeHead(200, { 'Content-Type': match ? 'text/javascript' : 'text/html' });
    response.end(match ? fs.readFileSync(path.join(match[1] === 'v11' ? previous : root, 'src', match[2] + '.js')) : '<!doctype html><title>v11 audio transfer QA</title>');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const report = { exactSourceCopy: true, engines: [], errors: [] };
  try {
    const page = await browser.newPage();
    await page.goto('http://127.0.0.1:' + server.address().port);
    for (const id of ['inline', 'v', 'w', 'flat', 'rotary']) {
      const metrics = await page.evaluate(async id => {
        const engineTypes = {
          inline: { idle: 1290, redline: 9250 }, v: { idle: 950, redline: 8450 },
          w: { idle: 920, redline: 8650 }, flat: { idle: 1100, redline: 8900 }, rotary: { idle: 1770, redline: 11800 },
        };
        const engine = { id, ...engineTypes[id], gears: [15, 25, 35, 48, 65] };
        const render = async version => {
          const { createAudio } = await import('/' + version + '/audio.js');
          const offline = new OfflineAudioContext(1, 24000 * 6, 24000);
          const RealContext = globalThis.AudioContext, random = Math.random;
          let seed = 341;
          Math.random = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296);
          globalThis.AudioContext = class { constructor() { return offline; } };
          localStorage.setItem('dirtline.sound', 'on');
          try {
            const audio = createAudio();
            audio.enable();
            const advance = frame => {
              const time = frame / 30;
              if (frame === 0) audio.preview(engine);
              if (time < 1.5) { audio.previewFrame(1 / 30); return; }
              if (time >= 5) { audio.update(null); return; }
              const throttle = time < 3 || time >= 4.2 ? 1 : 0;
              const gear = time < 2.5 ? 1 : 2;
              audio.update({ speed: 15 + time * 5, tune: { powertrain: engine },
                power: { rpm: engine.idle + (engine.redline - engine.idle) * Math.min(.95, time / 4),
                  throttle, pressure: throttle * .8, limiter: time > 4.5, shiftTime: time >= 2.5 && time < 2.6 ? .1 : 0, gear },
                grip: 1, drifting: false, impact: 0, boosting: false, turboOn: throttle > 0 });
              if (frame === 108 || frame === 117) audio.toggle();
            };
            advance(0);
            const pauses = [];
            for (let frame = 1; frame < 180; frame++) pauses.push(offline.suspend(frame / 30).then(() => { advance(frame); return offline.resume(); }));
            const rendering = offline.startRendering();
            await Promise.all(pauses);
            return (await rendering).getChannelData(0);
          } finally { globalThis.AudioContext = RealContext; Math.random = random; }
        };
        const before = await render('v11'), after = await render('v12');
        let difference = 0, peak = 0, invalid = 0;
        for (let i = 0; i < before.length; i++) {
          difference = Math.max(difference, Math.abs(before[i] - after[i]));
          peak = Math.max(peak, Math.abs(after[i]));
          if (!Number.isFinite(after[i])) invalid++;
        }
        const rms = (start, end) => {
          const samples = after.subarray(start * 24000, end * 24000);
          return Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length);
        };
        return { id, maxDifference: difference, peak, invalid, previewRms: rms(.4, 1.2), driveRms: rms(2, 2.4),
          muteRms: rms(3.85, 3.89), resumedRms: rms(4.15, 4.4), silenceRms: rms(5.8, 6) };
      }, id);
      assert.ok(metrics.maxDifference < 1e-6, id + ' differs from v11 beyond audio-renderer rounding');
      assert.equal(metrics.invalid, 0);
      assert.ok(metrics.peak < 1, id + ' clips');
      assert.ok(metrics.previewRms > .001 && metrics.driveRms > .001 && metrics.resumedRms > .001);
      assert.ok(metrics.muteRms < .002 && metrics.silenceRms < .002);
      report.engines.push(metrics);
      console.log('PASS ' + id + ': exact v11 audio; preview, drive, mute and stop work');
    }
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await context.route('https://unpkg.com/**', route => route.abort());
    const offlinePage = await context.newPage();
    offlinePage.on('pageerror', error => report.errors.push(error.stack));
    await offlinePage.goto(pathToFileURL(path.join(root, 'dist/index.html')).href);
    await offlinePage.waitForFunction(() => document.querySelector('#start-race')?.disabled === false, null, { timeout: 60000 });
    await offlinePage.click('[data-garage="engines"]');
    await offlinePage.click('#engine-audition');
    await offlinePage.click('[data-garage="quick"]');
    await offlinePage.click('#start-race');
    await offlinePage.locator('#race-hud').waitFor({ state: 'visible' });
    await offlinePage.click('#pause-race');
    await offlinePage.click('#exit-race');
    await offlinePage.locator('#garage').waitFor({ state: 'visible' });
    assert.deepEqual(report.errors, []);
    report.offlineGameBootAndRace = true;
    fs.writeFileSync(path.join(__dirname, 'v11-audio-report.json'), JSON.stringify(report, null, 2));
    console.log('PASS rebuilt offline v12: engine preview, race and garage work without errors');
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
