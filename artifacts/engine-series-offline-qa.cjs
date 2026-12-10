const assert=require('node:assert/strict');
const fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const {chromium}=require('C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader']});
 const context=await browser.newContext({viewport:{width:1280,height:900}}),errors=[],requests=[];
 await context.route(/^https?:/,route=>{requests.push(route.request().url());return route.abort();});
 const page=await context.newPage();page.on('pageerror',error=>errors.push(error.stack));
 try{
  await page.goto(pathToFileURL(path.resolve('dist/index.html')).href);
  await page.waitForFunction(()=>!document.querySelector('#start-race').disabled,null,{timeout:60000});
  await page.click('[data-garage="career"]');await page.click('[data-division="engines"]');
  assert.equal(await page.locator('[data-engine-series]').count(),5);
  await page.click('[data-engine-series="rotary"]');assert.ok(await page.locator('[data-series-start]').isDisabled());
  assert.match(await page.locator('.engine-series-schedule').textContent(),/Loire Valley Straight/);
  await page.click('[data-engine-series="inline"]');assert.ok(await page.locator('[data-series-start]').isEnabled());
  await page.locator('[data-series-start]').click();
  assert.match(await page.locator('#race-event').textContent(),/Inline Series.*ROUND 1 \/ 5.*3 LAPS/);
  assert.match(await page.locator('#race-lap').locator('..').textContent(),/\/ 3/);
  assert.equal(await page.evaluate(()=>typeof globalThis.__qa),'undefined');
  assert.deepEqual(errors,[]);
  const result={offline:true,entry:'Inline Series / Sakura School / 3 laps',blockedRequests:requests,errors};
  fs.writeFileSync('artifacts/engine-series-offline-qa.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
