const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');

const previousRevision = 'fresh-20261205';
const oldSaveKey = `driftline.io.${previousRevision}.profile`;
const saveRevision = 'fresh-20261206';
const saveKey = `driftline.io.${saveRevision}.profile`;
const oldProfile = { credits: 54321, racesCompleted: 55, engineType: 'w', ownedEngines: ['inline', 'w'],
  palette: 6, number: '99', ownedTyres: ['medium', 'soft', 'hard', 'wet'], tyre: 'rally',
  unlockedPaints: [6, 7, 8], unlockedTyres: ['rally', 'endurance'],
  owned: { handling: 7, engine: 7, acceleration: 7, aero: 7, turbo: 7, nitro: 7, supercharger: 7 },
  equipped: { handling: 7, engine: 7, acceleration: 7, aero: 7, turbo: 7, nitro: 7, supercharger: 7 },
  records: [{ rank: 1, time: 200, course: 0, stars: 7 }], careerPoints: [100], challengeCompleted: [true],
  championshipResults: [[0, 1, 2, 3, 4, 5]],
  dailyRewards: { startDay: 20000, lastSeenDay: 20004, claimedDays: [20000, 20004] } };

function seedAndSlowFrames({ oldProfile, previousRevision }) {
  if (!sessionStorage.getItem('qa-reset-seeded')) {
    localStorage.setItem(`driftline.io.${previousRevision}.profile`, JSON.stringify(oldProfile));
    localStorage.setItem(`driftline.io.${previousRevision}.reset`, previousRevision);
    localStorage.setItem('dirtline.graphics.v1', 'high');
    localStorage.setItem('dirtline.sound', 'off');
    localStorage.setItem('unrelated-app', 'keep');
    sessionStorage.setItem('driftline.session', 'old');
    sessionStorage.setItem('qa-reset-seeded', 'yes');
    if (location.protocol !== 'file:') document.cookie = 'dirtline.progress=old; Path=/';
  }
  const nativeFrame = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (callback) => nativeFrame(() => setTimeout(() => callback(performance.now()), 45));
}

function assertFresh(profile) {
  assert.equal(profile.credits, 0);
  assert.equal(profile.engineType, 'inline');
  assert.deepEqual(profile.ownedEngines, ['inline']);
  assert.deepEqual(profile.ownedTyres, ['medium']);
  assert.equal(profile.tyre, 'medium');
  assert.equal(profile.palette, 0); assert.equal(profile.number, '27');
  assert.equal(profile.racesCompleted, 0);
  for (const key of ['owned', 'equipped']) assert.ok(Object.values(profile[key]).every((value) => value === 0));
  assert.ok(profile.records.every((value) => value === null));
  assert.ok(profile.championshipResults.every((value) => value === null));
  for (const key of ['careerPoints', 'championshipPoints']) assert.ok(profile[key].every((value) => value === 0));
  assert.ok(profile.challengeCompleted.every((value) => value === false));
  assert.deepEqual(profile.unlockedPaints, []); assert.deepEqual(profile.unlockedTyres, []);
  assert.deepEqual(profile.dailyRewards.claimedDays, []);
  assert.equal(profile.dailyRewards.startDay, profile.dailyRewards.lastSeenDay);
}

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] });
  const context = await browser.newContext({ viewport: { width: 960, height: 640 }, deviceScaleFactor: 2 });
  const errors = [], checks = [], qualityCases = [];
  await context.addInitScript(seedAndSlowFrames, { oldProfile, previousRevision });
  // Only signalling/transport is in memory; the real sessions, HUD and renderer run.
  await context.route('**/peerjs.min.js', (route) => route.fulfill({ contentType: 'application/javascript', body: '' }));
  await context.route('**/__qa/fake-peers.js', (route) => route.fulfill({ contentType: 'application/javascript',
    body: fs.readFileSync('test/helpers/fake-peers.js', 'utf8') }));
  await context.route('**/multiplayer-session.js*', async (route) => {
    const response = await route.fetch();
    const source = await response.text();
    assert.ok(source.includes('}, { now });'));
    await route.fulfill({ response, body: source.replace('}, { now });', '}, { now, relayFactory: null });') });
  });
  await context.route('**/main.js*', async (route) => {
    const response = await route.fetch();
    const source = await response.text();
    const marker = 'startButton.disabled = false;';
    assert.ok(source.includes(marker));
    const prelude = `import { fakePeerNetwork as qaFakeNetwork } from '/__qa/fake-peers.js';
      import { createMultiplayerSession as qaCreateSession } from '/multiplayer-session.js';
      const qaNetwork = qaFakeNetwork(); globalThis.Peer = qaNetwork.Peer;\n`;
    const hook = `
      let qaRemote = null;
      const qaRemoteSession = () => qaCreateSession(qaNetwork.Peer, { tracks,
        readInput: () => ({ throttle: 0, reverse: 0, steer: 0, brake: 0 }) });
      setInterval(() => {
        if (qaRemote) { const at = performance.now(); qaRemote.tick(.02, at); qaRemote.render(at); }
        qaNetwork.flush();
      }, 20);
      globalThis.__mpGraphicsQA = { profile, renderer,
        get race() { return race; }, get session() { return multiplayer.session; },
        get remote() { return qaRemote; }, get quality() { return graphicsQuality; },
        expectedScale() { return graphicsScale(graphicsQuality, window.devicePixelRatio, software, true); },
        reduceScale() { raceScale = .36; },
        remoteJoin() { qaRemote = qaRemoteSession(); qaRemote.join(multiplayer.session.room.roomCode); qaNetwork.flush(); },
        remoteHost() { qaRemote = qaRemoteSession(); qaRemote.host(); qaNetwork.flush(); return qaRemote.room.roomCode; },
        closeRemote() { qaRemote?.leave(); qaRemote = null; qaNetwork.flush(); },
        finishRound() {
          const host = multiplayer.session.role === 'host' ? multiplayer.session : qaRemote;
          host.race.results.length = 0;
          for (const [index, car] of host.race.cars.entries()) {
            car.finished = true; car.finishTime = host.race.time + index * .01; car.finishRank = index + 1;
            host.race.results.push({ slot: car.driver.slot, name: car.driver.name, status: 'finished', rank: car.finishRank, time: car.finishTime });
          }
        }
      };
      ${marker}`;
    await route.fulfill({ response, body: prelude + source.replace(marker, hook) });
  });
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.stack));
  const ready = () => page.waitForFunction(() => window.__mpGraphicsQA && !document.querySelector('#start-race').disabled,
    null, { timeout: 60000 });
  const sample = () => page.evaluate(() => ({ quality: __mpGraphicsQA.quality,
    pixelRatio: __mpGraphicsQA.renderer.getPixelRatio(), expected: __mpGraphicsQA.expectedScale(),
    width: document.querySelector('#scene').width, height: document.querySelector('#scene').height,
    time: __mpGraphicsQA.race.time, phase: __mpGraphicsQA.session.phase, role: __mpGraphicsQA.session.role,
    drivers: __mpGraphicsQA.race.cars.length }));
  const observe = async (label) => {
    await page.waitForFunction(() => __mpGraphicsQA.session.phase === 'racing' && __mpGraphicsQA.race.time > .1,
      null, { timeout: 60000 });
    await page.evaluate(() => __mpGraphicsQA.session.setActive(true));
    await page.keyboard.down('KeyW');
    const samples = [await sample()];
    for (let index = 0; index < 7; index++) { await page.waitForTimeout(1000); samples.push(await sample()); }
    await page.keyboard.up('KeyW');
    assert.ok(samples.at(-1).time > samples[0].time + 5, `${label} did not run beyond five seconds`);
    assert.ok(samples.every((item) => item.drivers === 2 && item.phase === 'racing'));
    assert.ok(samples.every((item) => item.pixelRatio === item.expected && item.pixelRatio === samples[0].pixelRatio
      && item.width === samples[0].width && item.height === samples[0].height), `${label} lost resolution`);
    qualityCases.push({ label, stable: true, samples });
  };
  try {
    await page.goto('http://127.0.0.1:5174/'); await ready();
    assertFresh(await page.evaluate(() => __mpGraphicsQA.profile));
    assert.equal(await page.locator('#wallet').textContent(), '0 DC');
    assert.equal(await page.evaluate((key) => localStorage.getItem(key), oldSaveKey), null);
    assert.equal(await page.evaluate(() => sessionStorage.getItem('driftline.session')), null);
    assert.equal(await page.evaluate(() => localStorage.getItem('dirtline.graphics.v1')), 'high');
    assert.equal(await page.evaluate(() => localStorage.getItem('dirtline.sound')), 'off');
    assert.equal(await page.evaluate(() => localStorage.getItem('unrelated-app')), 'keep');
    assert.ok(!await page.evaluate(() => document.cookie.includes('dirtline.progress=')));
    checks.push('previous-release credits, purchases, upgrades, Career and daily progress reset; graphics/sound preserved');

    await page.click('#daily-open'); await page.click('#daily-claim'); await page.keyboard.press('Escape');
    await page.click('[data-garage="upgrades"]'); await page.selectOption('#tyre-compound', 'soft');
    await page.click('#buy-tyres');
    await page.locator('.part').filter({ has: page.locator('#part-handling') }).locator('.part-actions button').click();
    assert.equal(await page.locator('#wallet').textContent(), '120 DC');
    await page.reload(); await ready();
    assert.equal(await page.locator('#wallet').textContent(), '120 DC');
    assert.deepEqual(await page.evaluate(() => __mpGraphicsQA.profile.ownedTyres), ['medium', 'soft']);
    assert.equal(await page.evaluate(() => __mpGraphicsQA.profile.owned.handling), 1);
    checks.push('reset runs once; newly claimed credits, bought tyres and upgrades persist after reload');

    await page.evaluate(() => __mpGraphicsQA.reduceScale());
    await page.click('#multiplayer-open'); await page.click('#invite-friend');
    await page.waitForFunction(() => __mpGraphicsQA.session.phase === 'lobby');
    await page.evaluate(() => __mpGraphicsQA.remoteJoin());
    await page.waitForFunction(() => document.querySelector('#lobby-count').textContent === '2 / 10');
    await page.click('#lobby-start');
    await page.click('.mp-course[data-course="0"]');
    await observe('High multiplayer host');

    await page.evaluate(() => __mpGraphicsQA.finishRound());
    await page.waitForFunction(() => __mpGraphicsQA.session.phase === 'ended');
    await page.evaluate(() => __mpGraphicsQA.reduceScale());
    await page.click('#mp-redo'); await page.click('.mp-course[data-course="0"]');
    await observe('High multiplayer rematch');
    await page.click('#mp-race-exit'); await page.evaluate(() => __mpGraphicsQA.closeRemote());

    await page.evaluate(() => __mpGraphicsQA.reduceScale());
    const code = await page.evaluate(() => __mpGraphicsQA.remoteHost());
    await page.click('#multiplayer-open'); await page.click('#join-friend');
    await page.fill('#join-room-code', code); await page.click('#join-room-form button');
    await page.waitForFunction(() => __mpGraphicsQA.session.phase === 'lobby');
    await page.evaluate(() => { __mpGraphicsQA.remote.beginVoting(); __mpGraphicsQA.remote.vote(0); });
    await page.waitForFunction(() => __mpGraphicsQA.session.phase === 'voting');
    await page.click('.mp-course[data-course="0"]');
    await observe('High multiplayer joining player');
    await page.click('#mp-race-exit'); await page.evaluate(() => __mpGraphicsQA.closeRemote());

    const offlineContext = await browser.newContext({ offline: true, viewport: { width: 960, height: 640 } });
    await offlineContext.addInitScript(seedAndSlowFrames, { oldProfile, previousRevision });
    const offline = await offlineContext.newPage();
    offline.on('pageerror', (error) => errors.push(error.stack));
    await offline.goto(pathToFileURL(path.resolve('dist/index.html')).href);
    await offline.waitForFunction(() => !document.querySelector('#start-race').disabled,
      null, { timeout: 60000 });
    assertFresh(await offline.evaluate((key) => JSON.parse(localStorage.getItem(key)), saveKey));
    assert.equal(await offline.locator('#wallet').textContent(), '0 DC');
    assert.equal(await offline.evaluate(() => localStorage.getItem('dirtline.graphics.v1')), 'high');
    assert.equal(await offline.evaluate(() => localStorage.getItem('dirtline.sound')), 'off');
    await offline.click('#daily-open'); await offline.click('#daily-claim'); await offline.keyboard.press('Escape');
    await offline.reload();
    await offline.waitForFunction(() => !document.querySelector('#start-race').disabled,
      null, { timeout: 60000 });
    assert.equal(await offline.locator('#wallet').textContent(), '600 DC');
    await offlineContext.close();
    checks.push('rebuilt offline game resets old progress once and preserves new progress and preferences');
    assert.deepEqual(errors, []);
    const report = { passed: true, transport: 'in-memory signalling; production multiplayer session and rendering',
      slowFrameDelayMs: 45, checks, qualityCases, errors };
    fs.writeFileSync('artifacts/multiplayer-graphics-reset-report.json', JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ ...report, qualityCases: qualityCases.map(({ label, stable, samples }) =>
      ({ label, stable, start: samples[0], end: samples.at(-1) })) }, null, 2));
  } catch (error) {
    console.error(JSON.stringify({ checks, qualityCases, errors }, null, 2));
    await page.screenshot({ path: 'artifacts/multiplayer-graphics-reset-failure.png' }).catch(() => {});
    throw error;
  } finally { await browser.close(); }
})().catch((error) => { console.error(error); process.exitCode = 1; });
