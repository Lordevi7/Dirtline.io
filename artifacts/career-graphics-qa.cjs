const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');

const baseline = process.argv.includes('--baseline');

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] });
  const context = await browser.newContext({ viewport: { width: 960, height: 640 }, deviceScaleFactor: 2 });
  const errors = [], cases = [];
  await context.addInitScript(() => {
    const nativeFrame = window.requestAnimationFrame.bind(window);
    // Deliberately slower than the automatic scaler's 20 ms threshold.
    window.requestAnimationFrame = (callback) => nativeFrame(() => setTimeout(() => callback(performance.now()), 45));
  });
  await context.route('**/main.js*', async (route) => {
    const response = await route.fetch();
    const source = await response.text();
    const marker = 'startButton.disabled = false;';
    assert.ok(source.includes(marker));
    await route.fulfill({ response, body: source.replace(marker,
      'globalThis.__graphicsQA = { renderer, get race() { return race; }, get quality() { return graphicsQuality; }, get scale() { return raceScale; }, set scale(value) { raceScale = value; } }; ' + marker) });
  });
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.stack));
  const ready = () => page.waitForFunction(() => window.__graphicsQA && !document.querySelector('#start-race').disabled,
    null, { timeout: 60000 });
  const dimensions = () => page.evaluate(() => ({ quality: __graphicsQA.quality,
    pixelRatio: __graphicsQA.renderer.getPixelRatio(), width: document.querySelector('#scene').width,
    height: document.querySelector('#scene').height, time: __graphicsQA.race?.time,
    level: __graphicsQA.race?.level }));
  const choose = async (quality) => {
    await page.click('#settings-open');
    await page.check(`[name="graphics-quality"][value="${quality}"]`);
    await page.keyboard.press('Escape');
  };
  const enter = async (career) => {
    await page.click(`[data-garage="${career ? 'career' : 'quick'}"]`);
    if (career) await page.click('#choose-stock');
    await page.click(career ? '#start-career' : '#start-race');
    await page.waitForFunction(() => __graphicsQA.race && __graphicsQA.race.time > 0,
      null, { timeout: 60000 });
  };
  const leave = async () => { await page.keyboard.press('Escape'); await page.click('#exit-race'); };
  const observe = async (label) => {
    const samples = [await dimensions()];
    for (let index = 0; index < 7; index++) {
      await page.waitForTimeout(1000);
      samples.push(await dimensions());
    }
    assert.ok(samples.at(-1).time > samples[0].time + 5, `${label}: race did not advance beyond five seconds`);
    const stable = samples.every((sample) => sample.pixelRatio === samples[0].pixelRatio
      && sample.width === samples[0].width && sample.height === samples[0].height);
    const result = { label, stable, samples };
    cases.push(result);
    if (!baseline) assert.ok(stable, `${label}: render resolution dropped during slow frames`);
    return result;
  };
  try {
    await page.goto('http://127.0.0.1:5174/'); await ready();
    await choose('high');
    if (!baseline) await page.evaluate(() => { __graphicsQA.scale = 0.36; });
    await enter(true);
    const first = await observe('High Career');
    if (baseline) {
      assert.equal(first.stable, false, 'baseline must reproduce the reported quality drop');
    } else {
      assert.equal(first.samples[0].pixelRatio, 0.51, 'Career must restore the preset after a previous session reduced it');
      // Restart and resize must use the selected preset too.
      await page.keyboard.press('Escape'); await page.click('#restart-race');
      await page.waitForFunction(() => __graphicsQA.race.time > 0, null, { timeout: 60000 });
      assert.equal((await dimensions()).pixelRatio, first.samples[0].pixelRatio);
      await observe('High Career restart');
      await page.setViewportSize({ width: 1024, height: 600 });
      assert.equal((await dimensions()).pixelRatio, first.samples[0].pixelRatio);
      await leave();
      for (const quality of ['medium', 'low']) {
        await choose(quality); await enter(true); await observe(`${quality} Career`); await leave();
      }
      await choose('high'); await page.reload(); await ready();
      assert.equal(await page.evaluate(() => __graphicsQA.quality), 'high');
      await enter(false); await observe('High Quick Race after reload'); await leave();

      // Verify the rebuilt, self-contained file under the same slow rendering.
      const release = await browser.newContext({ offline: true, viewport: { width: 960, height: 640 }, deviceScaleFactor: 2 });
      await release.addInitScript(() => {
        const nativeFrame = window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame = (callback) => nativeFrame(() => setTimeout(() => callback(performance.now()), 45));
      });
      const offline = await release.newPage();
      offline.on('pageerror', (error) => errors.push(error.stack));
      await offline.goto(pathToFileURL(path.resolve('index.html')).href);
      await offline.waitForFunction(() => !document.querySelector('#start-race').disabled,
        null, { timeout: 60000 });
      await offline.click('[data-garage="career"]'); await offline.click('#choose-stock'); await offline.click('#start-career');
      await offline.waitForFunction(() => !document.querySelector('#race-hud').hidden && Number(document.querySelector('#race-time').textContent.replace(/\D/g, '')) > 0,
        null, { timeout: 60000 });
      const offlineBefore = await offline.locator('#scene').evaluate((canvas) => [canvas.width, canvas.height]);
      await offline.waitForTimeout(7500);
      const offlineAfter = await offline.locator('#scene').evaluate((canvas) => [canvas.width, canvas.height]);
      assert.deepEqual(offlineAfter, offlineBefore);
      cases.push({ label: 'High Career in offline release', stable: true, before: offlineBefore, after: offlineAfter });
      await release.close();
    }
    assert.deepEqual(errors, []);
    const report = { baseline, passed: true, slowFrameDelayMs: 45, cases, errors };
    fs.writeFileSync(`artifacts/career-graphics-${baseline ? 'before' : 'report'}.json`, JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
  } catch (error) {
    console.error(JSON.stringify({ cases, errors }, null, 2));
    throw error;
  } finally { await browser.close(); }
})().catch((error) => { console.error(error); process.exitCode = 1; });
