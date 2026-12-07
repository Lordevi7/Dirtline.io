const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');

(async () => {
  const { normalizeProfile } = await import('../src/profile.js');
  const { SAVE_KEY, RESET_KEY, SAVE_REVISION } = await import('../src/progression.js');
  const { advanceDailyRewards } = await import('../src/daily-rewards.js');
  const saved = normalizeProfile({ credits: 1800, owned: { handling: 2 }, equipped: { handling: 1 } });
  advanceDailyRewards(saved);
  const legacy = { ...saved, spotterEnabled: false, pitService: { selected: 'full' },
    activeContract: 'pit', contracts: { ...saved.contracts, pit: 1 }, completedContracts: ['pit'] };
  const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] });
  const errors = [], checks = [];
  try {
    for (const offline of [false, true]) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      await context.addInitScript(({ key, reset, revision, legacy }) => {
        if (!sessionStorage.getItem('cleanup-qa-seeded')) {
          localStorage.setItem(reset, revision);
          localStorage.setItem(key, JSON.stringify(legacy));
          localStorage.setItem('dirtline.graphics.v1', 'low');
          sessionStorage.setItem('cleanup-qa-seeded', 'yes');
        }
      }, { key: SAVE_KEY, reset: RESET_KEY, revision: SAVE_REVISION, legacy });
      if (!offline) await context.route('**/main.js*', async route => {
        const response = await route.fetch();
        const source = await response.text();
        assert.ok(source.includes('startButton.disabled = false;'));
        await route.fulfill({ response, body: source.replace('startButton.disabled = false;',
          'globalThis.__cleanupQA={profile,updateProfile,startRace,runRace,count,ui,showGarage,get race(){return race;},get mode(){return mode;}}; startButton.disabled = false;') });
      });
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(error.stack));
      await page.goto(offline ? pathToFileURL(path.resolve('dist/index.html')).href : 'http://127.0.0.1:5187/');
      await page.waitForFunction(() => !document.querySelector('#start-race').disabled, null, { timeout: 60000 });
      const stored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
      assert.deepEqual(stored, saved);
      assert.equal(await page.locator('#pit-prompt, #pit-strategy, #pit-compound, #spotter-radio, #spotter-enabled, [data-spotter-toggle]').count(), 0);
      assert.ok(!/\bpit\b|spotter|radio on|radio off/i.test(await page.locator('body').textContent()));
      await page.click('#settings-open');
      assert.equal(await page.locator('[name="graphics-quality"]').count(), 3);
      if (!offline) await page.screenshot({ path: 'artifacts/feature-cleanup-settings.png' });
      await page.keyboard.press('Escape');
      await page.click('[data-garage="career"]');
      await page.click('#choose-endurance');
      assert.equal(await page.locator('[data-endurance]').count(), 3);
      await page.click('[data-garage="upgrades"]');
      await page.click('[data-open-workshop]');
      assert.ok(await page.locator('#garage-trophies').isVisible());
      await page.keyboard.press('Escape');
      if (!offline) {
        await page.evaluate(() => { const q = __cleanupQA; q.startRace(0, null, 'race', null, 'ridge-6'); q.count(4); });
        assert.equal(await page.evaluate(() => __cleanupQA.race.laps), 6);
        await page.keyboard.press('p');
        assert.ok(!/\bpit\b|spotter|radio on|radio off/i.test(await page.locator('body').textContent()));
        await page.screenshot({ path: 'artifacts/feature-cleanup-race.png' });
        await page.setViewportSize({ width: 390, height: 844 });
        await page.screenshot({ path: 'artifacts/feature-cleanup-mobile.png' });
        await page.evaluate(() => {
          const q = __cleanupQA, r = q.race;
          for (const car of r.cars) { car.finishTime = 590 + car.index; car.lap = r.laps; car.finished = true; }
          q.runRace(0);
        });
        assert.ok(await page.locator('#watch-replay').isVisible());
        await page.click('#watch-replay');
        await page.keyboard.press('p');
        assert.ok(await page.locator('#photo-controls').isVisible());
        await page.keyboard.press('Escape');
        await page.click('#replay-exit');
        await page.click('#back-garage');
        const credits = await page.evaluate(() => __cleanupQA.profile.credits);
        await page.reload();
        await page.waitForFunction(() => !!globalThis.__cleanupQA, null, { timeout: 60000 });
        assert.equal(await page.evaluate(() => __cleanupQA.profile.credits), credits);
      } else {
        await page.click('[data-garage="quick"]');
        await page.click('#start-race');
        await page.waitForFunction(() => !document.querySelector('#race-hud').hidden, null, { timeout: 60000 });
        await page.keyboard.press('p');
        assert.equal(await page.locator('#pit-prompt, #pit-strategy, #spotter-radio, [data-spotter-toggle]').count(), 0);
      }
      checks.push({ build: offline ? 'offline' : 'development', passed: true });
      await context.close();
    }
    assert.deepEqual(errors, []);
    fs.writeFileSync('artifacts/feature-cleanup-report.json', JSON.stringify({ passed: true, checks, errors }, null, 2));
    console.log(JSON.stringify({ passed: true, checks, errors }, null, 2));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
