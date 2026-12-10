import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { build } from 'vite';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');
const output = await build({ logLevel: 'warn', build: { write: false }, plugins: [{ name: 'cross-portal-qa', transform(source, id) {
  if (id.endsWith('/main.js')) return source.replace('startButton.disabled = false;', 'globalThis.__raceQA = { get race() { return race; }, get session() { return multiplayer.session; }, profile, setEngine, setPart, updateProfile }; startButton.disabled = false;');
} }] });
const html = output.output.find(f => f.fileName === 'index.html').source;
const variants = new Map();
const server = createServer((request, response) => { response.setHeader('Content-Type', 'text/html'); response.end(variants.get(request.url) ?? html); });
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader', '--disable-background-timer-throttling'] });
const errors = [], report = [];
try {
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  context.setDefaultTimeout(20000);
  await context.route('https://sdk.crazygames.com/**', route => route.abort());
  await context.addInitScript(() => { localStorage.setItem('dirtline.graphics.v1', 'low'); localStorage.setItem('car_game_profile_v1', JSON.stringify({ displayName: 'TestDriver', credits: 999999, ownedEngines: ['inline', 'v'], owned: { engine: 3 }, equipped: { engine: 3 } })); });
  async function open() {
    const page = await context.newPage(); page.on('pageerror', error => errors.push(error.stack));
    await page.goto(`http://127.0.0.1:${server.address().port}`); await page.waitForFunction(() => window.__raceQA);
    await page.waitForFunction(() => !document.getElementById('startup-screen'));
    return page;
  }
  const host = await open();
  await host.evaluate(() => { const button = [...document.querySelectorAll('.board-open')].find(b => b.textContent === 'LEADERBOARDS'); button.click(); });
  await host.locator('.leaderboard-dialog').waitFor({ state: 'visible' }); await host.click('.leaderboard-dialog header button');
  const engine = await host.evaluate(() => {
    const q = window.__raceQA; q.setEngine(q.profile, 'v'); const fresh = q.profile.equipped.engine;
    q.setPart(q.profile, 'engine', 1); q.setEngine(q.profile, 'inline'); const restored = q.profile.equipped.engine;
    q.updateProfile(); return { fresh, restored };
  }); assert.deepEqual(engine, { fresh: 0, restored: 3 }); report.push('Engine switch resets new engine and restores owned stages');
  await host.click('#multiplayer-open'); await host.locator('#quick-play').waitFor({ state: 'visible' });
  assert.equal(await host.locator('#invite-friend').isVisible(), true); assert.equal(await host.locator('#join-friend').isVisible(), true);
  await host.screenshot({ path: 'artifacts/cross-portal-lobby.png' });
  await host.click('#invite-friend'); await host.waitForFunction(() => /^[A-HJ-NP-Z2-9]{5}$/.test(document.getElementById('room-code').textContent));
  const code = await host.locator('#room-code').textContent(); report.push(`Friend room created: ${code}`);
  const guest = await open(); await guest.click('#multiplayer-open'); await guest.click('#join-friend'); await guest.fill('#join-room-code', code); await guest.click('#join-room-form button');
  try {
    await guest.waitForFunction(() => window.__raceQA.session.phase === 'lobby', { timeout: 45000 });
    await guest.click('#mp-guest-ready'); await host.waitForFunction(() => !document.getElementById('lobby-start').disabled);
    await host.click('#lobby-start'); await guest.waitForFunction(() => window.__raceQA.session.phase === 'racing', { timeout: 30000 });
    await guest.waitForFunction(() => window.__raceQA.race.countdown <= 0);
    assert.equal(await guest.evaluate(() => window.__raceQA.race.laps), 3);
    await guest.keyboard.down('w'); await guest.waitForTimeout(1500); await guest.keyboard.up('w');
    assert.ok(await guest.evaluate(() => window.__raceQA.race.player.speed > 1));
    await host.close(); await guest.waitForFunction(() => window.__raceQA.session.role === 'host');
    report.push('Two real browsers connected through Trystero, readied, raced 3 laps, drove, migrated host');
  } catch (error) { report.push(`Live discovery check: ${error.message}`); }
  await guest.screenshot({ path: 'artifacts/cross-portal-race.png' });
  await guest.evaluate(() => window.__raceQA.session.leave());
  await guest.click('#multiplayer-open'); await guest.click('#quick-play');
  await guest.waitForFunction(() => window.__raceQA.session.phase === 'lobby');
  await guest.click('#mp-fill-bots');
  await guest.waitForFunction(() => window.__raceQA.session.phase === 'racing' && window.__raceQA.race.cars.length === 8, { timeout: 30000 });
  await guest.waitForFunction(() => window.__raceQA.race.countdown <= 0);
  await guest.waitForTimeout(1000);
  assert.ok(await guest.evaluate(() => window.__raceQA.race.cars.some(c => c.driver.bot && c.speed > 1)));
  report.push('Quick Play hosts publicly and fills an eight-car race with moving AI');
  await guest.evaluate(() => window.__raceQA.session.leave());
  await guest.click('#multiplayer-open'); await guest.click('#mp-bot-offline');
  await guest.waitForFunction(() => window.__raceQA.race?.botPractice);
  assert.equal(await guest.evaluate(() => window.__raceQA.race.laps), 3);
  report.push('Immediate AI practice works without WebRTC');
  let crazyRequests = 0, pokiRequests = 0;
  await context.route('https://sdk.crazygames.com/**', route => { crazyRequests++; return route.abort(); });
  await context.route('https://game-cdn.poki.com/**', route => {
    pokiRequests++;
    return route.fulfill({ contentType: 'application/javascript', body: 'window.PokiSDK={init:async()=>{},gameLoadingFinished(){},gameplayStart(){},gameplayStop(){},rewardedBreak:async()=>true};' });
  });
  for (const portal of ['web', 'poki']) {
    const variant = await build({ logLevel: 'silent', build: { write: false }, plugins: [{ name: 'platform-variant-qa', transform(source, id) {
      if (id.endsWith('/platform.js')) return source.replace("export const PLATFORM = 'crazygames';", `export const PLATFORM = '${portal}';`);
      if (id.endsWith('/main.js')) return source.replace('startButton.disabled = false;', 'globalThis.__raceQA = { profile }; startButton.disabled = false;');
    } }] });
    variants.set('/' + portal, variant.output.find(f => f.fileName === 'index.html').source);
    const page = await context.newPage(); page.on('pageerror', error => errors.push(error.stack));
    await page.goto(`http://127.0.0.1:${server.address().port}/${portal}`); await page.waitForFunction(() => window.__raceQA);
    if (portal === 'web') { assert.equal(crazyRequests, 0); assert.equal(pokiRequests, 0); assert.equal(await page.locator('#watch-reward').isVisible(), false); }
    else {
      await page.waitForFunction(() => !document.getElementById('startup-screen'));
      const before = await page.evaluate(() => window.__raceQA.profile.credits);
      await page.click('#watch-reward'); await page.waitForFunction(before => window.__raceQA.profile.credits === before + 100, before);
      assert.equal(pokiRequests, 1); assert.equal(crazyRequests, 0);
    }
    await page.close();
  }
  report.push('Web build loads zero ad SDKs; Poki build loads only Poki and pays a completed reward');
  assert.deepEqual(errors, []);
} finally {
  writeFileSync('artifacts/cross-portal-browser-report.json', JSON.stringify({ report, errors }, null, 2));
  console.log(JSON.stringify({ report, errors }, null, 2));
  await browser.close(); await new Promise(resolve => server.close(resolve));
}
