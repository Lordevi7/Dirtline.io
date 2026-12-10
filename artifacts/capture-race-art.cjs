const fs = require('node:fs');
const { chromium } = require('C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage();
    const url = process.env.ART_BASE_URL || 'http://127.0.0.1:5174/';
    await page.route(url, (route) => route.fulfill({
      contentType: 'text/html', body: '<!doctype html><html><head><title>Race art export</title></head><body></body></html>',
    }));
    await page.goto(url);
    fs.mkdirSync('src/assets', { recursive: true });
    if (process.argv.includes('--events')) {
      fs.mkdirSync('src/assets/circuits', { recursive: true });
      const courses = await page.evaluate(async () => {
        const { COURSES } = await import('/courses.js');
        const { COMPETITIVE_MAPS } = await import('/competitive-events.js');
        return [...COURSES, ...COMPETITIVE_MAPS.filter(course => !course.drag)];
      });
      const shots = ['purist-grid', 'coast-marathon', 'rallycross', 'budget', 'engines', 'weekly'].map(mode => ({mode, file: 'race-' + mode}));
      courses.forEach((course, index) => shots.push({course, index, file: 'circuits/' + (course.id || course.seed)}));
      for (const distance of [201, 402]) shots.push({distance, file: 'circuits/drag' + distance});
      const selected = process.argv.slice(process.argv.indexOf('--events') + 1);
      for (const shot of shots) {
        if (selected.length && !selected.includes(shot.file)) continue;
        const data = await page.evaluate(async shot => {
          const art = await import('/race-art-capture.js');
          if (shot.distance) return art.captureDragPhoto(shot.distance);
          return shot.course ? art.captureCircuitPhoto(shot.course, shot.index) : art.captureRaceArt(shot.mode);
        }, shot);
        if (!data.startsWith('data:image/webp;base64,')) throw new Error('Missing WebP for ' + shot.file);
        fs.writeFileSync('src/assets/' + shot.file + '.webp', Buffer.from(data.split(',')[1], 'base64'));
        console.log('Exported ' + shot.file);
      }
      return;
    }
    for (const purist of [false, true]) {
      const url = await page.evaluate(async (purist) => {
        const { captureRaceArt } = await import('/race-art-capture.js');
        return captureRaceArt(purist);
      }, purist);
      const destination = `src/assets/race-${purist ? 'purist' : 'stock'}.webp`;
      fs.writeFileSync(destination, Buffer.from(url.split(',')[1], 'base64'));
      console.log(`Exported ${destination}`);
    }
  } finally { await browser.close(); }
})().catch((error) => { console.error(error); process.exitCode = 1; });
