const fs = require('node:fs');
const { chromium } = require('C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage();
    await page.route('http://127.0.0.1:5174/', (route) => route.fulfill({
      contentType: 'text/html', body: '<!doctype html><html><head><title>Race art export</title></head><body></body></html>',
    }));
    await page.goto('http://127.0.0.1:5174/');
    fs.mkdirSync('src/assets', { recursive: true });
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
