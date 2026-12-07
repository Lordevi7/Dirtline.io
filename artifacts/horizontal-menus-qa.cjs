const fs = require('node:fs');
const assert = require('node:assert/strict');
const {chromium} = require('C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');
(async()=>{
  const browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader']});
  const report=[];
  try {
    const page=await browser.newPage();
    for(const viewport of [{width:1440,height:900},{width:1280,height:720},{width:390,height:844},{width:320,height:568},{width:844,height:390},{width:568,height:320}]) {
      await page.setViewportSize(viewport);
      await page.goto('http://127.0.0.1:5193/');
      await page.waitForFunction(()=>!document.querySelector('#start-race').disabled);
      const specs=await page.locator('#garage-stats').evaluate(n=>({scroll:n.scrollHeight,client:n.clientHeight,overflow:getComputedStyle(n).overflowY,rows:[...document.querySelectorAll('#tune-summary>div')].map(x=>{const r=x.getBoundingClientRect();return !!document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('#garage-stats')})}));
      assert.equal(specs.scroll,specs.client,'Specs scroll at '+viewport.width);
      assert.equal(specs.overflow,'visible');
      assert.ok(specs.rows.every(Boolean),'Specs hidden at '+viewport.width);
      await page.screenshot({path:`artifacts/corrected-specs-${viewport.width}.png`});
      await page.click('[data-garage="career"]');
      async function rail(selector) {
        const metrics=await page.locator(selector).evaluate(n=>({scrollW:n.scrollWidth,clientW:n.clientWidth,scrollH:n.scrollHeight,clientH:n.clientHeight,overflow:getComputedStyle(n).overflow}));
        assert.ok(metrics.scrollW>metrics.clientW,'No horizontal scroll: '+selector);
        assert.ok(metrics.scrollH<=metrics.clientH+1,'Vertical overflow at '+viewport.width+': '+selector+' '+JSON.stringify(metrics));
        await page.locator(selector).hover();await page.mouse.wheel(0,200);
        await page.waitForTimeout(250);
        assert.ok(await page.locator(selector).evaluate(n=>n.scrollLeft>0),'Wheel did not browse horizontally');
        await page.locator(selector).evaluate(n=>n.scrollLeft=0);
        return metrics;
      }
      const league=await rail('#race-choices');
      await page.screenshot({path:`artifacts/corrected-race-${viewport.width}.png`});
      await page.click('#choose-endurance');
      const endurance=await rail('#endurance-cards');
      await page.screenshot({path:`artifacts/corrected-endurance-${viewport.width}.png`});
      await page.click('#back-race-choices');await page.click('#choose-stock');
      await page.locator('#career-events').scrollIntoViewIfNeeded();
      const career=await rail('#career-events');
      await page.screenshot({path:`artifacts/corrected-career-${viewport.width}.png`});
      report.push({viewport,specs,league,endurance,career});
      console.log('Layout passed: '+viewport.width+'x'+viewport.height);
    }
    fs.writeFileSync('artifacts/corrected-layout-report.json',JSON.stringify(report,null,2));
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
