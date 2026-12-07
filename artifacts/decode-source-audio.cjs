const fs = require('node:fs');
const { chromium } = require('C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');
(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    for (const name of process.argv.slice(2)) {
      const root = 'artifacts/engine-audio-source/raw/' + name;
      const decoded = await page.evaluate(async base64 => {
        const context = new OfflineAudioContext(1, 1, 32000);
        const buffer = await context.decodeAudioData(Uint8Array.from(atob(base64), c => c.charCodeAt(0)).buffer);
        const data = Float32Array.from(buffer.getChannelData(0), (v, i) => buffer.numberOfChannels > 1 ? (v + buffer.getChannelData(1)[i]) * .5 : v);
        const rows = [];
        for (let t = 0; t + .5 < buffer.duration; t += .5) {
          const section = data.slice(Math.round(t * 32000), Math.round((t + .5) * 32000));
          const rms = Math.sqrt(section.reduce((sum, v) => sum + v * v, 0) / section.length);
          rows.push([t, Number(rms.toFixed(3))]);
        }
        return { pcm: [...data], duration: buffer.duration, rows };
      }, fs.readFileSync(root + '.mp3').toString('base64'));
      const wav = Buffer.alloc(44 + decoded.pcm.length * 2);
      wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
      wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(32000, 24);
      wav.writeUInt32LE(64000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(decoded.pcm.length * 2, 40);
      decoded.pcm.forEach((s, i) => wav.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s)) * 32767), 44 + i * 2));
      fs.writeFileSync(root + '.wav', wav);
      console.log(name, decoded.duration, decoded.rows);
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
