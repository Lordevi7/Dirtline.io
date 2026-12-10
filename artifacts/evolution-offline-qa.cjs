const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');
(async()=>{
  const html=fs.readFileSync('dist/index.html','utf8');assert.ok(!html.includes('globalThis.__evo'));
  const browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader']});
  const ctx=await browser.newContext({offline:true,viewport:{width:1366,height:768}}),page=await ctx.newPage(),errors=[],checks=[];
  page.on('pageerror',e=>errors.push(e.stack));
  const ready=()=>page.waitForFunction(()=>!document.querySelector('#start-race').disabled&&!document.querySelector('#startup-error').textContent,null,{timeout:60000});
  try{
    await page.goto(pathToFileURL(path.resolve('index.html')).href);await ready();assert.ok(page.url().endsWith('/dist/index.html'));
    assert.equal(await page.locator('#solo-mode option').count(),5);
    for(const id of ['drift','ghost','elimination','pursuit']){
      await page.click('[data-garage="quick"]');await page.selectOption('#solo-mode',id);await page.click('#start-race');
      await page.waitForFunction(()=>!document.querySelector('#race-hud').hidden);await page.waitForTimeout(500);
      assert.equal(await page.locator('#toggle-camera').count(),0);
      await page.keyboard.press('c');assert.equal(await page.evaluate(()=>document.body.classList.contains('cockpit-view')),false);
      assert.ok(await page.locator('.instrument-cluster').isVisible());
      assert.ok(await page.locator('#mode-live').isVisible());await page.screenshot({path:`artifacts/evolution-offline-${id}.png`});
      await page.keyboard.press('Escape');await page.click('#exit-race');
      await page.selectOption('#solo-mode',id);await page.click('#start-race');await page.waitForTimeout(150);assert.equal(await page.locator('#toggle-camera').count(),0);
      await page.keyboard.press('Escape');await page.click('#exit-race');await page.reload();await ready();
    }
    checks.push('root launcher, offline production HTML, all 4 mode launches, chase HUD and retired camera control removal');
    await page.click('[data-garage="career"]');await page.click('#choose-stock');await page.selectOption('#career-optional-objective','clean');
    assert.equal(await page.locator('#career-optional-objective').inputValue(),'clean');
    assert.match(await page.locator('#career-condition').textContent(),/2 LAPS/);await page.click('#start-career');await page.waitForTimeout(250);
    assert.match(await page.locator('#objective-live').textContent(),/clean lap/);await page.keyboard.press('Escape');await page.click('#exit-race');
    await page.click('[data-garage="upgrades"]');assert.match(await page.locator('.part').filter({has:page.locator('#part-engine')}).textContent(),/700/);
    await page.click('[data-open-hub="bodies"]');assert.equal(await page.locator('.body-workshop').count(),3);assert.match(await page.locator('#body-cards').textContent(),/RAPID-SHIFT MODE/);
    checks.push('production 2-lap Career, selectable live objective, new engine price and full body workshop');
    assert.deepEqual(errors,[]);const report={passed:true,offline:true,checks,errors};fs.writeFileSync('artifacts/evolution-offline-report.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
