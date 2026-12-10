// Run after npm run build. PLAYWRIGHT_PATH can point to an existing Playwright installation.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

(async () => {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  const errors = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, offline: true, reducedMotion: 'reduce' });
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
    await page.locator('#start-race:enabled').waitFor();
    await page.evaluate(() => document.fonts.ready);
    const tab = name => page.locator('[data-garage="' + name + '"]').click();
    const openEvent = async name => {
      await tab('career');
      await page.locator('[data-division="' + name + '"]').click();
    };
    const clickThrough = locator => locator.evaluate(node => {
      const r = node.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && node.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    });
    const photoLoads = locator => locator.evaluate(async node => {
      const value = getComputedStyle(node).backgroundImage;
      const source = /url\("([^"]+)"\)/.exec(value)?.[1];
      if (!source?.startsWith('data:image/webp')) return false;
      const img = new Image();
      img.src = source;
      await img.decode();
      return img.naturalWidth >= 500;
    });
    const exitRace = async () => {
      await page.keyboard.press('Escape');
      await page.locator('#exit-race').click();
      await page.locator('#garage').waitFor();
    };

    for (const [width, height] of [[1280, 720], [1366, 768], [1920, 1080], [2560, 1080]]) {
      await page.setViewportSize({ width, height });
      await tab('quick');
      for (const mode of ['drift', 'ghost', 'elimination', 'pursuit', 'race']) {
        await page.selectOption('#solo-mode', mode);
        assert.ok(await clickThrough(page.locator('#start-race')), 'Quick Race launch at ' + width + ' in ' + mode);
        assert.ok(await clickThrough(page.locator('#solo-mode')), 'Event type at ' + width);
        assert.ok(await clickThrough(page.locator('#circuit-preview')), 'Circuit preview at ' + width);
      }
      await page.locator('.track-card').last().click();
      assert.equal(await page.locator('.track-card').last().getAttribute('aria-pressed'), 'true');
      assert.ok(await photoLoads(page.locator('#circuit-preview')));
      await page.locator('.track-card').first().click();
      await tab('career');
      const rail = page.locator('#race-choices');
      await rail.focus();
      await page.keyboard.press('Home');
      await page.waitForFunction(() => document.getElementById('league-range').textContent === '1–3 of 8 events');
      const photos = await rail.locator('.division-choice img').evaluateAll(async images => {
        await Promise.all(images.map(image => image.decode()));
        return {
          count: new Set(images.map(i => i.currentSrc)).size,
          large: images.every(i => i.naturalWidth >= 1000 && i.getBoundingClientRect().height > 150),
          packed: images.every(i => i.getBoundingClientRect().height > i.closest('article').clientHeight * .52),
        };
      });
      assert.deepEqual(photos, { count: 8, large: true, packed: true }, 'Race photography at ' + width);
      if (width === 1366) {
        await rail.blur();
        await page.screenshot({ path: 'artifacts/pc-race-menu.jpg', quality: 88 });
        await rail.focus();
      }
      await page.keyboard.press('End');
      await page.waitForFunction(() => document.getElementById('league-range').textContent === '6–8 of 8 events');
      if (width === 1366) {
        await rail.blur();
        await page.screenshot({ path: 'artifacts/pc-more-events.jpg', quality: 88 });
      }
      assert.ok(await clickThrough(page.locator('[data-division=weekly]')));
      console.log(width + 'x' + height + ': five setup modes, independent track list and eight photo cards');
    }

    await page.setViewportSize({ width: 1440, height: 900 });
    for (const key of ['weekly', 'engines', 'budget', 'rallycross', 'drag', 'endurance', 'purist', 'stock']) {
      await openEvent(key);
      assert.ok(await clickThrough(page.locator('#back-race-choices')));
      if (key === 'stock') assert.ok(await photoLoads(page.locator('#career-event-art')));
      if (key === 'engines') {
        for (const button of await page.locator('[data-engine-series]').all()) {
          await button.click();
          assert.ok(await photoLoads(page.locator('.engine-series-preview')));
          assert.equal(await page.locator('.round-photo').evaluateAll(async images => {
            await Promise.all(images.map(i => i.decode()));
            return new Set(images.map(i => i.currentSrc)).size;
          }), 5);
        }
      }
      if (key === 'budget' || key === 'rallycross') assert.ok(await photoLoads(page.locator('#competitive-' + key + ' .event-course-photo')));
      if (key === 'drag') {
        const distances = page.locator('[data-drag-distance]');
        for (const button of await distances.all()) assert.ok(await photoLoads(button));
        assert.equal(await distances.evaluateAll(nodes => new Set(nodes.map(n => getComputedStyle(n).backgroundImage)).size), 2);
      }
      if (key === 'endurance') {
        for (const card of await page.locator('.endurance-course').all()) assert.ok(await photoLoads(card));
      }
      await page.locator('#back-race-choices').click();
      assert.equal(await page.evaluate(() => document.activeElement.dataset.division), key);
    }
    await tab('upgrades');
    await page.click('#open-engine-bay');
    assert.equal(await page.locator('.powertrain-card[aria-pressed=true]').count(), 1);

    await tab('quick');
    await page.click('#start-race');
    await page.locator('#race-hud').waitFor();
    const playerVisible = () => {
      const canvas = document.querySelector('#minimap');
      const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i] === 220 && pixels[i+1] === 255 && pixels[i+2] === 96 && pixels[i+3] > 240) return true;
      }
      return false;
    };
    await page.waitForFunction(playerVisible);
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.waitForFunction(playerVisible);
    assert.equal(await page.locator('.wear-row').isVisible(), false);
    await page.keyboard.press('t');
    assert.ok(await page.locator('#tyre-telemetry').isVisible());
    await page.click('#telemetry-toggle');
    assert.equal(await page.locator('#telemetry-toggle').getAttribute('aria-expanded'), 'false');
    await page.keyboard.press('g');
    assert.ok(await page.locator('#shift-up').isVisible());
    await page.keyboard.press('g');
    await page.locator('#telemetry-toggle').blur();
    await page.keyboard.down('w');
    await page.waitForFunction(() => Number(document.querySelector('#speed').textContent) > 65, null, { timeout: 25000 });
    await page.screenshot({ path: 'artifacts/pc-race-hud.jpg', quality: 89 });
    await page.keyboard.up('w');
    await exitRace();
    await openEvent('endurance');
    await page.click('[data-endurance="flood-9"] button');
    await page.locator('#race-hud').waitFor();
    assert.ok(await page.locator('.wear-row').isVisible());
    assert.match(await page.locator('#race-weather').textContent(), /rain/i);
    await exitRace();
    await openEvent('rallycross');
    await page.click('#competitive-rallycross .action-primary');
    await page.locator('#race-hud').waitFor();
    await page.waitForFunction(() => document.querySelector('#race-message').hidden, null, { timeout: 15000 });
    await page.keyboard.press('g');
    await page.screenshot({ path: 'artifacts/pc-rallycross.jpg', quality: 88 });
    await exitRace();
    assert.deepEqual(errors, []);
    console.log('Passed offline event navigation, circuit photos, packed-grid map, PC gauges, wet Endurance and single-circuit Rallycross.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
