const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] });
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, offline: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const ready = () => page.waitForFunction(() => !document.querySelector('#start-race')?.disabled && !document.querySelector('#startup-error')?.textContent, null, { timeout: 30000 });
  try {
    await page.goto(pathToFileURL(path.resolve('index.html')).href); await ready();
    assert.ok(page.url().endsWith('/dist/index.html'));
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
    await page.click('#multiplayer-open');
    assert.ok(await page.locator('#invite-friend').isVisible()); assert.ok(await page.locator('#join-friend').isVisible());
    await page.click('#multiplayer-close');
    for (const viewport of [{ width: 360, height: 640 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(viewport); await page.click('[data-garage="career"]');
      await page.click('#choose-stock');
      const level = await page.locator('#career-level').boundingBox(), start = await page.locator('#start-career').boundingBox();
      assert.ok(level.y >= 0 && level.y + level.height <= viewport.height);
      assert.ok(start.y >= 0 && start.y + start.height <= viewport.height);
      await page.screenshot({ path: `artifacts/release-career-${viewport.width}.png` });
      await page.click('#multiplayer-open');
      for (const id of ['invite-friend', 'join-friend']) {
        const bounds = await page.locator(`#${id}`).boundingBox();
        assert.ok(bounds.y >= 0 && bounds.y + bounds.height <= viewport.height);
      }
      await page.click('#multiplayer-close');
    }
    assert.deepEqual(errors, []);
    const report = { passed: true, offline: true, rootLauncher: true, savedDailyClaim: true, savedGraphics: true, careerRaceLevelHUD: true, compactMultiplayer: true, mobileLayouts: true, errors };
    fs.writeFileSync('artifacts/offline-release-report.json', JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
  } finally { await browser.close(); }
})().catch((error) => { console.error(error); process.exitCode = 1; });
