// Runs the built game against the real public services. The QA hook exists only
// in the in-memory test build; the release output is never modified by this file.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { build } from 'vite';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');
const result = await build({ logLevel: 'warn', build: { write: false }, plugins: [{
  name: 'relay-test-hook',
  transform(source, id) {
    if (id.endsWith('/multiplayer.js')) return source
      .replace("function drop(link, reason = 'connection-lost') {", "function drop(link, reason = 'connection-lost') { globalThis.__netQA.push({at:Math.round(now()),event:'drop',id:link?.id,role,reason,age:now()-link?.lastSeen});")
      .replace('link.lastSeen = now();\n    if (channel', "globalThis.__netQA.push({at:Math.round(now()),event:message.type,channel}); link.lastSeen = now();\n    if (channel");
    if (id.endsWith('/multiplayer-session.js')) return source
      .replace("function setPhase(value) {", "function setPhase(value) { globalThis.__netQA.push({at:Math.round(now()),event:'phase',value});");
    if (id.endsWith('/multiplayer-relay.js')) return source
      .replace("endpoint.client.on('error', () => stop(endpoint));", "endpoint.client.on('error', (error) => { globalThis.__netQA.push({at:Math.round(performance.now()),event:'broker-error',message:error.message}); stop(endpoint); });");
    if (id.endsWith('/main.js')) return source.replace('startButton.disabled = false;',
      'globalThis.__raceQA = { get race() { return race; }, get session() { return multiplayer.session; } }; startButton.disabled = false;');
  },
}] });
const html = result.output.find((file) => file.fileName === 'index.html').source;
const server = createServer((request, response) => { response.setHeader('content-type', 'text/html'); response.end(html); });
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] });
const errors = [];
try {
  for (const mode of process.argv.slice(2).length ? process.argv.slice(2) : ['direct', 'fallback', 'backup']) {
    const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    await context.addInitScript(({ mode }) => {
      window.__qaPCs = []; window.__qaSockets = []; window.__netQA = [];
      const RTC = window.RTCPeerConnection, WS = window.WebSocket;
      window.RTCPeerConnection = new Proxy(RTC, { construct(Target, args) {
        if (!['direct', 'delayed'].includes(mode)) args[0] = { ...args[0], iceTransportPolicy: 'relay' };
        const pc = new Target(...args); window.__qaPCs.push(pc);
        function wrap(channel) {
          if (mode !== 'delayed' || channel.label !== 'driftline-realtime') return channel;
          const send = channel.send.bind(channel);
          channel.send = (message) => {
            const lag = window.__qaLag ?? 0;
            if (!lag) return send(message);
            setTimeout(() => { if (channel.readyState === 'open') send(message); }, lag);
          };
          return channel;
        }
        const create = pc.createDataChannel.bind(pc); pc.createDataChannel = (...args) => wrap(create(...args));
        pc.addEventListener('datachannel', (event) => wrap(event.channel));
        return pc;
      } });
      window.WebSocket = new Proxy(WS, { construct(Target, args) {
        if (mode === 'backup' && String(args[0]).includes('broker.emqx.io')) args[0] = 'wss://127.0.0.1:9/mqtt';
        const socket = new Target(...args); window.__qaSockets.push(socket); return socket;
      } });
    }, { mode });
    const host = await context.newPage(), clients = [];
    async function open(page) {
      page.on('pageerror', (error) => errors.push({ mode, message: error.message }));
      await page.goto(origin);
      await page.waitForFunction(() => window.__raceQA && !document.getElementById('start-race').disabled, undefined, { timeout: 30000 });
      await page.click('#multiplayer-open');
    }
    console.log(JSON.stringify({ mode, stage: 'open host' }));
    await open(host); await host.click('#invite-friend');
    await host.waitForFunction(() => /^[A-HJ-NP-Z2-9]{5}$/.test(document.getElementById('room-code').textContent), undefined, { timeout: 35000 });
    const code = await host.locator('#room-code').textContent();
    async function report(page) {
      return page.evaluate(() => ({
        phase: __raceQA.session.phase, roster: __raceQA.session.room.roster,
        elapsed: __raceQA.race?.time, countdown: __raceQA.race?.countdown,
        state: __raceQA.race?.cars.map((car) => ({ slot: car.driver.slot, x: car.x, finished: car.finished, disconnected: car.disconnected })),
        status: document.getElementById('join-status').textContent,
        screen: document.getElementById('multiplayer-wait-title').textContent,
        lost: document.getElementById('mp-lost-copy').textContent,
        pcs: __qaPCs.map((pc) => pc.connectionState),
        sockets: __qaSockets.map((socket) => ({ url: socket.url.split('?')[0], state: socket.readyState })),
        events: __netQA.slice(-60),
        performance: __raceQA.session.performance,
      }));
    }
    try {
      for (let index = 0; index < (mode === 'fallback' ? 2 : 1); index++) {
        const client = await context.newPage(); clients.push(client); await open(client);
        await client.click('#join-friend'); await client.fill('#join-room-code', code);
        const began = Date.now(); await client.click('#join-room-form button');
        await client.waitForFunction(() => __raceQA.session.phase === 'lobby', undefined, { timeout: 35000 });
        console.log(JSON.stringify({ mode, joined: index + 1, milliseconds: Date.now() - began }));
      }
      const count = clients.length + 1;
      await host.waitForFunction((count) => document.getElementById('lobby-count').textContent === `${count} / 10` && !document.getElementById('lobby-start').disabled, count, { timeout: 15000 });
      const network = [];
      for (const [side, page] of [['host', host], ...clients.map((page, index) => [`client${index}`, page])]) {
        network.push({ side, ...await page.evaluate(async () => {
          const selected = [];
          for (const pc of __qaPCs) {
            if (pc.connectionState === 'closed') continue;
            const stats = await pc.getStats();
            for (const stat of stats.values()) if (stat.type === 'candidate-pair' && stat.nominated && stat.state === 'succeeded') selected.push(stat.state);
          }
          return { selected, relaySockets: __qaSockets.filter((socket) => socket.url.includes('/mqtt')).map((socket) => ({ url: socket.url, state: socket.readyState })) };
        }) });
      }
      if (['direct', 'delayed'].includes(mode)) assert.ok(network.every((item) => item.selected.length === 2));
      else assert.ok(network.every((item) => item.selected.length === 0));
      await host.click('#lobby-start');
      for (const client of clients) await client.waitForFunction(() => __raceQA.session.phase === 'voting', undefined, { timeout: 10000 });
      for (const page of [host, ...clients]) await page.click('.mp-course[data-course="0"]');
      await host.waitForFunction((count) => document.querySelector('.mp-course[data-course="0"] .mp-votes').textContent === `${count} votes`, count, { timeout: 10000 });
      for (const page of [host, ...clients]) await page.waitForFunction(() => __raceQA.session.phase === 'racing', undefined, { timeout: 30000 });
      for (const client of clients) await client.waitForFunction(() => __raceQA.race.time > 2, undefined, { timeout: 15000 });
      await clients[0].evaluate(() => __raceQA.session.setActive(true));
      if (mode === 'delayed') await clients[0].evaluate(() => { window.__qaLag = 800; window.__qaInputAt = performance.now(); });
      await clients[0].keyboard.down('w');
      if (mode === 'delayed') {
        const response = await clients[0].evaluate(async () => {
          while (performance.now() - __qaInputAt < 350 && __raceQA.race.player.speed < 0.05) await new Promise(requestAnimationFrame);
          return { milliseconds: performance.now() - __qaInputAt, speed: __raceQA.race.player.speed, stats: __raceQA.session.performance.prediction };
        });
        assert.ok(response.speed > 0.05 && response.milliseconds < 350);
        console.log(JSON.stringify({ mode, check: 'local response before delayed host input', response }));
      }
      await host.waitForFunction(() => __raceQA.race.cars[1].speed > 5, undefined, { timeout: 15000 });
      await clients[0].keyboard.up('w');
      await clients[0].waitForFunction(() => __raceQA.race.player.speed > 4, undefined, { timeout: 10000 });
      const stats = await host.evaluate(() => __raceQA.session.performance);
      assert.equal(stats.network.snapshotBytes, 24 + count * 95);
      if (['direct', 'fallback'].includes(mode)) {
        await host.evaluate(() => {
          const race = __raceQA.race;
          for (const car of race.cars) {
            const point = race.track.sample(race.track.length - 0.08, car.driver.slot % 2 ? -2.95 : 2.95);
            Object.assign(car, { point, x: point.x, z: point.z, yaw: Math.atan2(-point.tx, -point.tz), vx: point.tx * 18, vz: point.tz * 18,
              speed: 18, progress: race.track.length * 4 - 0.08, furthest: race.track.length * 4 - 0.08, lap: 3, started: true });
          }
        });
        for (const page of [host, ...clients]) await page.waitForFunction(() => __raceQA.session.phase === 'ended', undefined, { timeout: 15000 });
        const results = await host.evaluate(() => __raceQA.race.results);
        for (const page of clients) {
          assert.deepEqual(await page.evaluate(() => __raceQA.race.results), results);
          assert.ok(await page.evaluate(() => __raceQA.race.player.finished));
        }
        await clients[0].click('#mp-redo');
        for (const page of [host, ...clients]) await page.waitForFunction(() => __raceQA.session.phase === 'voting', undefined, { timeout: 15000 });
        assert.equal(await host.locator('#room-code').textContent(), code);
      }
      console.log(JSON.stringify({ mode, passed: true, players: count, check: 'lobby, binary channels, votes, prediction, host inputs and snapshots', network, stats }));
    } catch (error) {
      for (const [side, page] of [['host', host], ...clients.map((page, index) => [`client${index}`, page])]) console.log(JSON.stringify({ mode, side, report: await report(page) }));
      throw error;
    } finally { await context.close(); }
  }
  assert.deepEqual(errors, []); console.log(JSON.stringify({ passed: true, errors }));
} finally { await browser.close(); await new Promise((resolve) => server.close(resolve)); }
