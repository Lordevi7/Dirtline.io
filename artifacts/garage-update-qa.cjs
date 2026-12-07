const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] });
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, ignoreHTTPSErrors: true });
  const errors = [], report = [];
  await context.route('**/main.js*', async (route) => {
    const response = await route.fetch();
    const source = await response.text();
    await route.fulfill({ response, body: source.replace('startButton.disabled = false;',
      'globalThis.__garageQA = { profile, renderer, garage, menu, get race() { return race; }, get graphicsQuality() { return graphicsQuality; }, get session() { return multiplayer.session; } }; startButton.disabled = false;') });
  });
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.stack));
  const boot = async () => {
    await page.goto('http://127.0.0.1:5173/');
    await page.waitForFunction(() => window.__garageQA && !document.querySelector('#start-race').disabled, { timeout: 30000 });
  };
  const inView = async (selector) => page.locator(selector).evaluate((el) => {
    const b = el.getBoundingClientRect();
    return b.top >= 0 && b.left >= 0 && b.bottom <= innerHeight + 1 && b.right <= innerWidth + 1;
  });
  try {
    await boot();
    assert.equal(await page.locator('.garage-scene-heading').count(), 0);
    await page.screenshot({ path: 'artifacts/update-garage-desktop.png' });
    await page.click('[data-garage="career"]');
    await page.click('#choose-stock');
    assert.equal(await page.locator('#career-level').textContent(), '01 / 60');
    const career = await page.locator('#garage-panel').boundingBox();
    assert.ok(career.width >= 850);
    assert.equal(await page.locator('.career-card:visible').count(), 10);
    assert.ok(await inView('#start-career'));
    await page.selectOption('#career-season', '6');
    assert.equal(await page.locator('.career-card:visible').count(), 10);
    assert.equal(await page.locator('.career-card:visible').last().getAttribute('data-level'), '60');
    assert.equal(await page.locator('.career-card:visible:disabled').count(), 10);
    await page.selectOption('#career-season', '1');
    await page.screenshot({ path: 'artifacts/update-career-desktop.png' });
    await page.click('#multiplayer-open');
    assert.ok(await inView('#invite-friend')); assert.ok(await inView('#join-friend'));
    const mp = await page.locator('#multiplayer-screen').evaluate((el) => ({ client: el.clientHeight, scroll: el.scrollHeight }));
    assert.ok(mp.scroll <= mp.client + 1);
    await page.screenshot({ path: 'artifacts/update-multiplayer-desktop.png' });
    await page.click('#join-friend');
    assert.ok(await inView('#join-room-form button'));
    await page.click('#multiplayer-close');
    await page.click('#daily-open');
    assert.equal(await page.locator('#daily-reward-grid li').count(), 14);
    assert.equal(await page.locator('#daily-claim').textContent(), 'CLAIM 600 DC');
    await page.screenshot({ path: 'artifacts/update-daily-desktop.png' });
    await page.click('#daily-claim');
    assert.equal(await page.locator('#wallet').textContent(), '600 DC');
    assert.ok(await page.locator('#daily-claim').isDisabled());
    await page.keyboard.press('Escape');
    await page.reload(); await page.waitForFunction(() => !!window.__garageQA);
    assert.equal(await page.locator('#wallet').textContent(), '600 DC');
    await page.click('#daily-open'); assert.ok(await page.locator('#daily-claim').isDisabled()); await page.keyboard.press('Escape');
    await page.click('#settings-open');
    await page.check('[name="graphics-quality"][value="low"]');
    assert.equal(await page.evaluate(() => __garageQA.renderer.shadowMap.enabled), false);
    assert.ok(await page.evaluate(() => __garageQA.renderer.getPixelRatio() <= .7));
    await page.screenshot({ path: 'artifacts/update-settings-desktop.png' });
    await page.keyboard.press('Escape');
    await page.reload(); await page.waitForFunction(() => !!window.__garageQA);
    assert.equal(await page.evaluate(() => __garageQA.graphicsQuality), 'low');
    await page.click('#settings-open'); await page.check('[name="graphics-quality"][value="medium"]');
    assert.equal(await page.evaluate(() => __garageQA.renderer.shadowMap.enabled), true);
    await page.check('[name="graphics-quality"][value="high"]'); await page.keyboard.press('Escape');
    report.push({ desktop: 'career width/level/season browsing, compact multiplayer, daily claim/reload, all presets and persisted graphics passed', careerWidth: career.width, multiplayer: mp });

    // Fast-forward the saved start date to exercise genuine missed-day UI and unlocks.
    await page.evaluate(() => {
      const profile = __garageQA.profile;
      profile.dailyRewards.startDay -= 4;
      profile.dailyRewards.claimedDays = [profile.dailyRewards.startDay];
      for (const key of Object.keys(localStorage)) if (key.endsWith('.profile')) localStorage.setItem(key, JSON.stringify(profile));
    });
    await page.reload(); await page.waitForFunction(() => !!window.__garageQA);
    await page.click('#daily-open');
    assert.equal(await page.locator('[data-status="skipped"]').count(), 3);
    assert.equal(await page.locator('#daily-claim').textContent(), 'CLAIM RALLY TYRES');
    await page.click('#daily-claim'); await page.keyboard.press('Escape');
    await page.click('[data-garage="upgrades"]');
    assert.equal(await page.locator('#tyre-compound option[value="rally"]').evaluate((option) => option.disabled), false);
    assert.equal(await page.locator('#tyre-compound option[value="endurance"]').evaluate((option) => option.disabled), true);
    await page.selectOption('#tyre-compound', 'rally');
    assert.equal(await page.evaluate(() => __garageQA.profile.tyre), 'rally');
    await page.click('[data-garage="quick"]');
    await page.click('#start-race');
    await page.waitForFunction(() => __garageQA.race && __garageQA.race.time > 0, null, { timeout: 30000 });
    assert.equal(await page.evaluate(() => __garageQA.race.player.tune.tyre.name), 'RALLY');
    await page.keyboard.press('Escape'); await page.click('#exit-race');
    report.push({ rewards: 'skipped day markers, tyre unlock, equipped reward used by race physics passed' });

    for (const viewport of [{ width: 390, height: 844 }, { width: 360, height: 640 }, { width: 844, height: 390 }, { width: 1024, height: 600 }]) {
      await page.setViewportSize(viewport);
      await page.click('[data-garage="career"]');
      await page.click('#choose-stock');
      assert.ok(await inView('#career-level'), `career level clipped ${JSON.stringify(viewport)}`);
      assert.ok(await inView('#start-career'), `career start clipped ${JSON.stringify(viewport)}`);
      await page.screenshot({ path: `artifacts/update-career-${viewport.width}.png` });
      await page.click('#multiplayer-open');
      assert.ok(await inView('#invite-friend'), `invite clipped ${JSON.stringify(viewport)}`);
      assert.ok(await inView('#join-friend'), `join clipped ${JSON.stringify(viewport)}`);
      await page.screenshot({ path: `artifacts/update-multiplayer-${viewport.width}.png` });
      await page.click('#multiplayer-close');
      await page.click('#daily-open');
      await page.locator('#daily-claim').scrollIntoViewIfNeeded();
      assert.ok(await inView('#daily-claim'));
      await page.screenshot({ path: `artifacts/update-daily-${viewport.width}.png` });
      await page.keyboard.press('Escape');
      report.push({ viewport, passed: true });
    }
    assert.deepEqual(errors, []);
    fs.writeFileSync('artifacts/garage-update-report.json', JSON.stringify({ passed: true, report, errors }, null, 2));
    console.log(JSON.stringify({ passed: true, report, errors }, null, 2));
  } catch (error) {
    await page.screenshot({ path: 'artifacts/update-qa-failure.png' });
    console.error('PAGE', await page.evaluate(() => ({ startup: document.querySelector('#startup-error').textContent } )).catch(() => ({})), errors);
    throw error;
  } finally { await browser.close(); }
})().catch((error) => { console.error(error); process.exitCode = 1; });
