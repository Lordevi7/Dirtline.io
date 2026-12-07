// Two Chromium pages, real unordered WebRTC, production packet codecs/buffers.
// Controlled movement isolates interpolation stalls from steering and collisions.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'vite';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE
  || 'C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');
const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, plugins: [{
  name: 'netcode-qa-page',
  configureServer(vite) {
    vite.middlewares.use((request, response, next) => {
      if (request.url !== '/netcode-qa') return next();
      response.setHeader('content-type', 'text/html');
      response.end('<canvas width="800" height="300"></canvas>');
    });
  },
}] });
await server.listen();
let browser;
try {
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const host = await context.newPage(), client = await context.newPage(), errors = [];
  await Promise.all([host, client].map(async (page) => {
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/netcode-qa`);
    await page.evaluate(async () => {
      const [tracks, racing, packets, multiplayer] = await Promise.all([
        import('/track.js'), import('/multiplayer-race.js'), import('/multiplayer-packets.js'), import('/multiplayer.js'),
      ]);
      const track = new tracks.Circuit(tracks.COURSES[0]);
      const roster = [{ slot: 1, connected: true }, { slot: 2, connected: true }];
      window.qa = { ...racing, ...packets, track, roster, pc: new RTCPeerConnection({ iceServers: [] }) };
      multiplayer.configureRealtimeChannels();
      qa.description = async () => {
        if (qa.pc.iceGatheringState !== 'complete') await new Promise((resolve) => {
          qa.pc.addEventListener('icegatheringstatechange', () => {
            if (qa.pc.iceGatheringState === 'complete') resolve();
          });
        });
        return qa.pc.localDescription.toJSON();
      };
    });
  }));
  await client.evaluate(() => {
    qa.buffers = [100, 120].map((delay) => {
      const race = qa.makeMultiplayerRace(qa.track, qa.roster, 2);
      return { delay, race, buffer: qa.createSnapshotBuffer(race, { delay: delay / 1000 }),
        frozenMs: 0, measuredMs: 0, slowFrames: 0, frames: 0, maxSpeed: 0, backwards: 0, extrapolated: 0 };
    });
    qa.received = 0; qa.controls = 0; qa.maxGap = 0;
    qa.pc.ondatachannel = ({ channel }) => {
      channel.binaryType = 'arraybuffer';
      if (channel.label === 'driftline-control') {
        qa.control = channel;
        channel.onmessage = ({ data }) => {
          const event = JSON.parse(data);
          qa.controls++; qa.buffers.forEach(({ buffer }) => buffer.lap(event));
        };
        return;
      }
      qa.channel = channel;
      channel.onmessage = ({ data }) => {
        const now = performance.now(), snapshot = qa.decodeRacePacket(data);
        if (qa.lastReceived) qa.maxGap = Math.max(qa.maxGap, now - qa.lastReceived);
        qa.lastReceived = now; qa.firstReceived ??= now; qa.latestX = snapshot.cars[0][1];
        qa.received++;
        for (const item of qa.buffers) item.buffer.push(snapshot, now);
      };
    };
    const canvas = document.querySelector('canvas'), ctx = canvas.getContext('2d');
    function frame(now) {
      const dt = (now - (qa.lastFrame ?? now)) / 1000; qa.lastFrame = now;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const [index, item] of qa.buffers.entries()) {
        item.buffer.render(now);
        const x = item.race.cars[0].x;
        if (qa.measuring && now - qa.firstReceived > 1500 && dt > 0 && dt < 0.05 && item.previousX !== undefined) {
          const speed = (x - item.previousX) / dt;
          item.frames++; item.measuredMs += dt * 1000; item.maxSpeed = Math.max(item.maxSpeed, speed);
          if (Math.abs(speed) < 0.1) item.frozenMs += dt * 1000;
          if (speed < 10) item.slowFrames++;
          if (speed < -0.01) item.backwards++;
          if (x > qa.latestX + 0.001) item.extrapolated++;
        }
        item.previousX = x;
        ctx.fillStyle = index ? '#269d52' : '#c74343';
        ctx.fillRect(50 + x % 700, 80 + index * 100, 28, 16);
        ctx.fillText(`${item.delay} ms`, 10, 60 + index * 100);
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
  const offer = await host.evaluate(async () => {
    qa.channel = qa.pc.createDataChannel('driftline-realtime', { ordered: true });
    qa.control = qa.pc.createDataChannel('driftline-control', { ordered: true });
    await qa.pc.setLocalDescription(await qa.pc.createOffer());
    return qa.description();
  });
  const answer = await client.evaluate(async (offer) => {
    await qa.pc.setRemoteDescription(offer);
    await qa.pc.setLocalDescription(await qa.pc.createAnswer());
    return qa.description();
  }, offer);
  await host.evaluate((answer) => qa.pc.setRemoteDescription(answer), answer);
  await Promise.all([host, client].map((page) => page.waitForFunction(() => qa.channel?.readyState === 'open' && qa.control?.readyState === 'open')));
  const options = await host.evaluate(() => ({ ordered: qa.channel.ordered, maxRetransmits: qa.channel.maxRetransmits, controlOrdered: qa.control.ordered }));
  assert.deepEqual(options, { ordered: false, maxRetransmits: 0, controlOrdered: true });
  await client.evaluate(() => { qa.measuring = true; });
  const sent = await host.evaluate(async () => {
    const race = qa.makeMultiplayerRace(qa.track, qa.roster);
    race.countdown = 0;
    let sequence = 0, dropped = 0;
    const start = performance.now();
    await new Promise((resolve) => {
      const timer = setInterval(() => {
        const elapsed = performance.now() - start;
        race.simTime = elapsed / 1000; race.time = race.simTime;
        race.cars[0].x = race.simTime * 20;
        const packet = qa.encodeSnapshot(qa.snapshotRace(race, 1, ++sequence));
        // Isolated single drops, 75 ms one-way latency and +/-10 ms jitter.
        if (sequence % 10 === 5) dropped++;
        else setTimeout(() => qa.channel.send(packet), [75, 80, 70, 85, 65, 75, 80, 70, 65, 85][sequence % 10]);
        if (sequence === 100) qa.control.send(JSON.stringify({ slot: 1, lap: 1, lastLapAt: 5.123456789, lapSplit: 5, bestLap: 5 }));
        if (sequence >= 240) { clearInterval(timer); resolve(); }
      }, 50);
    });
    return { sent: sequence - dropped, dropped };
  });
  await client.waitForFunction((sent) => qa.received === sent, sent.sent);
  const report = await client.evaluate(() => {
    qa.measuring = false;
    return { received: qa.received, maxArrivalGapMs: qa.maxGap, controls: qa.controls,
      interpolation: qa.buffers.map(({ delay, frozenMs, measuredMs, slowFrames, frames, maxSpeed, backwards, extrapolated, race }) => ({
        delayMs: delay, frozenMs, measuredMs, slowFrames, frames, maxSpeed, backwards, extrapolated, confirmedLap: race.cars[0].lap,
      })) };
  });
  console.log(JSON.stringify({ impairment: { oneWayLatencyMs: 75, jitterMs: 10, singlePacketLoss: '1 in 10' }, options, ...sent, ...report }, null, 2));
  assert.equal(report.controls, 1);
  for (const item of report.interpolation) {
    assert.ok(item.frames > 200); assert.equal(item.backwards, 0); assert.equal(item.extrapolated, 0);
    assert.equal(item.confirmedLap, 1); assert.ok(item.maxSpeed < 23, 'catch-up remains bounded at 1.12x');
  }
  // Timer/rAF scheduling can vary by a frame; the deterministic Node regression
  // compares the two delays exactly. Here bound starvation under real scheduling.
  assert.ok(report.interpolation[1].frozenMs < report.interpolation[1].measuredMs * 0.05);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ passed: true }));
} finally { await browser?.close(); await server.close(); }
