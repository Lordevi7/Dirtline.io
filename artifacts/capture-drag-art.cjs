const fs = require('node:fs');
const { chromium } = require('C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');

(async () => {
  const browser = await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader']});
  try {
    const page = await browser.newPage();
    await page.route('http://127.0.0.1:5176/', route => route.fulfill({
      contentType:'text/html', body:'<!doctype html><html><body></body></html>',
    }));
    await page.goto('http://127.0.0.1:5176/');
    const url = await page.evaluate(async () => {
      const {captureRaceArt} = await import('/race-art-capture.js');
      return captureRaceArt('drag');
    });
    fs.writeFileSync('src/assets/race-drag.webp', Buffer.from(url.split(',')[1], 'base64'));
    console.log('Rendered src/assets/race-drag.webp');
  } finally {await browser.close();}
})().catch(error => {console.error(error);process.exitCode=1;});
