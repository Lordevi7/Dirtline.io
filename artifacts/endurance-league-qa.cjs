const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] });
  const errors = [], report = [];
  async function measure(page, railId) {
    return page.evaluate(id => {
      const rail = document.getElementById(id), panel = document.getElementById('garage-panel');
      const pane = document.getElementById('career-pane');
      return { id, width: rail.clientWidth, scrollWidth: rail.scrollWidth,
        height: rail.clientHeight, scrollHeight: rail.scrollHeight, left: rail.scrollLeft,
        verticalOverflow: [rail, panel, pane].map(el => ({ id: el.id, extra: el.scrollHeight - el.clientHeight })),
        cardOverflow: [...rail.children].map(el => ({ extra: el.scrollHeight - el.clientHeight, width: el.getBoundingClientRect().width })) };
    }, railId);
  }
  function noVertical(metrics) {
    for (const element of metrics.verticalOverflow) assert.ok(element.extra <= 1, `${element.id} overflows vertically: ${JSON.stringify(metrics)}`);
    for (const card of metrics.cardOverflow) assert.ok(card.extra <= 1, `Card clips vertically: ${JSON.stringify(metrics)}`);
  }
  try {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    await context.addInitScript(() => localStorage.setItem('dirtline.graphics.v1', 'low'));
    await context.route('**/main.js*', async route => {
      const response = await route.fetch(), source = await response.text();
      await route.fulfill({ response, body: source.replace('startButton.disabled = false;',
        'globalThis.__leagueQA={profile,updateProfile,runRace,showGarage,get race(){return race;},get mode(){return mode;}}; startButton.disabled = false;') });
    });
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.stack));
    await page.goto('http://127.0.0.1:5187/');
    await page.waitForFunction(() => !!globalThis.__leagueQA, null, { timeout: 60000 });
    assert.equal(await page.locator('#endurance-open, #endurance-dialog, .endurance-race-entry').count(), 0);
    for (const viewport of [{ width: 1440, height: 900 }, { width: 1280, height: 720 }, { width: 390, height: 844 }, { width: 320, height: 568 }, { width: 844, height: 390 }, { width: 740, height: 360 }, { width: 568, height: 320 }]) {
      await page.setViewportSize(viewport);
      await page.click('[data-garage="career"]');
      assert.equal(await page.locator('.division-choice').count(), 3);
      await page.waitForFunction(() => [...document.querySelectorAll('.race-card-art')].every(img => img.complete && img.naturalWidth));
      await page.locator('#race-choices').evaluate(el => el.scrollLeft = 0);
      const leagues = await measure(page, 'race-choices'); noVertical(leagues);
      assert.ok(leagues.scrollWidth > leagues.width, 'league cards should scroll horizontally');
      await page.click('[data-scroll-rail="race-choices"][data-scroll-direction="1"]');
      await page.waitForFunction(() => document.getElementById('race-choices').scrollLeft > 20);
      await page.screenshot({ path: `artifacts/leagues-${viewport.width}x${viewport.height}.png` });
      await page.locator('#race-choices').focus();
      await page.keyboard.press('End');
      await page.click('#choose-endurance');
      assert.ok(await page.locator('#endurance-division').isVisible());
      assert.equal(await page.locator('#race-hub-title').textContent(), 'ENDURANCE MASTERS');
      assert.equal(await page.locator('[data-endurance]').count(), 3);
      const events = await measure(page, 'endurance-cards'); noVertical(events);
      await page.locator('#endurance-cards').evaluate(el => el.scrollLeft = 0);
      await page.click('[data-scroll-rail="endurance-cards"][data-scroll-direction="1"]');
      await page.waitForFunction(() => document.getElementById('endurance-cards').scrollLeft > 20);
      await page.screenshot({ path: `artifacts/endurance-league-${viewport.width}x${viewport.height}.png` });
      await page.click('#back-race-choices');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'choose-endurance');
      report.push({ viewport, leagues, events });
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    for (const [id, laps] of [['ridge-6', 6], ['flood-9', 9], ['coast-12', 12]]) {
      await page.click('[data-garage="career"]'); await page.click('#choose-endurance');
      await page.locator(`[data-endurance="${id}"] button`).click();
      assert.deepEqual(await page.evaluate(() => ({ laps: __leagueQA.race.laps, league: __leagueQA.race.league, id: __leagueQA.race.enduranceId })), { laps, league: 'endurance', id });
      await page.evaluate(() => __leagueQA.showGarage());
    }
    await page.click('[data-garage="career"]'); await page.click('#choose-stock');
    assert.ok(await page.locator('#stock-division').isVisible());
    assert.ok(await page.locator('.career-management').isVisible());
    await page.click('#back-race-choices'); await page.click('#choose-purist');
    assert.ok(await page.locator('#purist-division').isVisible());
    const offline = await context.newPage();
    offline.on('pageerror', error => errors.push(error.stack));
    await offline.setViewportSize({ width: 390, height: 844 });
    await offline.goto(pathToFileURL(path.resolve('dist/index.html')).href);
    await offline.waitForFunction(() => !document.getElementById('start-race').disabled, null, { timeout: 60000 });
    await offline.click('[data-garage="career"]');
    noVertical(await measure(offline, 'race-choices'));
    await offline.click('#choose-endurance');
    noVertical(await measure(offline, 'endurance-cards'));
    await offline.locator('[data-endurance="coast-12"] button').click();
    assert.ok(await offline.locator('#race-hud').isVisible());
    assert.ok((await offline.locator('#race-event').textContent()).includes('Coast Marathon'));
    assert.deepEqual(errors, []);
    fs.writeFileSync('artifacts/endurance-league-report.json', JSON.stringify({ passed: true, report, errors }, null, 2));
    console.log(JSON.stringify({ passed: true, viewports: report.length, launchedEvents: 3, offline: true, errors }, null, 2));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
