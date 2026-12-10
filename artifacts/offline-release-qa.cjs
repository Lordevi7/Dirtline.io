const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] });
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, offline: true });
  const page = await context.newPage();
  const errors = [], networkRequests = [];
  context.on('request', request => {
    if (/^https?:/.test(request.url())) networkRequests.push(request.url());
  });
  page.on('websocket', socket => networkRequests.push(socket.url()));
  page.on('pageerror', (error) => errors.push(error.message));
  const ready = () => page.waitForSelector('#start-race:enabled', { state: 'attached' });
  try {
    await page.goto(pathToFileURL(path.resolve('index.html')).href);
    await page.waitForURL('**/dist/index.html'); await ready();
    const sections = await page.locator('.garage-nav button').evaluateAll(buttons => buttons.map(button => button.dataset.garage));
    assert.deepEqual(sections, ['quick', 'career', 'upgrades', 'engines']);
    await page.click('#daily-open'); await page.click('#daily-claim');
    assert.equal(await page.locator('#wallet').textContent(), '600 DC');
    await page.keyboard.press('Escape'); await page.reload(); await ready();
    assert.equal(await page.locator('#wallet').textContent(), '600 DC');
    await page.click('#daily-open'); assert.ok(await page.locator('#daily-claim').isDisabled()); await page.keyboard.press('Escape');
    await page.click('#settings-open'); await page.check('[name="graphics-quality"][value="low"]');
    await page.keyboard.press('Escape'); await page.reload(); await ready();
    await page.click('#settings-open'); assert.ok(await page.locator('[name="graphics-quality"][value="low"]').isChecked());
    assert.ok((await page.locator('#graphics-notice').textContent()).includes('60 FPS'));
    await page.keyboard.press('Escape'); await page.click('[data-garage="career"]');
    await page.click('#choose-stock');
    assert.equal(await page.locator('#career-level').textContent(), '01 / 60');
    await page.click('#start-career'); await page.waitForFunction(() => !document.querySelector('#race-hud').hidden);
    assert.equal(await page.locator('.race-event-level').textContent(), 'LEVEL 01 / 60');
    await page.keyboard.press('Escape'); await page.click('#exit-race');
    for (const viewport of [{ width: 360, height: 640 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(viewport); await page.click('[data-garage="career"]');
      await page.click('#choose-stock');
      const chapter = await page.locator('#career-chapters').boundingBox();
      assert.ok(chapter.y >= 0 && chapter.y + chapter.height <= viewport.height);
      assert.equal(await page.locator('[data-career-node]').count(), 16);
      await page.locator('#start-career').scrollIntoViewIfNeeded();
      const start = await page.locator('#start-career').boundingBox();
      assert.ok(start.y >= 0 && start.y + start.height <= viewport.height);
      await page.screenshot({ path: `artifacts/release-career-${viewport.width}.png` });
    }
    assert.deepEqual(errors, []);
    assert.deepEqual(networkRequests, [], 'The offline game attempted a network connection');
    const report = { passed: true, offline: true, rootLauncher: true, savedDailyClaim: true, savedGraphics: true, careerRaceLevelHUD: true, networkRequests, mobileLayouts: true, errors };
    fs.writeFileSync('artifacts/offline-release-report.json', JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
  } finally { await browser.close(); }
})().catch((error) => { console.error(error); process.exitCode = 1; });
