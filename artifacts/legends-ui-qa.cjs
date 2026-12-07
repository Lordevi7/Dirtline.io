const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');

(async () => {
  const { normalizeProfile } = await import('../src/profile.js');
  const { SAVE_KEY, RESET_KEY, SAVE_REVISION } = await import('../src/progression.js');
  const parts = { handling: 2, engine: 2, acceleration: 2, aero: 2, turbo: 2, nitro: 2, supercharger: 2 };
  const seed = { ...normalizeProfile({ credits: 22000, owned: parts, equipped: parts }),
    engineType: 'electric', ownedEngines: ['inline', 'electric', 'v'],
    puristSetup: { engineType: 'electric', equipped: parts } };
  const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] });
  const report = { checks: [], layouts: [], errors: [] };
  try {
    const viewports = [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 320, height: 568 }, { width: 844, height: 390 }, { width: 568, height: 320 }];
    for (const viewport of viewports.filter(viewport => !process.argv[2] || String(viewport.width) === process.argv[2])) {
      const context = await browser.newContext({ viewport, deviceScaleFactor: 1, hasTouch: viewport.width < 900 });
      await context.addInitScript(({ seed, SAVE_KEY, RESET_KEY, SAVE_REVISION }) => {
        if (!sessionStorage.getItem('legends-seed')) {
          localStorage.setItem(RESET_KEY, SAVE_REVISION);
          localStorage.setItem(SAVE_KEY, JSON.stringify(seed));
          localStorage.setItem('dirtline.graphics.v1', 'low');
          sessionStorage.setItem('legends-seed', 'yes');
        }
      }, { seed, SAVE_KEY, RESET_KEY, SAVE_REVISION });
      await context.route('**/main.js*', async route => {
        const response = await route.fetch();
        const source = await response.text();
        await route.fulfill({ response, body: source.replace('startButton.disabled = false;',
          'globalThis.__legendsQA = {profile,updateProfile,startRace,runRace,showGarage,get race(){return race;},get mode(){return mode;}}; startButton.disabled = false;') });
      });
      const page = await context.newPage();
      page.on('pageerror', error => report.errors.push(error.stack));
      await page.goto('http://127.0.0.1:5193/');
      await page.waitForFunction(() => window.__legendsQA && !document.querySelector('#start-race').disabled, null, { timeout: 60000 });
      const migrated = await page.evaluate(() => ({ engine: __legendsQA.profile.engineType, owned: __legendsQA.profile.ownedEngines, backup: __legendsQA.profile.puristSetup.engineType, credits: __legendsQA.profile.credits }));
      assert.deepEqual(migrated, { engine: 'inline', owned: ['inline', 'v'], backup: 'inline', credits: 22000 });
      const size = `${viewport.width}x${viewport.height}`;
      const screenshot = name => page.screenshot({ path: `artifacts/legends-${name}-${size}.png` });
      async function layout(name) {
        const metrics = await page.evaluate(() => {
          const nav = document.querySelector('.garage-nav').getBoundingClientRect();
          const panel = document.querySelector('#garage-panel').getBoundingClientRect();
          const nodes = [...document.querySelectorAll('.garage-nav button')].map(node => {
            const r = node.getBoundingClientRect();
            return { x: r.x, right: r.right, bottom: r.bottom, width: r.width, text: node.textContent };
          });
          const header = [...document.querySelectorAll('.header-options button')].map(node => { const r = node.getBoundingClientRect(); return { left: r.left, right: r.right }; });
          return { pageWidth: document.documentElement.scrollWidth, width: innerWidth, header, navTop: nav.top, panelBottom: panel.bottom,
            panelTop: panel.top, panelWidth: panel.width, nodes };
        });
        assert.ok(metrics.pageWidth <= viewport.width + 1, `page overflows at ${size}: ${name}`);
        assert.ok(metrics.panelBottom <= metrics.navTop - 4, `navigation overlaps ${name} at ${size}`);
        assert.ok(metrics.nodes.every(n => n.x >= 0 && n.right <= viewport.width + 1 && n.width >= 40 && n.bottom <= viewport.height + 1));
        assert.ok(metrics.header.every(n => n.left >= 0 && n.right <= viewport.width + 1), `header clips at ${size}`);
        report.layouts.push({ size, name, ...metrics });
      }
      async function reachable(selector) {
        const reachable = await page.locator(selector).evaluate(node => {
          const rect = node.getBoundingClientRect();
          const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
          return hit && (hit === node || node.contains(hit));
        });
        assert.ok(reachable, `${selector} is clipped or blocked at ${size}`);
      }
      await layout('quick'); await reachable('#start-race'); await screenshot('garage');
      await page.click('[data-garage="engines"]');
      assert.equal(await page.locator('.powertrain-card').count(), 5);
      assert.ok(!/electric|overdrive/i.test(await page.locator('#engines-pane').textContent()));
      await layout('engines'); await screenshot('engines');
      await page.click('[data-garage="upgrades"]');
      await layout('upgrades'); await screenshot('upgrades');
      if (viewport.width === 1440 || viewport.width === 390) {
        await page.click('[data-open-workshop]'); await screenshot('workshop');
        await page.selectOption('#garage-lighting', 'ice');
        await page.locator('[data-experience-close]').click();
        await page.click('#open-body-shop'); await screenshot('bodies');
        assert.equal(await page.locator('#body-cards .driver-card').count(), 4);
        await page.click('[data-hub-close]');
        await page.click('#daily-open'); await screenshot('daily');
        await page.locator('#daily-dialog [data-close-dialog]').first().click();
      }
      await page.click('#settings-open'); await screenshot('settings');
      await page.locator('#settings-dialog [data-close-dialog]').first().click();
      await page.click('[data-garage="career"]');
      await layout('leagues'); await screenshot('leagues');
      await page.locator('#choose-stock').click();
      await layout('career'); await reachable('#start-career'); await screenshot('career');
      await page.locator('.career-card:not(:disabled)').first().scrollIntoViewIfNeeded();
      await reachable('.career-card:not(:disabled)');
      await page.locator('#stock-division .career-content').evaluate(node => node.scrollTop = 0);
      await page.locator('[data-open-career="rivals"]').click(); await screenshot('rivals');
      if (viewport.width === 1440 || viewport.width === 390) {
        for (const tab of ['team', 'sponsors', 'milestones']) {
          await page.locator(`[data-career-tab="${tab}"]`).click(); await screenshot(tab);
        }
      }
      await page.locator('[data-career-close]').click();
      await page.click('#back-race-choices'); await page.locator('#choose-endurance').click();
      await layout('endurance'); await screenshot('endurance');
      await page.click('#multiplayer-open');
      assert.ok(await page.locator('#invite-friend').isVisible());
      assert.ok(await page.locator('#join-friend').isVisible());
      await screenshot('multiplayer');
      await page.click('#join-friend'); await screenshot('join');
      await page.click('#multiplayer-close');
      await page.locator('.guide-open').click();
      assert.ok(await page.locator('#driving-guide').isVisible()); await screenshot('guide');
      await page.click('[data-guide-close]');
      if (viewport.width === 1440) {
        await page.evaluate(() => __legendsQA.startRace(0));
        await page.waitForFunction(() => __legendsQA.mode === 'race', null, { timeout: 30000 });
        await page.keyboard.down('KeyW'); await page.waitForTimeout(1800); await page.keyboard.up('KeyW');
        await screenshot('race');
        await page.click('#pause-race'); await screenshot('pause');
        await page.locator('#pause-panel [data-driving-guide]').click();
        await page.keyboard.press('Escape');
        assert.equal(await page.evaluate(() => __legendsQA.mode), 'paused', 'closing the guide preserves the pause');
        assert.ok(await page.locator('#driving-guide').isHidden());
        await page.click('#resume-race');
        await page.evaluate(() => {
          const q = __legendsQA, r = q.race; r.time = 200;
          for (const [i, car] of r.cars.entries()) Object.assign(car, { finished: true, lap: r.laps, finishTime: 200 + i, bestLap: 65 });
          q.runRace(0);
        });
        await screenshot('results');
        assert.match(await page.locator('#result-extra').textContent(), /PERSONAL BEST/);
        await page.click('#watch-replay'); await screenshot('replay');
        await page.click('#replay-photo'); await screenshot('photo');
        await page.click('#photo-exit'); await page.click('#replay-exit');
        assert.equal(await page.evaluate(() => __legendsQA.mode), 'results');
      }
      await context.close();
    }
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    page.on('pageerror', error => report.errors.push(error.stack));
    await page.goto(pathToFileURL(path.resolve('dist/index.html')).href);
    await page.waitForFunction(() => !document.querySelector('#start-race').disabled, null, { timeout: 60000 });
    await page.click('[data-garage="engines"]');
    assert.equal(await page.locator('.powertrain-card').count(), 5);
    await page.screenshot({ path: 'artifacts/legends-offline.png' });
    await context.close();
    assert.deepEqual(report.errors, []);
    report.checks.push('Five combustion engines; EV saves and Purist backups migrate to Inline without changing credits.',
      'Garage, engine shop, upgrades, settings, divisions, Career, rivals, Endurance and multiplayer menus work at five sizes.',
      'Bottom navigation and menu panels do not overlap; no document overflow.',
      'Solo race, pause/resume, personal-best results and driving guide work.', 'Offline build starts and shows exactly five engines.');
    const reportFile = process.argv[2] ? `artifacts/legends-ui-report-${process.argv[2]}.json` : 'artifacts/legends-ui-report.json';
    fs.writeFileSync(reportFile, JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ checks: report.checks, layouts: report.layouts.length, errors: report.errors }, null, 2));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
