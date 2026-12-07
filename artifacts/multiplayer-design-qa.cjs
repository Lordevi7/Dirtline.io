// Browser integration check. QA hooks are injected into dev responses only;
// no debug/teleport hooks are included in the shipped game.
const assert = require('node:assert/strict');
const { chromium } = require('C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');
const fs = require('node:fs');

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] });
  const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1366, height: 768 } });
  const errors = [], report = [];
  try {
    await context.route('**/main.js*', async (route) => {
      const response = await route.fetch();
      const source = await response.text();
      assert.ok(source.includes('startButton.disabled = false;'));
      await route.fulfill({ response, body: source.replace('startButton.disabled = false;', 'globalThis.__raceQA = { get race() { return race; }, get session() { return multiplayer.session; }, renderer, camera, views, chase }; startButton.disabled = false;') });
    });
    await context.addInitScript(() => {
      const original = requestAnimationFrame;
      window.__qaRaf = original;
      window.requestAnimationFrame = (fn) => original((time) => {
        if (window.__qaSuspendRaf) window.__qaPendingFrame = fn; else fn(time);
      });
    });
    async function open() {
      const page = await context.newPage(); page.on('pageerror', (error) => { errors.push(error.stack); console.error('BROWSER', error.message); });
      const screenshot = page.screenshot.bind(page);
      page.screenshot = (options) => screenshot({ ...options, path: options.path.replace('artifacts/multiplayer-', 'artifacts/design-live-') });
      await page.goto('http://127.0.0.1:5173/');
      try { await page.waitForFunction(() => window.__raceQA && !document.getElementById('start-race').disabled); }
      catch (error) { console.error('BOOT', await page.evaluate(() => ({ hook: Boolean(window.__raceQA), startup: document.getElementById('startup-error')?.textContent, modules: [...document.scripts].map((script) => script.src) }))); throw error; }
      await page.click('#multiplayer-open'); return page;
    }
    const host = await open(); await host.click('#invite-friend');
    await host.waitForFunction(() => /^[A-HJ-NP-Z2-9]{5}$/.test(document.getElementById('room-code').textContent));
    const code = await host.locator('#room-code').textContent();
    const client = await open(); await client.click('#join-friend'); await client.fill('#join-room-code', code.toLowerCase());
    assert.equal(await client.locator('#join-room-code').inputValue(), code);
    const input = await client.locator('#join-room-code').evaluate((e) => ({ width: e.clientWidth, font: parseInt(getComputedStyle(e).fontSize), scroll: e.scrollWidth }));
    assert.ok(input.width >= 300 && input.font >= 32); assert.ok(input.scroll <= input.width + 2);
    await client.screenshot({ path: 'artifacts/multiplayer-join.png' });
    await client.click('#join-room-form button'); await host.waitForFunction(() => document.getElementById('lobby-count').textContent === '2 / 10');
    await host.click('#lobby-start'); await client.waitForFunction(() => window.__raceQA.session.phase === 'voting');
    await host.click('.mp-course[data-course="0"]'); await client.click('.mp-course[data-course="0"]');
    await host.waitForFunction(() => document.querySelector('.mp-course[data-course="0"] .mp-votes').textContent === '2 votes');
    assert.equal(await host.locator('.mp-course').count(), 7);
    await client.screenshot({ path: 'artifacts/multiplayer-voting.png' });
    await host.waitForFunction(() => window.__raceQA.session.phase === 'racing', { timeout: 25000 });
    await client.waitForFunction(() => window.__raceQA.session.phase === 'racing', { timeout: 25000 });
    const grid = await host.evaluate(() => window.__raceQA.race.cars.map((car) => ({ name: car.driver.name, progress: car.progress, lane: car.point.lane, engine: car.tune.powertrain.id })));
    assert.ok(grid.every((car) => car.engine === 'v')); assert.ok(grid[0].lane < 0 && grid[1].lane > 0);
    await host.screenshot({ path: 'artifacts/multiplayer-grid.png' });
    await host.waitForFunction(() => window.__raceQA.race.countdown <= 0);
    // Exercise both the actual keyboard handler and the on-screen controls,
    // over the real PeerJS/WebRTC connection and authoritative simulation.
    await client.bringToFront(); await client.evaluate(() => window.__raceQA.session.setActive(true));
    await client.keyboard.press('g');
    await host.waitForFunction(() => window.__raceQA.race.cars[1].power.manual);
    await client.waitForFunction(() => document.getElementById('transmission-mode').textContent === 'MANUAL');
    await client.keyboard.press('e');
    await host.waitForFunction(() => window.__raceQA.race.cars[1].power.gear === 2);
    await client.waitForFunction(() => window.__raceQA.race.player.power.gear === 2);
    await client.waitForTimeout(600);
    assert.equal(await host.evaluate(() => window.__raceQA.race.cars[1].power.gear), 2, 'a repeated shift packet must not shift again');
    await client.screenshot({ path: 'artifacts/multiplayer-manual.png' });
    await client.click('#shift-down');
    await host.waitForFunction(() => window.__raceQA.race.cars[1].power.gear === 1);
    await client.keyboard.down('Shift');
    await host.waitForFunction(() => window.__raceQA.race.cars[1].power.coupling < .23);
    await client.waitForFunction(() => window.__raceQA.race.player.power.coupling < .23);
    await client.keyboard.up('Shift');
    await client.click('#toggle-transmission');
    await host.waitForFunction(() => !window.__raceQA.race.cars[1].power.manual);
    await host.bringToFront(); await host.evaluate(() => window.__raceQA.session.setActive(true));
    await host.keyboard.press('g');
    await host.waitForFunction(() => window.__raceQA.race.player.power.manual);
    await client.waitForFunction(() => window.__raceQA.race.cars[0].power.manual);
    await host.keyboard.press('e');
    await host.waitForFunction(() => window.__raceQA.race.player.power.gear === 2);
    await host.waitForTimeout(300);
    await host.keyboard.press('q');
    await host.waitForFunction(() => window.__raceQA.race.player.power.gear === 1);
    await host.keyboard.press('g');
    await host.waitForFunction(() => !window.__raceQA.race.player.power.manual);
    const framing = await client.evaluate(() => {
      const { race, camera, views, chase } = window.__raceQA, car = race.player;
      const saved = { vx: car.vx, vz: car.vz, boosting: car.boosting }, pose = views[car.index].root.position;
      for (let frame = 0; frame < 90; frame++) chase(1 / 60);
      const distance = [], fov = [];
      for (let frame = 0; frame < 100; frame++) {
        car.boosting = frame % 2 === 0; car.vx = frame % 2 ? 60 : 2; car.vz = 0; chase(1 / 60);
        distance.push(camera.position.distanceTo(pose)); fov.push(camera.fov);
      }
      Object.assign(car, saved);
      return { distanceRange: Math.max(...distance) - Math.min(...distance), fovs: [...new Set(fov)] };
    });
    assert.ok(framing.distanceRange < .001); assert.equal(framing.fovs.length, 1);
    report.push({ check: 'host and client manual gears, deduplicated shifts, clutch replication, button controls, steady camera', framing });
    await host.evaluate(() => window.__raceQA.session.setActive(true));
    await host.keyboard.down('w');
    await host.waitForFunction(() => window.__raceQA.race.player.speed > 9);
    const before = await host.evaluate(() => ({ time: window.__raceQA.race.time, speed: window.__raceQA.race.player.speed }));
    // Suspend host rendering exactly as a background browser tab would, and blur.
    await host.evaluate(() => { window.__qaSuspendRaf = true; window.dispatchEvent(new Event('blur')); });
    await client.waitForFunction((time) => window.__raceQA.race.time > time + 1.6, before.time, { timeout: 12000 });
    const hidden = await host.evaluate(() => ({ time: window.__raceQA.race.time, speed: window.__raceQA.race.player.speed, phase: window.__raceQA.session.phase }));
    assert.equal(hidden.phase, 'racing'); assert.ok(hidden.time > before.time + 1.5); assert.ok(hidden.speed < before.speed);
    await host.evaluate(() => { window.__qaSuspendRaf = false; const fn = window.__qaPendingFrame; window.__qaPendingFrame = null; if (fn) window.__qaRaf(fn); window.dispatchEvent(new Event('focus')); });
    await host.keyboard.up('w'); await host.screenshot({ path: 'artifacts/multiplayer-race.png' });
    report.push({ check: 'real PeerJS lobby, voting, host background simulation, braking', input, grid, before, hidden });
    // Cross all four boundaries through the actual authoritative lap counter.
    for (let lap = 1; lap <= 4; lap++) {
      await host.evaluate((lap) => {
        const race = window.__raceQA.race, car = race.player;
        const point = race.track.sample(race.track.length - 0.08, -2.95);
        Object.assign(car, { point, x: point.x, z: point.z, yaw: Math.atan2(-point.tx, -point.tz), vx: point.tx * 18, vz: point.tz * 18,
          speed: 18, progress: race.track.length * lap - 0.08, furthest: race.track.length * lap - 0.08, started: true });
      }, lap);
      await host.waitForFunction((lap) => window.__raceQA.race.player.lap === lap, lap);
      assert.equal(await host.evaluate(() => window.__raceQA.race.player.finished), lap === 4);
    }
    await client.waitForFunction(() => window.__raceQA.race.cars[0].finished);
    assert.equal(await host.evaluate(() => window.__raceQA.session.phase), 'racing');
    assert.equal(await host.locator('#mp-redo').isVisible(), false);
    const finishTime = await host.evaluate(() => window.__raceQA.race.player.finishTime);
    assert.equal(await client.evaluate(() => window.__raceQA.race.cars[0].finishTime), finishTime);
    await client.screenshot({ path: 'artifacts/multiplayer-live-finish.png' });
    await host.evaluate(() => {
      const race = window.__raceQA.race, car = race.cars[1], point = race.track.sample(race.track.length - 0.08, 2.95);
      Object.assign(car, { point, x: point.x, z: point.z, yaw: Math.atan2(-point.tx, -point.tz), vx: point.tx * 18, vz: point.tz * 18, speed: 18,
        progress: race.track.length * 4 - 0.08, furthest: race.track.length * 4 - 0.08, lap: 3, started: true });
    });
    await client.waitForFunction(() => window.__raceQA.session.phase === 'ended');
    await client.waitForFunction(() => !document.getElementById('mp-redo').hidden);
    await client.screenshot({ path: 'artifacts/multiplayer-results.png' });
    await client.click('#mp-redo'); await host.waitForFunction(() => window.__raceQA.session.phase === 'voting');
    assert.equal(await host.evaluate(() => window.__raceQA.session.room.roomCode), code);
    await host.waitForFunction(() => window.__raceQA.session.phase === 'racing', { timeout: 22000 });
    await client.waitForFunction(() => window.__raceQA.session.phase === 'racing');
    assert.ok(await host.evaluate(() => window.__raceQA.race.cars.every((car) => !car.finished && car.finishTime === null)));
    // Browser offline event removes the client and gives the host the 1v1 win.
    await client.evaluate(() => window.dispatchEvent(new Event('offline')));
    await host.waitForFunction(() => window.__raceQA.session.phase === 'ended');
    await client.waitForFunction(() => window.__raceQA.session.phase === 'lost');
    assert.ok((await client.locator('#mp-lost-copy').textContent()).startsWith('Connection Lost: Unstable or disconnected internet.'));
    assert.equal(await host.evaluate(() => window.__raceQA.race.player.finishRank), 1);
    assert.ok(await host.evaluate(() => window.__raceQA.race.cars[1].disconnected));
    await client.screenshot({ path: 'artifacts/multiplayer-connection-lost.png' });
    report.push({ check: 'four laps, exact times, live finish, redo same room, offline elimination/auto win', finishTime, code });
    assert.deepEqual(errors, []);
    fs.writeFileSync('artifacts/design-live-report.json', JSON.stringify({ passed: true, report, errors }, null, 2));
    console.log(JSON.stringify({ passed: true, report, errors }));
  } finally { await browser.close(); }
})().catch((error) => { console.error(error); process.exitCode = 1; });
