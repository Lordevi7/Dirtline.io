const { chromium } = require('C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');
const fs = require('node:fs');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] });
  const context = await browser.newContext({ viewport: { width: 1536, height: 960 }, ignoreHTTPSErrors: true });
  const errors = [];
  const report = [];
  await context.route('**/main.js*', async (route) => {
    const response = await route.fetch(), source = await response.text();
    await route.fulfill({ response, body: source.replace('startButton.disabled = false;',
      'globalThis.__designQA = { get race() { return race; }, get session() { return multiplayer.session; }, camera, views, chase, renderer }; startButton.disabled = false;') });
  });
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.stack));
  try {
    await page.goto('http://127.0.0.1:5173', { waitUntil: 'networkidle' });
    await page.locator('#start-race:not(:disabled)').waitFor({ timeout: 60000 });
    await page.evaluate(() => document.fonts.ready);
    for (const [name, width, height] of [['desktop', 1536, 960], ['laptop', 1366, 768], ['tablet', 800, 1024], ['mobile', 390, 844], ['small-mobile', 360, 740], ['landscape', 844, 390]]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(150);
      const bounds = await page.evaluate(() => {
        const panel = document.getElementById('garage-panel'), start = document.getElementById('start-race').getBoundingClientRect();
        return { panelOverflow: panel.scrollWidth - panel.clientWidth, startTop: start.top, startBottom: start.bottom,
          viewportHeight: innerHeight, nav: [...document.querySelectorAll('.garage-nav button')].map((button) => ({ text: button.textContent, left: button.getBoundingClientRect().left, right: button.getBoundingClientRect().right })) };
      });
      assert.ok(bounds.panelOverflow <= 1, `${name}: panel horizontal overflow`);
      assert.ok(bounds.startBottom <= height && bounds.startTop >= 0, `${name}: start button outside viewport`);
      assert.ok(bounds.nav.every((item) => item.left >= 0 && item.right <= width), `${name}: navigation outside viewport`);
      report.push({ check: `responsive ${name}`, bounds });
      await page.screenshot({ path: `artifacts/design-${name}.png` });
    }
    await page.setViewportSize({ width: 1536, height: 960 });
    await page.locator('.track-card').nth(4).click();
    assert.match(await page.locator('#circuit-preview').textContent(), /Frostline/);
    await page.screenshot({ path: 'artifacts/design-track-snow.png' });
    await page.locator('.track-card').nth(11).click();
    assert.match(await page.locator('#circuit-preview').textContent(), /CIRCUIT 12/);
    assert.match(await page.locator('.track-card').nth(11).textContent(), /^12/);
    await page.locator('.track-card').first().click();
    for (const tab of ['career', 'upgrades', 'engines']) {
      await page.click(`[data-garage="${tab}"]`);
      if (tab === 'career') await page.click('#choose-stock');
      await page.screenshot({ path: `artifacts/design-${tab}.png` });
      assert.ok(await page.locator(`#${tab}-pane`).isVisible());
      if (tab === 'career') { const box = await page.locator('#start-career').boundingBox(); assert.ok(box.y + box.height < 960); }
    }
    await page.locator('.powertrain-card').nth(1).click();
    assert.match(await page.locator('#engine-notice').textContent(), /Need/);
    await page.click('[data-garage="upgrades"]');
    await page.locator('.paint-swatch').nth(2).click();
    await page.fill('#car-number', '84'); await page.click('#number-form button');
    assert.equal(await page.locator('#caption-number').textContent(), '84');
    await page.click('#multiplayer-open');
    await page.screenshot({ path: 'artifacts/design-multiplayer.png' });
    await page.click('#join-friend');
    await page.fill('#join-room-code', 'ab2cd');
    assert.equal(await page.locator('#join-room-code').inputValue(), 'AB2CD');
    await page.screenshot({ path: 'artifacts/design-join.png' });
    await page.click('#multiplayer-close');
    await page.click('[data-garage="quick"]');
    await page.click('#start-race');
    const lens = await page.evaluate(() => {
      const { race, camera, views, chase } = __designQA, car = race.player, pose = views[car.index].root.position;
      const saved = { vx: car.vx, vz: car.vz, boosting: car.boosting };
      for (let i = 0; i < 90; i++) chase(1 / 60);
      const frames = [];
      for (let i = 0; i < 120; i++) {
        car.boosting = i % 2 === 0; car.vx = i % 2 ? 60 : 2; car.vz = 0;
        chase(1 / 60); frames.push({ distance: camera.position.distanceTo(pose), fov: camera.fov });
      }
      Object.assign(car, saved);
      return { distanceRange: Math.max(...frames.map((item) => item.distance)) - Math.min(...frames.map((item) => item.distance)), fovs: [...new Set(frames.map((item) => item.fov))] };
    });
    assert.ok(lens.distanceRange < .001, 'boost/speed toggling must not pump camera zoom');
    assert.equal(lens.fovs.length, 1);
    report.push({ check: 'constant camera framing through rapid speed/boost changes', ...lens });
    await page.waitForFunction(() => __designQA.race.time > 0);
    await page.keyboard.press('g');
    assert.equal(await page.locator('#toggle-transmission').getAttribute('aria-pressed'), 'true');
    await page.keyboard.press('e');
    await page.waitForFunction(() => __designQA.race.player.power.gear === 2);
    await page.keyboard.down('w'); await page.waitForTimeout(1600); await page.keyboard.up('w');
    await page.screenshot({ path: 'artifacts/design-race.png' });
    await page.keyboard.press('Escape');
    await page.screenshot({ path: 'artifacts/design-pause.png' });
    await page.click('#exit-race');
    await page.setViewportSize({ width: 390, height: 844 });
    for (const tab of ['career', 'upgrades', 'engines']) {
      await page.click(`[data-garage="${tab}"]`);
      if (tab === 'career') await page.click('#choose-stock');
      await page.screenshot({ path: `artifacts/design-mobile-${tab}.png` });
      if (tab === 'career') { const box = await page.locator('#start-career').boundingBox(); assert.ok(box.y + box.height < 844); }
    }
    await page.click('#multiplayer-open');
    await page.screenshot({ path: 'artifacts/design-mobile-multiplayer.png' });
    assert.deepEqual(errors, []);
    report.push({ check: 'menu navigation, all 12 circuits, cosmetics, engine affordability, solo manual gears, pause and return', passed: true });
  } finally {
    fs.writeFileSync('artifacts/design-review.json', JSON.stringify({ errors, report }, null, 2));
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
