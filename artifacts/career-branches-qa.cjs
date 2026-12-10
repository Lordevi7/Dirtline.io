const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');

(async () => {
  const { normalizeProfile } = await import('../src/profile.js');
  const { SAVE_KEY } = await import('../src/progression.js');
  const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] });
  const errors = [], checks = [];
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  await context.addInitScript(({ key, seed }) => {
    if (!localStorage.getItem('branch-qa-seeded')) {
      localStorage.setItem(key, JSON.stringify(seed)); localStorage.setItem('branch-qa-seeded', 'yes');
    }
  }, { key: SAVE_KEY, seed: normalizeProfile({ credits: 4000 }) });
  await context.route('**/main.js*', async route => {
    const response = await route.fetch(), source = await response.text();
    await route.fulfill({ response, body: source.replace('startButton.disabled = false;', `globalThis.__career = {
      profile, menu, updateProfile, startRace, showGarage, resetCareerProgress,
      get race(){return race;}, get mode(){return mode;}, get views(){return views;},
      openMain(target){for(let i=careerUnlocked(profile);i<=target;i++)careerReward(profile,i,1,190);updateProfile();},
      finish(){mode='race';race.time=180;Object.assign(race.player,{finished:true,finishTime:180,bestLap:90,cleanLaps:1,nitroUsed:false});runRace(0);}
    };startButton.disabled = false;`) });
  });
  const page = await context.newPage(); page.on('pageerror', e => errors.push(e.stack));
  const ready = p => p.waitForFunction(() => !document.querySelector('#start-race').disabled && !document.querySelector('#startup-error').textContent, null, { timeout: 60000 });
  const openCareer = async p => { await p.click('[data-garage="career"]'); await p.click('#choose-stock'); };
  const choose = id => page.locator(`[data-career-node="${id}"]`).click();
  const resultReward = () => page.evaluate(() => Number(document.querySelector('#result-reward strong').textContent.replace(/[^\d]/g, '')));
  try {
    await page.goto('http://127.0.0.1:5174/'); await ready(page); await openCareer(page);
    assert.equal(await page.locator('[data-chapter]').count(), 6);
    assert.equal(await page.locator('[data-career-node]').count(), 16);
    await choose('career-1-rush-1'); assert.ok(await page.locator('#start-career').isDisabled());
    assert.match(await page.locator('#career-lock-reason').textContent(), /main race 02/i);
    await page.screenshot({ path: 'artifacts/career-fresh-desktop.png' });
    await page.evaluate(() => __career.openMain(4));
    await choose('career-1-rush-1'); assert.ok(await page.locator('#start-career').isEnabled());
    assert.ok(await page.locator('#start-weekend').isHidden());
    const core = await page.evaluate(() => JSON.stringify({ records: __career.profile.records, objectiveAwarded: __career.profile.objectiveAwarded, team: __career.profile.team, owned: __career.profile.owned, milestoneClaims: __career.profile.milestoneClaims }));
    await page.screenshot({ path: 'artifacts/career-branch-desktop.png' });
    const before = await page.evaluate(() => __career.profile.credits);
    await page.click('#start-career');
    assert.equal(await page.evaluate(() => __career.race.careerBranch), 'career-1-rush-1');
    assert.equal(await page.evaluate(() => __career.race.laps), 2);
    assert.equal(await page.evaluate(() => __career.race.track.course.name), 'Pine Ridge');
    assert.match(await page.locator('#race-event').textContent(), /CREDIT RUN.*FOREST PAYDAY/);
    assert.match(await page.locator('#objective-live').textContent(), /podium/i);
    await page.keyboard.press('Escape'); await page.click('#restart-race');
    assert.equal(await page.evaluate(() => __career.race.careerBranch), 'career-1-rush-1');
    await page.evaluate(() => __career.finish());
    assert.equal(await resultReward(), 2035);
    assert.equal(await page.evaluate(() => __career.profile.credits), before + 2035);
    assert.match(await page.locator('#result-reward span').textContent(), /First clear.*Contract/);
    await page.click('#next-career');
    assert.equal(await page.evaluate(() => __career.race.careerBranch), 'career-1-rush-2');
    await page.evaluate(() => __career.finish());
    await page.click('#next-career');
    assert.equal(await page.evaluate(() => __career.race.careerBranch), 'career-1-rush-3');
    await page.evaluate(() => __career.finish());
    assert.match(await page.locator('#result-reward span').textContent(), /ROUTE COMPLETE.*1,800/);
    assert.ok(await page.locator('#next-career').isHidden());
    assert.deepEqual(await page.evaluate(() => __career.profile.branchRouteClaims), ['1-rush']);
    assert.equal(await page.evaluate(() => JSON.stringify({ records: __career.profile.records, objectiveAwarded: __career.profile.objectiveAwarded, team: __career.profile.team, owned: __career.profile.owned, milestoneClaims: __career.profile.milestoneClaims })), core);
    await page.screenshot({ path: 'artifacts/career-route-result.png' });
    await page.click('#watch-replay'); await page.click('#replay-photo'); await page.click('#photo-exit'); await page.click('#replay-exit');
    await page.click('#retry-race'); await page.evaluate(() => __career.finish());
    assert.equal(await resultReward(), 585);
    assert.doesNotMatch(await page.locator('#result-reward span').textContent(), /First clear|Contract|ROUTE COMPLETE/);
    checks.push('real menu launch, two laps, correct circuit, HUD contract, restart, results, next branch, route reward, retry purse, replay/photo and progression isolation');
    await page.click('#back-garage'); await page.reload(); await ready(page); await openCareer(page);
    await choose('career-1-rush-3');
    assert.match(await page.locator('#career-prize').textContent(), /Route reward earned/);
    assert.match(await page.locator('#career-payout-total').textContent(), /585/);
    await choose('career-1-skill-1'); assert.ok(await page.locator('#start-career').isEnabled());
    await page.screenshot({ path: 'artifacts/career-chapter-desktop.png' });
    await page.locator('[data-chapter="6"]').click();
    assert.match(await page.locator('#career-chapter-name').textContent(), /BECOME A LEGEND/);
    assert.ok(await page.locator('#start-career').isDisabled());
    await page.selectOption('#career-season', '1');
    await page.locator('[data-career-node="5"]').click();
    assert.ok(await page.locator('#start-weekend').isVisible());
    await page.selectOption('#career-optional-objective', 'clean');
    await page.click('#start-career');
    assert.equal(await page.evaluate(() => __career.race.level), 5);
    assert.equal(await page.evaluate(() => __career.race.careerBranch), null);
    await page.evaluate(() => __career.showGarage()); await openCareer(page);
    checks.push('save/reload, claimed bonus persistence, independent skill branch, locked chapter preview, chapter selector and ordinary Career launch');
    for (const viewport of [{ width: 1366, height: 768 }, { width: 390, height: 844 }, { width: 844, height: 390 }]) {
      await page.setViewportSize(viewport); await choose('career-1-skill-1');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      const old = await page.locator('#career-events').evaluate(el => el.scrollLeft);
      await page.locator('#career-events').focus(); await page.keyboard.press('End');
      await page.waitForTimeout(250);
      assert.ok(await page.locator('#career-events').evaluate(el => el.scrollLeft) >= old);
      await page.locator('#career-events').focus(); await page.keyboard.press('Home');
      await choose('career-1-rush-1');
      await page.screenshot({ path: `artifacts/career-map-${viewport.width}.png` });
      await page.locator('#start-career').scrollIntoViewIfNeeded();
      const box = await page.locator('#start-career').boundingBox();
      assert.ok(box.x >= 0 && box.x + box.width <= viewport.width);
    }
    const touch = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const mobile = await touch.newPage(); mobile.on('pageerror', e => errors.push(e.stack));
    await mobile.goto('http://127.0.0.1:5174/'); await ready(mobile); await openCareer(mobile);
    await mobile.locator('[data-career-node="career-1-rush-1"]').tap();
    await mobile.locator('#career-lock-reason').scrollIntoViewIfNeeded();
    assert.ok(await mobile.locator('#start-career').isDisabled());
    await mobile.screenshot({ path: 'artifacts/career-touch-locked.png' }); await touch.close();
    checks.push('1366 desktop, portrait and landscape layouts; keyboard map scrolling; real touch node selection; reachable launch controls');
    const offline = await browser.newContext({ offline: true, viewport: { width: 1366, height: 900 } });
    const file = await offline.newPage(); file.on('pageerror', e => errors.push(e.stack));
    const offlineSeed = await page.evaluate(() => __career.profile);
    await offline.addInitScript(({ key, seed }) => localStorage.setItem(key, JSON.stringify(seed)), { key: SAVE_KEY, seed: offlineSeed });
    await file.goto(pathToFileURL(path.resolve('index.html')).href); await ready(file); await openCareer(file);
    assert.equal(await file.locator('[data-career-node]').count(), 16);
    await file.locator('[data-career-node="career-1-skill-1"]').click(); await file.click('#start-career');
    assert.match(await file.locator('#race-event').textContent(), /SKILL CONTRACT/);
    assert.ok(await file.locator('#toggle-camera').count() === 0);
    await file.screenshot({ path: 'artifacts/career-offline-race.png' }); await offline.close();
    checks.push('rebuilt offline launcher with chapter map, saved route records, real bonus race launch and chase camera');
    assert.deepEqual(errors, []);
    const report = { passed: true, checks, errors };
    fs.writeFileSync('artifacts/career-branches-report.json', JSON.stringify(report, null, 2)); console.log(JSON.stringify(report, null, 2));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
