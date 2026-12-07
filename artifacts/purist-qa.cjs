const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] });
  const errors = [];
  const report = {};
  async function open(viewport, reducedMotion = 'no-preference') {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1, reducedMotion,
      hasTouch: viewport.width < 700, isMobile: viewport.width < 700 });
    await context.route('**/main.js*', async (route) => {
      const response = await route.fetch();
      const source = await response.text();
      const marker = 'startButton.disabled = false;';
      assert.ok(source.includes(marker));
      await route.fulfill({ response, body: source.replace(marker,
        `globalThis.__puristQA = { profile, updateProfile, get race() { return race; }, get mode() { return mode; },
          finish() { race.cars.forEach((car, i) => Object.assign(car, { finishTime: 180 + i, finished: true, lap: 3 })); runRace(0); }
        }; ${marker}`) });
    });
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.stack));
    await page.goto('http://127.0.0.1:5174/');
    await page.waitForFunction(() => window.__puristQA && !document.querySelector('#start-race').disabled, null, { timeout: 60000 });
    return { page, context };
  }
  const raceMenu = (page) => page.click('[data-garage="career"]');
  const snapshot = (page) => page.evaluate(() => ({
    credits: __puristQA.profile.credits, equipped: { ...__puristQA.profile.equipped },
    owned: { ...__puristQA.profile.owned }, engine: __puristQA.profile.engineType,
    backup: __puristQA.profile.puristSetup, record: __puristQA.profile.puristRecord,
  }));
  try {
    const { page, context } = await open({ width: 1440, height: 900 });
    await raceMenu(page);
    assert.equal(await page.locator('.division-choice').count(), 3);
    await page.waitForFunction(() => [...document.querySelectorAll('.race-card-art')]
      .every((image) => image.tagName === 'IMG' && image.complete && image.naturalWidth > 0));
    const first = await page.locator('#stock-race-art').screenshot();
    await page.waitForTimeout(500);
    const second = await page.locator('#stock-race-art').screenshot();
    assert.ok(first.equals(second), 'race artwork must stay still');
    report.images = 'Static WebP artwork, no preview canvas or animation.';
    const panel = await page.locator('#garage-panel').boundingBox();
    assert.ok(panel.x < 60 && panel.x + panel.width > 1380, 'Race menu must span both sides of the screen');
    assert.equal(await page.locator('#garage-stats').evaluate((node) => getComputedStyle(node).visibility), 'hidden');
    const before = await page.locator('#choose-purist .division-name').evaluate((node) => getComputedStyle(node).transform);
    await page.hover('#choose-purist'); await page.waitForTimeout(350);
    const after = await page.locator('#choose-purist .division-name').evaluate((node) => getComputedStyle(node).transform);
    assert.equal(before, after, 'race card names must not slide or animate');
    assert.equal(await page.locator('#choose-purist .race-card-art').evaluate((node) => getComputedStyle(node).transitionDuration), '0s');
    await page.screenshot({ path: 'artifacts/purist-race-menu-desktop.png' });
    await page.click('#choose-purist');
    assert.ok(await page.locator('#start-purist').isDisabled());
    assert.match(await page.locator('#purist-eligibility').textContent(), /2 more tiers/);
    await page.click('#purist-division [data-enter-purist]');
    assert.ok(await page.locator('#start-purist').isDisabled(), 'one-click setup cannot grant unowned tiers');
    await page.evaluate(async () => {
      const { normalizeProfile } = await import('/profile.js');
      const parts = { handling: 7, engine: 7, acceleration: 7, aero: 7, turbo: 7, nitro: 7, supercharger: 7 };
      Object.assign(__puristQA.profile, normalizeProfile({ credits: 100000, owned: parts, equipped: parts,
        engineType: 'rotary', ownedEngines: ['inline', 'v', 'w', 'rotary', 'flat'] }));
      __puristQA.updateProfile();
    });
    const original = await snapshot(page);
    assert.ok(await page.locator('#start-purist').isDisabled());
    assert.match(await page.locator('#purist-eligibility').textContent(), /turn off/);
    await page.click('#purist-division [data-enter-purist]');
    const fitted = await snapshot(page);
    assert.equal(fitted.credits, original.credits);
    assert.deepEqual(fitted.owned, original.owned);
    assert.equal(fitted.equipped.turbo + fitted.equipped.supercharger + fitted.equipped.nitro, 0);
    assert.ok(await page.locator('#start-purist').isEnabled());
    await page.screenshot({ path: 'artifacts/purist-eligible-desktop.png' });
    await page.reload();
    await page.waitForFunction(() => window.__puristQA && !document.querySelector('#start-race').disabled, null, { timeout: 60000 });
    await raceMenu(page); await page.click('#choose-purist');
    assert.ok(await page.locator('#start-purist').isEnabled());
    await page.click('#purist-division [data-restore-purist]');
    const restored = await snapshot(page);
    assert.equal(restored.engine, 'rotary'); assert.deepEqual(restored.equipped, original.equipped);
    assert.ok(await page.locator('#start-purist').isDisabled());
    await page.click('#purist-division [data-enter-purist]');
    await page.click('#start-purist');
    await page.waitForFunction(() => __puristQA.mode === 'race' && __puristQA.race.time > 0, null, { timeout: 60000 });
    report.grid = await page.evaluate(() => __puristQA.race.cars.map((car) => ({
      engine: car.tune.powertrain.id, turbo: car.tune.turbo, supercharger: car.tune.superTorque,
      nitro: car.nitroCapacity, upgrades: car.tune.upgrades, disabled: car.tune.boostDisabled,
    })));
    assert.ok(report.grid.every((car) => car.engine !== 'electric' && car.turbo === 0
      && car.supercharger === 0 && car.nitro === 0 && car.disabled));
    assert.match(await page.locator('#race-event').textContent(), /PURIST LEAGUE/);
    assert.equal(await page.locator('#nitro-status').textContent(), 'NOT ALLOWED');
    await page.keyboard.press('Escape'); await page.click('#restart-race');
    assert.equal(await page.evaluate(() => __puristQA.race.league), 'purist');
    await page.waitForFunction(() => __puristQA.mode === 'race', null, { timeout: 60000 });
    await page.evaluate(() => __puristQA.finish());
    assert.match(await page.locator('#result-reward').textContent(), /2,500 DC/);
    assert.ok(await page.locator('#next-career').isHidden());
    assert.equal((await snapshot(page)).record.wins, 1);
    await page.screenshot({ path: 'artifacts/purist-results-desktop.png' });
    await page.click('#back-garage'); await raceMenu(page); await page.click('#choose-stock');
    await page.click('#start-career');
    assert.equal(await page.evaluate(() => Boolean(__puristQA.race.modifiers.purist)), false);
    assert.ok(await page.evaluate(() => __puristQA.race.player.nitroCapacity > 0));
    report.desktop = 'Passed static artwork, full-width opaque Race menu, eligibility, safe setup, reload, restore, AI parity, restart, payout, and Stock Series entry.';
    await context.close();

    const mobile = await open({ width: 390, height: 844 });
    await raceMenu(mobile.page);
    await mobile.page.locator('#choose-purist').scrollIntoViewIfNeeded();
    await mobile.page.waitForTimeout(700);
    await mobile.page.screenshot({ path: 'artifacts/purist-race-menu-mobile.png' });
    await mobile.page.click('#choose-purist');
    await mobile.page.locator('#purist-eligibility').scrollIntoViewIfNeeded();
    await mobile.page.screenshot({ path: 'artifacts/purist-requirements-mobile.png' });
    assert.ok(await mobile.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.ok(await mobile.page.locator('#start-purist').isDisabled());
    await mobile.page.locator('#start-purist').scrollIntoViewIfNeeded();
    assert.ok(await mobile.page.locator('#start-purist').isVisible());
    for (const viewport of [{ width: 360, height: 640 }, { width: 844, height: 390 }]) {
      await mobile.page.setViewportSize(viewport);
      await raceMenu(mobile.page); await mobile.page.click('#choose-stock');
      const bounds = await mobile.page.locator('#start-career').boundingBox();
      assert.ok(bounds.y >= 0 && bounds.y + bounds.height <= viewport.height, `Stock Series launch must fit ${viewport.width}px`);
      await raceMenu(mobile.page); await mobile.page.click('#choose-purist');
      await mobile.page.locator('#start-purist').scrollIntoViewIfNeeded();
      assert.ok(await mobile.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    report.mobile = 'Passed 390 px race selection, requirements, and no horizontal overflow.';
    await mobile.context.close();
    const reduced = await open({ width: 960, height: 640 }, 'reduce');
    await raceMenu(reduced.page); await reduced.page.waitForTimeout(500);
    const still = await reduced.page.locator('#purist-race-art').screenshot();
    await reduced.page.waitForTimeout(400);
    assert.ok(still.equals(await reduced.page.locator('#purist-race-art').screenshot()));
    await reduced.page.focus('#choose-purist'); await reduced.page.keyboard.press('Enter');
    assert.ok(await reduced.page.locator('#purist-division').isVisible());
    await reduced.page.click('#back-race-choices');
    assert.ok(await reduced.page.locator('#choose-purist').evaluate((node) => document.activeElement === node));
    await reduced.context.close();
    report.accessibility = 'Passed touch, reduced motion, keyboard selection, and focus return.';

    const { SAVE_KEY, RESET_KEY, SAVE_REVISION } = await import('../src/progression.js');
    const { normalizeProfile } = await import('../src/profile.js');
    const parts = { handling: 2, engine: 2, acceleration: 2, aero: 1, turbo: 2, nitro: 2, supercharger: 2 };
    const seed = normalizeProfile({ credits: 10000, owned: parts, equipped: parts });
    const offline = await browser.newContext({ offline: true, viewport: { width: 1280, height: 800 } });
    await offline.addInitScript(({ saveKey, resetKey, revision, seed }) => {
      localStorage.setItem(resetKey, revision); localStorage.setItem(saveKey, JSON.stringify(seed));
    }, { saveKey: SAVE_KEY, resetKey: RESET_KEY, revision: SAVE_REVISION, seed });
    const release = await offline.newPage();
    release.on('pageerror', (error) => errors.push(error.stack));
    await release.goto(pathToFileURL(path.resolve('dist/index.html')).href);
    await release.waitForFunction(() => !document.querySelector('#start-race').disabled, null, { timeout: 60000 });
    await raceMenu(release); await release.click('#choose-purist');
    assert.ok(await release.locator('#start-purist').isDisabled());
    await release.click('#purist-division [data-enter-purist]');
    assert.ok(await release.locator('#start-purist').isEnabled());
    await release.click('#start-purist');
    await release.waitForFunction(() => !document.querySelector('#race-hud').hidden
      && document.querySelector('#race-time').textContent !== '0:00.000', null, { timeout: 60000 });
    assert.equal(await release.locator('#nitro-status').textContent(), 'NOT ALLOWED');
    await release.keyboard.down('w'); await release.keyboard.press('Tab'); await release.waitForTimeout(700); await release.keyboard.up('w');
    assert.equal(await release.locator('#nitro-status').textContent(), 'NOT ALLOWED');
    await release.screenshot({ path: 'artifacts/purist-offline-race.png' });
    await offline.close();
    report.offline = 'Passed entry, one-click setup, racing, and disabled nitro in the self-contained production build with network disabled.';
    assert.deepEqual(errors, []);
    fs.writeFileSync('artifacts/purist-qa-report.json', JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ desktop: report.desktop, mobile: report.mobile, errors }));
  } finally { await browser.close(); }
})().catch((error) => { console.error(error); process.exitCode = 1; });
