const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');

(async () => {
  const { normalizeProfile, EVENTS } = await import('../src/profile.js');
  const { SAVE_KEY, RESET_KEY, SAVE_REVISION } = await import('../src/progression.js');
  const seed = normalizeProfile({ credits: 15000, owned: { handling: 2, aero: 2 }, equipped: { handling: 2, aero: 2 },
    contracts: { finish: 2 }, records: EVENTS.map((event, index) => index < 29 ? { rank: 1, time: 180, course: event.course, stars: 7 } : null) });
  const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] });
  const errors = [], checks = [];
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addInitScript(({ seed, SAVE_KEY, RESET_KEY, SAVE_REVISION }) => {
    if (!localStorage.getItem('expansion-test-seeded')) {
      localStorage.setItem(RESET_KEY, SAVE_REVISION); localStorage.setItem(SAVE_KEY, JSON.stringify(seed)); localStorage.setItem('expansion-test-seeded', 'yes');
    }
  }, { seed, SAVE_KEY, RESET_KEY, SAVE_REVISION });
  await context.route('**/main.js*', async route => {
    const response = await route.fetch(), source = await response.text(), marker = 'startButton.disabled = false;';
    assert.ok(source.includes(marker));
    await route.fulfill({ response, body: source.replace(marker, `globalThis.__expansionQA = { profile, updateProfile, get race() { return race; }, get mode() { return mode; }, get views() { return views; },
      get recording() { return recording; }, get replay() { return replay; }, get poses() { return captureViews(views); },
      finish() { race.cars.forEach((car, i) => Object.assign(car, { finishTime: race.time + i + 1, finished: true, lap: race.laps })); runRace(0); }
    }; ${marker}`) });
  });
  const page = await context.newPage(); page.on('pageerror', error => errors.push(error.stack));
  const ready = p => p.waitForFunction(() => !document.querySelector('#start-race').disabled, null, { timeout: 60000 });
  const saved = () => page.evaluate(() => JSON.parse(JSON.stringify(__expansionQA.profile)));
  const stock = async () => { await page.click('[data-garage="career"]'); await page.click('#choose-stock'); };
  const hub = async tab => { await page.click('[data-garage="upgrades"]'); await page.click('[data-open-hub="bodies"]'); await page.click(`[data-hub-tab="${tab}"]`); };
  try {
    await page.goto('http://127.0.0.1:5174/'); await ready(page);
    await stock(); assert.equal(await page.locator('#race-hub-title').textContent(), 'CAREER');
    assert.match(await page.locator('#choose-stock').textContent(), /CAREER/);
    await hub('bodies');
    for (const body of ['stock', 'fastback', 'coupe']) {
      await page.click(`[data-body="${body}"] [data-preview]`);
      assert.equal(await page.locator('#body-preview').evaluate(canvas => canvas.width > 0 && canvas.height > 0), true);
      await page.screenshot({ path: `artifacts/body-${body}-desktop.png` });
    }
    let before = await saved(); await page.click('[data-body="fastback"] [data-equip]');
    assert.equal((await saved()).credits, before.credits - 4500); assert.equal((await saved()).body, 'fastback');
    await page.click('[data-body="stock"] [data-equip]'); await page.click('[data-body="fastback"] [data-equip]');
    assert.equal((await saved()).credits, before.credits - 4500);
    await page.click('[data-hub-tab="milestones"]'); before = await saved();
    await page.click('[data-milestone="season-1"] button'); assert.equal((await saved()).credits, before.credits + 1000);
    assert.ok(await page.locator('[data-milestone="season-1"] button').isDisabled());
    await page.screenshot({ path: 'artifacts/milestones-desktop.png' });
    await page.click('[data-hub-tab="sponsors"]'); await page.click('[data-contract="finish"] button');
    assert.equal((await saved()).activeContract, 'finish');
    await page.screenshot({ path: 'artifacts/sponsors-desktop.png' }); await page.click('[data-hub-close]');
    await page.reload(); await ready(page); assert.equal((await saved()).body, 'fastback'); assert.equal((await saved()).activeContract, 'finish');
    await stock(); assert.equal(await page.locator('#career-level').textContent(), '30 / 60');
    await page.click('#start-career'); await page.waitForFunction(() => __expansionQA.mode === 'race', null, { timeout: 60000 });
    await page.keyboard.down('w'); await page.waitForFunction(() => __expansionQA.race.time > 5, null, { timeout: 60000 }); await page.keyboard.up('w');
    assert.equal(await page.evaluate(() => __expansionQA.race.player.driver.body), 'fastback');
    assert.ok(await page.evaluate(() => __expansionQA.recording.size > 20)); await page.evaluate(() => __expansionQA.finish());
    assert.equal((await saved()).activeContract, null); assert.equal((await saved()).contracts.finish, 3);
    assert.match(await page.locator('#result-extra').textContent(), /contract complete/); assert.match(await page.locator('#result-extra').textContent(), /milestone/);
    await page.screenshot({ path: 'artifacts/expansion-results-desktop.png' });
    const finished = await page.evaluate(() => ({ profile: JSON.stringify(__expansionQA.profile), time: __expansionQA.race.time, cars: JSON.stringify(__expansionQA.race.cars.map(c => [c.x,c.z,c.finishTime])), poses: __expansionQA.poses }));
    await page.click('#watch-replay'); await page.click('#replay-play');
    assert.equal(await page.evaluate(() => __expansionQA.mode), 'replay'); assert.ok(await page.locator('#overlay').isHidden());
    for (const camera of ['chase','orbit','overhead']) {
      await page.selectOption('#replay-camera', camera);
      await page.locator('#replay-seek').evaluate(input => { input.value = Number(input.max) * .4; input.dispatchEvent(new Event('input', { bubbles: true })); });
      assert.ok(await page.evaluate(() => __expansionQA.views[0].root.visible));
      assert.equal(await page.evaluate(() => __expansionQA.race.time), finished.time);
      await page.screenshot({ path: `artifacts/replay-${camera}-desktop.png` });
    }
    await page.selectOption('#replay-speed','2'); await page.click('#replay-restart'); await page.waitForTimeout(250); await page.click('#replay-play');
    assert.ok(await page.evaluate(() => __expansionQA.replay.time > __expansionQA.recording.start));
    await page.click('#replay-exit');
    assert.equal(await page.evaluate(() => JSON.stringify(__expansionQA.profile)), finished.profile);
    assert.equal(await page.evaluate(() => JSON.stringify(__expansionQA.race.cars.map(c=>[c.x,c.z,c.finishTime]))), finished.cars);
    assert.deepEqual(await page.evaluate(() => __expansionQA.poses), finished.poses);
    await page.click('#watch-replay'); await page.keyboard.press('Escape'); assert.equal(await page.evaluate(() => __expansionQA.mode), 'results');
    checks.push('Career rename, body previews/purchase/refit/reload, milestone claim, sponsor payout and replay isolation with three cameras');
    await page.click('#back-garage'); await hub('milestones'); await page.click('[data-milestone="season-3"] button');
    assert.ok((await saved()).ownedBodies.includes('coupe'));
    await page.click('[data-hub-tab="bodies"]'); await page.click('[data-body="coupe"] [data-equip]'); await page.click('[data-hub-close]');
    await stock(); const balance = (await saved()).credits;
    page.once('dialog', dialog => dialog.accept()); await page.click('#reset-career');
    assert.equal((await saved()).credits, balance); assert.ok((await saved()).ownedBodies.includes('coupe')); assert.ok((await saved()).claimedMilestones.includes('season-3'));
    assert.ok((await saved()).completedContracts.includes('finish'));
    checks.push('Season 3 body unlock and reset preserves bodies, milestone claims, contracts and credits');
    await page.click('#start-weekend'); await page.waitForFunction(() => __expansionQA.mode === 'race', null, { timeout: 60000 }); await page.evaluate(() => __expansionQA.finish());
    assert.ok(await page.locator('#watch-replay').isHidden()); assert.equal((await saved()).credits, balance); await page.click('#back-garage');
    const dimensions = [{width:390,height:844},{width:360,height:640},{width:844,height:390},{width:1440,height:900}];
    for (const viewport of dimensions) {
      await page.setViewportSize(viewport);
      for (const tab of ['bodies','milestones','sponsors']) {
        await hub(tab); await page.screenshot({ path: `artifacts/driver-${tab}-${viewport.width}.png` });
        const overflow = await page.locator('#driver-hub').evaluate(dialog => ({ client: dialog.clientWidth, scroll: dialog.scrollWidth, top: dialog.getBoundingClientRect().top, bottom: dialog.getBoundingClientRect().bottom }));
        assert.ok(overflow.scroll <= overflow.client + 1, `${tab} overflow at ${viewport.width}`); assert.ok(overflow.top >= 0 && overflow.bottom <= viewport.height + 1);
        const buttons = page.locator(`[data-hub-section="${tab}"] button`); await buttons.last().scrollIntoViewIfNeeded(); assert.ok(await buttons.last().isVisible());
        await page.click('[data-hub-close]');
      }
      await stock(); const start = await page.locator('#start-career').boundingBox(); assert.ok(start.y >= 0 && start.y + start.height <= viewport.height + 1);
    }
    checks.push('Qualifying excludes replay/rewards; all HQ tabs and Career launch fit desktop, phone and landscape');
    const offline = await browser.newContext({ offline: true, viewport: { width:390,height:844 } });
    const release = await offline.newPage(); release.on('pageerror',error=>errors.push(error.stack));
    await release.goto(pathToFileURL(path.resolve('index.html')).href); await ready(release);
    await release.click('[data-garage="upgrades"]'); await release.click('[data-open-hub="bodies"]');
    assert.equal(await release.locator('[data-body]').count(),4); await release.screenshot({path:'artifacts/driver-offline-mobile.png'}); await offline.close();
    checks.push('Offline root launcher includes body shop and Driver HQ');
    assert.deepEqual(errors,[]); fs.writeFileSync('artifacts/driver-expansion-report.json',JSON.stringify({passed:true,checks,errors},null,2)); console.log(JSON.stringify({passed:true,checks,errors},null,2));
  } catch(error) { console.error(JSON.stringify({checks,errors},null,2)); throw error; }
  finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
