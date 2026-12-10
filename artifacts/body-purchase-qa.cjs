const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');

(async () => {
  const { normalizeProfile, EVENTS } = await import('../src/profile.js');
  const { SAVE_KEY } = await import('../src/progression.js');
  const specs = [['fastback', 1, 10000], ['coupe', 4, 30000], ['ravager', 6, 50000]];
  const seed = normalizeProfile({ credits: 100000, records: EVENTS.map(event => ({ rank: 1, time: 200, stars: 7, course: event.course })) });
  const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] });
  const report = { checks: [], errors: [] };
  const mark = message => { report.checks.push(message); console.log('PASS ' + message); };
  const ready = page => page.waitForFunction(() => !document.querySelector('#start-race').disabled, null, { timeout: 60000 });
  const openShop = async page => { await page.click('[data-garage="upgrades"]'); await page.click('#open-body-shop'); };
  const readSave = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
  const init = async (context, profile) => context.addInitScript(({ seed, key }) => {
    if (!localStorage.getItem('body-purchase-qa-seeded')) {
      localStorage.setItem(key, JSON.stringify(seed));
      localStorage.setItem('body-purchase-qa-seeded', 'yes');
      localStorage.setItem('dirtline.graphics.v1', 'low');
    }
  }, { seed: profile, key: SAVE_KEY });
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await init(context, seed);
    await context.route('**/main.js*', async route => {
      const response = await route.fetch(), source = await response.text();
      const marker = 'startButton.disabled = false;';
      assert.ok(source.includes(marker));
      await route.fulfill({ response, body: source.replace(marker, 'globalThis.__bodyPurchaseQA={profile,updateProfile}; ' + marker) });
    });
    const page = await context.newPage();
    page.on('pageerror', error => report.errors.push(error.stack));
    await page.goto(process.env.DIRTLINE_QA_URL || 'http://127.0.0.1:5178/');
    await ready(page);
    await openShop(page);
    for (const [id, season, price] of specs) {
      const button = page.locator(`[data-body="${id}"] [data-equip]`);
      assert.equal(await button.textContent(), `LOCKED · SEASON ${season}`);
      assert.ok(await button.isDisabled());
      assert.ok((await page.locator(`[data-body="${id}"] > small`).textContent()).includes(price.toLocaleString('en-US')));
    }
    await page.screenshot({ path: 'artifacts/body-purchase-locked.png' });
    await page.click('[data-hub-close]');
    mark('All three bodies stay locked despite sufficient money and cleared seasons until milestones are claimed');
    for (const [id, season, price] of specs) {
      const beforeClaim = await readSave(page);
      await page.click('[data-garage="career"]');
      await page.click('#choose-stock');
      await page.click('[data-open-career="milestones"]');
      const milestone = page.locator(`[data-milestone="season-${season}"]`);
      assert.match(await milestone.locator('p').textContent(), /unlock.*for purchase/);
      await milestone.locator('button').click();
      await page.locator('#body-award[open]').waitFor();
      assert.match(await page.locator('#body-award h2').textContent(), /UNLOCKED/);
      assert.ok((await page.locator('#body-award p').last().textContent()).includes(price.toLocaleString('en-US') + ' DC'));
      let save = await readSave(page);
      assert.equal(save.credits, beforeClaim.credits + season * 1000);
      assert.equal(save.ownedBodies.includes(id), false);
      assert.ok(save.claimedMilestones.includes(`season-${season}`));
      await page.locator('#body-award button').click();
      await page.click('[data-career-close]');
      await page.reload(); await ready(page);
      assert.equal((await readSave(page)).ownedBodies.includes(id), false, 'reload must not grant unlocked bodies');
      await page.evaluate(price => { __bodyPurchaseQA.profile.credits = price - 1; __bodyPurchaseQA.updateProfile(); }, price);
      await openShop(page);
      const button = page.locator(`[data-body="${id}"] [data-equip]`);
      assert.equal(await button.textContent(), `BUY · ${price.toLocaleString('en-US')} DC`);
      assert.ok(await button.isDisabled());
      assert.match(await page.locator(`[data-body="${id}"] > small`).textContent(), /NEED 1 DC MORE/);
      await page.evaluate(price => { __bodyPurchaseQA.profile.credits = price; __bodyPurchaseQA.updateProfile(); }, price);
      await button.click();
      save = await readSave(page);
      assert.equal(save.credits, 0); assert.equal(save.body, id); assert.ok(save.ownedBodies.includes(id));
      assert.match(await page.locator('#driver-hub-status').textContent(), /purchased and fitted/);
      await page.locator('[data-body="stock"] [data-equip]').click();
      await button.click();
      assert.equal((await readSave(page)).credits, 0);
      await page.click('[data-hub-close]');
      await page.reload(); await ready(page);
      save = await readSave(page);
      assert.equal(save.body, id); assert.equal(save.credits, 0); assert.ok(save.ownedBodies.includes(id));
      mark(`${id}: claim unlocks purchase, reload preserves the gate, exact price charges once, and refits stay free`);
    }
    for (const viewport of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
      await page.setViewportSize(viewport); await openShop(page);
      assert.ok(await page.locator('#driver-hub').evaluate(dialog => dialog.scrollWidth <= dialog.clientWidth + 1));
      await page.locator('[data-body="ravager"] [data-preview]').click();
      assert.equal(await page.locator('#body-preview-name').textContent(), 'Ravager RX');
      await page.screenshot({ path: `artifacts/body-purchase-${viewport.width}.png` });
      await page.click('[data-hub-close]');
    }
    mark('Body shop and previews fit portrait and landscape phones');
    const offline = await browser.newContext({ offline: true, viewport: { width: 1280, height: 900 } });
    await init(offline, normalizeProfile({ bodyPurchaseVersion: 1, claimedMilestones: ['season-1', 'season-4', 'season-6'], credits: 90000 }));
    const release = await offline.newPage();
    release.on('pageerror', error => report.errors.push(error.stack));
    await release.goto(pathToFileURL(path.resolve('dist/index.html')).href);
    await ready(release); await openShop(release);
    for (const [id, , price] of specs) {
      const button = release.locator(`[data-body="${id}"] [data-equip]`);
      assert.equal(await button.textContent(), `BUY · ${price.toLocaleString('en-US')} DC`);
      await button.click();
    }
    let save = await readSave(release);
    assert.equal(save.credits, 0); assert.equal(save.body, 'ravager');
    assert.deepEqual(save.ownedBodies, ['stock', 'fastback', 'coupe', 'ravager']);
    await release.reload(); await ready(release);
    save = await readSave(release);
    assert.equal(save.credits, 0); assert.equal(save.body, 'ravager');
    mark('Offline production build charges 10,000 / 30,000 / 50,000 DC and preserves all purchases after reload');
    assert.deepEqual(report.errors, []);
    fs.writeFileSync('artifacts/body-purchase-report.json', JSON.stringify({ passed: true, ...report }, null, 2));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
