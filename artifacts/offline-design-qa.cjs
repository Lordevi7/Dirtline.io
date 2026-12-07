const { chromium } = require('C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] });
  const errors = [], checks = [];
  let page;
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, ignoreHTTPSErrors: true });
    page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.stack));
    await page.goto(pathToFileURL(path.resolve('index.html')).href);
    await page.locator('#start-race:not(:disabled)').waitFor({ timeout: 60000 });
    await page.evaluate(() => document.fonts.ready);
    assert.ok(page.url().includes('/dist/index.html'), 'launcher opens the compiled offline file');
    assert.equal(await page.locator('.track-card').count(), 12);
    for (const [width, height] of [[390, 844], [360, 740], [320, 568]]) {
      await page.setViewportSize({ width, height });
      const box = await page.locator('#start-race').boundingBox();
      assert.ok(box.y >= 0 && box.y + box.height <= height, `${width}x${height} start is reachable`);
      const overflow = await page.locator('#garage-panel').evaluate((element) => element.scrollWidth - element.clientWidth);
      assert.ok(overflow <= 1);
      checks.push({ screen: `${width}x${height}`, startVisible: true, horizontalOverflow: overflow });
      await page.screenshot({ path: `artifacts/design-offline-${width}.png` });
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.tap('#start-race');
    await page.waitForFunction(() => document.getElementById('race-time').textContent !== '0:00.000');
    await page.tap('#toggle-transmission');
    await page.waitForFunction(() => document.getElementById('transmission-mode').textContent === 'MANUAL');
    await page.tap('#shift-up');
    // The inclined grid can roll backwards while parked; the main dial then
    // reads REVERSE. The downshift control still reflects the actual gear.
    await page.waitForFunction(() => !document.getElementById('shift-down').disabled);
    await page.waitForTimeout(250);
    await page.tap('#shift-down');
    await page.waitForFunction(() => document.getElementById('shift-down').disabled);
    const throttle = await page.locator('[data-drive-key="KeyW"]').boundingBox();
    await page.mouse.move(throttle.x + throttle.width / 2, throttle.y + throttle.height / 2);
    await page.mouse.down(); await page.waitForTimeout(1300); await page.mouse.up();
    assert.ok(Number(await page.locator('#speed').textContent()) > 0);
    const telemetry = await page.evaluate(() => {
      const rect = (selector) => { const { x, y, width, height } = document.querySelector(selector).getBoundingClientRect(); return { x, y, width, height }; };
      const tach = rect('.race-powertrain'), surface = rect('.surface');
      const overlaps = tach.x < surface.x + surface.width && tach.x + tach.width > surface.x
        && tach.y < surface.y + surface.height && tach.y + tach.height > surface.y;
      return { tach, surface, overlaps, coarse: matchMedia('(pointer: coarse)').matches };
    });
    assert.equal(telemetry.coarse, true); assert.equal(telemetry.overlaps, false);
    await page.screenshot({ path: 'artifacts/design-touch-race.png' });
    await page.tap('#pause-race');
    assert.ok(await page.locator('#pause-panel').isVisible());
    await page.tap('#exit-race');
    assert.ok(await page.locator('#garage').isVisible());
    await page.tap('#multiplayer-open'); await page.tap('#join-friend');
    await page.fill('#join-room-code', 'ab2cd');
    assert.equal(await page.locator('#join-room-code').inputValue(), 'AB2CD');
    checks.push({ check: 'production file boots, touch driving, manual up/down, telemetry spacing, pause/return, join input', telemetry });
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ passed: true, checks, errors }));
  } finally {
    fs.writeFileSync('artifacts/design-offline-report.json', JSON.stringify({ checks, errors }, null, 2));
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
