const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] });
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const errors = [], checks = [];
  await context.route('**/main.js*', async (route) => {
    const response = await route.fetch();
    const source = await response.text();
    await route.fulfill({ response, body: source.replace('startButton.disabled = false;',
      'globalThis.__gameplayQA = { profile, updateProfile, get race() { return race; }, get tune() { return tune; } }; startButton.disabled = false;') });
  });
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.stack));
  const ready = () => page.waitForFunction(() => window.__gameplayQA && !document.querySelector('#start-race').disabled,
    null, { timeout: 60000 });
  try {
    await page.goto('http://127.0.0.1:5174/');
    await ready();
    assert.equal(await page.locator('#wallet').textContent(), '0 DC');
    const torqueRow = page.locator('#tune-summary > div').filter({ hasText: 'Engine torque' });
    const speedRow = page.locator('#tune-summary > div').filter({ hasText: 'Speed cap' });
    assert.equal(await torqueRow.locator('dd').textContent(), '304 Nm');
    assert.equal(await speedRow.locator('dd').textContent(), '191 kmph');
    assert.equal(await page.locator('.gauge-reading .units').textContent(), 'KMPH');
    assert.equal(await page.locator('#turbo-status').textContent(), 'TURBO · 19.3 KMPH');
    assert.ok(!/\bmph\b/i.test(await page.locator('body').textContent()));
    assert.equal(await page.locator('#car-health').count(), 0);
    await page.click('[data-garage="upgrades"]');
    await page.selectOption('#tyre-compound', 'soft');
    assert.equal(await page.locator('#buy-tyres').textContent(), 'BUY · 200 DC');
    assert.ok(await page.locator('#buy-tyres').isDisabled());
    assert.equal(await page.locator('#tyre-price').textContent(), 'Need 200 DC more');
    assert.equal(await page.evaluate(() => __gameplayQA.profile.tyre), 'medium');
    await page.click('#daily-open');
    await page.click('#daily-claim');
    await page.keyboard.press('Escape');
    await page.selectOption('#tyre-compound', 'soft');
    assert.ok(await page.locator('#buy-tyres').isEnabled());
    assert.equal(await page.evaluate(() => __gameplayQA.profile.tyre), 'medium');
    await page.click('#buy-tyres');
    assert.equal(await page.locator('#wallet').textContent(), '400 DC');
    assert.equal(await page.locator('#buy-tyres').textContent(), 'FITTED');
    assert.equal(await page.evaluate(() => __gameplayQA.profile.tyre), 'soft');
    await page.selectOption('#tyre-compound', 'medium');
    await page.selectOption('#tyre-compound', 'soft');
    assert.equal(await page.locator('#wallet').textContent(), '400 DC');
    assert.equal(await page.evaluate(() => __gameplayQA.profile.tyre), 'soft');
    await page.reload(); await ready();
    assert.equal(await page.locator('#wallet').textContent(), '400 DC');
    assert.deepEqual(await page.evaluate(() => __gameplayQA.profile.ownedTyres), ['medium', 'soft']);
    assert.equal(await page.evaluate(() => __gameplayQA.profile.tyre), 'soft');
    checks.push('200 DC purchase, insufficient balance, explicit buy, free refit, and reload persistence');

    await page.click('[data-garage="upgrades"]');
    await page.locator('.part').filter({ has: page.locator('#part-engine') }).locator('.part-actions button').click();
    assert.equal(await torqueRow.locator('dd').textContent(), '329 Nm');
    assert.equal(await page.locator('#wallet').textContent(), '60 DC');
    await page.selectOption('#part-engine', '0');
    assert.equal(await torqueRow.locator('dd').textContent(), '304 Nm');
    await page.selectOption('#part-engine', '1');
    assert.equal(await page.locator('#wallet').textContent(), '60 DC');
    checks.push('engine torque uses Nm and updates with fitted stages');

    const speedBefore = await page.evaluate(() => __gameplayQA.tune.topSpeed);
    await page.evaluate(() => { __gameplayQA.profile.credits = 5000; __gameplayQA.updateProfile(); });
    await page.locator('.part').filter({ has: page.locator('#part-aero') }).locator('.part-actions button').click();
    assert.ok(await page.evaluate(() => __gameplayQA.tune.topSpeed) > speedBefore);
    checks.push('aerodynamic upgrade increases the fitted speed cap');

    await page.click('[data-garage="quick"]');
    await page.click('#start-race');
    await page.waitForFunction(() => __gameplayQA.race && __gameplayQA.race.time > 0, null, { timeout: 60000 });
    assert.equal(await page.evaluate(() => __gameplayQA.race.player.tune.tyre.name), 'SOFT');
    await page.keyboard.down('KeyW');
    await page.waitForFunction(() => __gameplayQA.race.player.speed > 4, null, { timeout: 15000 });
    await page.keyboard.up('KeyW');
    assert.equal(await page.locator('#car-health-meter').count(), 0);
    assert.ok(await page.evaluate(() => Math.abs(Number(document.querySelector('#speed').textContent)
      - Math.abs(__gameplayQA.race.player.speed) * 3.6) < 5));
    checks.push('garage, speedometer, turbo text, and live speed readings use kmph');
    await page.keyboard.press('Escape');
    await page.click('#exit-race');
    checks.push('race starts with bought tyres, accelerates, and renders without health');

    for (const viewport of [{ width: 1366, height: 768 }, { width: 390, height: 844 },
      { width: 320, height: 640 }, { width: 844, height: 390 }]) {
      await page.setViewportSize(viewport);
      await page.click('[data-garage="upgrades"]');
      await page.locator('#buy-tyres').scrollIntoViewIfNeeded();
      const bounds = await page.locator('#buy-tyres').boundingBox();
      assert.ok(bounds && bounds.x >= 0 && bounds.y >= 0
        && bounds.x + bounds.width <= viewport.width + 1 && bounds.y + bounds.height <= viewport.height + 1,
        `tyre buy clipped at ${JSON.stringify(viewport)}`);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      await page.screenshot({ path: `artifacts/gameplay-upgrades-${viewport.width}.png` });
    }
    checks.push('purchase controls fit desktop, small mobile, portrait, and landscape screens');

    const offline = await browser.newContext({ offline: true, viewport: { width: 1366, height: 768 } });
    const release = await offline.newPage();
    release.on('pageerror', (error) => errors.push(error.stack));
    await release.goto(pathToFileURL(path.resolve('index.html')).href);
    await release.waitForFunction(() => !document.querySelector('#start-race').disabled
      && !document.querySelector('#startup-error').textContent, null, { timeout: 60000 });
    assert.ok(release.url().endsWith('/dist/index.html'));
    assert.ok(!/\bmph\b/i.test(await release.locator('body').textContent()));
    assert.equal(await release.locator('.gauge-reading .units').textContent(), 'KMPH');
    assert.equal(await release.locator('#tune-summary > div').filter({ hasText: 'Engine torque' }).locator('dd').textContent(), '304 Nm');
    await release.click('#daily-open'); await release.click('#daily-claim'); await release.keyboard.press('Escape');
    await release.click('[data-garage="upgrades"]'); await release.selectOption('#tyre-compound', 'wet');
    await release.click('#buy-tyres'); assert.equal(await release.locator('#wallet').textContent(), '400 DC');
    await release.reload();
    await release.waitForFunction(() => !document.querySelector('#start-race').disabled, null, { timeout: 60000 });
    assert.equal(await release.locator('#wallet').textContent(), '400 DC');
    assert.equal(await release.locator('#tyre-compound').inputValue(), 'wet');
    await offline.close();
    checks.push('rebuilt offline launcher uses kmph and Nm, buys tyres, and saves the purchase');
    assert.deepEqual(errors, []);
    const report = { passed: true, checks, errors };
    fs.writeFileSync('artifacts/gameplay-update-report.json', JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
  } catch (error) {
    await page.screenshot({ path: 'artifacts/gameplay-update-failure.png' }).catch(() => {});
    console.error({ errors });
    throw error;
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
