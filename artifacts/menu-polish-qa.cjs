const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');

(async () => {
  const before = process.argv.includes('--before');
  const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] });
  const report = { layouts: [], errors: [] };
  try {
    for (const viewport of [{width:1440,height:900},{width:1280,height:720},{width:390,height:844},{width:320,height:568},{width:844,height:390},{width:568,height:320}]) {
      const context = await browser.newContext({ viewport });
      await context.addInitScript(() => localStorage.setItem('dirtline.graphics.v1', 'low'));
      const page = await context.newPage();
      page.on('pageerror', e => report.errors.push(e.message));
      await page.goto('http://127.0.0.1:5193/');
      await page.locator('#start-race').waitFor({ state: 'visible' });
      await page.waitForFunction(() => !document.querySelector('#start-race').disabled);
      await page.evaluate(() => document.fonts.ready);
      const size = `${viewport.width}x${viewport.height}`;
      async function capture(name) {
        const metrics = await page.evaluate(() => {
          const rect = node => { const r=node.getBoundingClientRect(); return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom}; };
          const panel=document.querySelector('#garage-panel'), nav=document.querySelector('.garage-nav');
          return { width:innerWidth, pageWidth:document.documentElement.scrollWidth, panel:rect(panel), nav:rect(nav),
            courses:document.querySelector('.courses').clientHeight,
            text:[...document.querySelectorAll('.endurance-card > *, .career-card strong')].filter(n=>n.getClientRects().length).map(n=>({text:n.textContent, ...rect(n), scroll:n.scrollHeight, client:n.clientHeight})) };
        });
        if (!before) {
          assert.ok(metrics.pageWidth<=viewport.width+1, `${size} ${name}: page overflow`);
          assert.ok(metrics.panel.bottom<=metrics.nav.y-4, `${size} ${name}: navigation overlap`);
          for (const t of metrics.text) assert.ok(t.scroll<=t.client+2, `${size} ${name}: clipped ${t.text}`);
        }
        report.layouts.push({size,name,...metrics});
        await page.screenshot({path:`artifacts/menu-${before?'before':'after'}-${name}-${size}.png`});
      }
      await capture('quick');
      await page.click('[data-garage="career"]'); await capture('leagues');
      await page.click('#choose-stock'); await capture('career');
      await page.selectOption('#career-season','6'); await capture('career-finale');
      await page.click('#back-race-choices'); await page.click('#choose-endurance'); await capture('endurance');
      await page.click('[data-garage="engines"]'); await capture('engines');
      await context.close();
    }
    assert.deepEqual(report.errors, []);
    fs.writeFileSync(`artifacts/menu-${before?'before':'after'}-report.json`,JSON.stringify(report,null,2));
    console.log(`${report.layouts.length} menu layouts checked; no browser errors.`);
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
