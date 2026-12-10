const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');
(async()=>{
 const {normalizeProfile}=await import('../src/profile.js'),{SAVE_KEY}=await import('../src/progression.js');
 const browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader']});
 const ctx=await browser.newContext({viewport:{width:1440,height:900}}),errors=[],checks=[];
 await ctx.addInitScript(({key,seed})=>{if(!localStorage.getItem('competition-seed')){localStorage.setItem(key,JSON.stringify(seed));localStorage.setItem('competition-seed','1');}},{key:SAVE_KEY,seed:normalizeProfile({credits:50000,ownedEngines:['inline','rotary','w']})});
 await ctx.route('**/main.js*',async route=>{const response=await route.fetch(),source=await response.text();await route.fulfill({response,body:source.replace('startButton.disabled = false;',`globalThis.__qa={profile,startRace,showGarage,runRace,stepRace,views,ui,updateProfile,competitiveUI,get race(){return race},get mode(){return mode},force(){mode='race';race.time=0;},freeze(){mode='paused';},finish(){race.time=50;for(const c of race.cars){c.finished=true;c.finishTime=50+c.index;c.elapsed=49;c.reaction=1;c.finishSpeed=130;}runRace(0);},draw(){renderer.render(world.scene,camera);}};startButton.disabled = false;`)});});
 const page=await ctx.newPage();page.on('pageerror',e=>{errors.push(e.stack);console.error(e.stack);});
 try{
  await page.goto('http://127.0.0.1:5176/');await page.waitForFunction(()=>globalThis.__qa&&!document.querySelector('#start-race').disabled,null,{timeout:60000});
  await page.click('[data-garage="career"]');
  assert.equal(await page.locator('#race-choices>.division-card').count(),10);
  assert.equal(await page.locator('#race-choices').evaluate(el=>getComputedStyle(el).flexDirection),'row');
  await page.locator('[data-division="drag201"]').focus();
  assert.ok(await page.locator('[data-division="drag201"]').evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth}));
  await page.click('[data-division="drag201"]');assert.ok(await page.locator('#competitive-drag201').isVisible());
  await page.locator('#competitive-drag201 .action-primary').click();
  await page.evaluate(()=>__qa.freeze());assert.equal(await page.evaluate(()=>__qa.race.cars.length),2);
  assert.equal(await page.locator('#race-rev-gauge').getAttribute('aria-valuemax'),'8000');
  await page.screenshot({path:'artifacts/competitive-drag-desktop.png'});
  await page.evaluate(()=>{__qa.force();__qa.finish();});assert.match(await page.locator('#result-summary').textContent(),/Reaction.*Elapsed.*km\/h/);
  assert.equal(await page.evaluate(()=>__qa.profile.competitive.weekly.finishes),1);
  await page.click('#watch-replay');assert.ok(await page.locator('#replay-controls').isVisible());await page.click('#replay-exit');await page.click('#back-garage');
  checks.push('drag menu, actual race setup, RPM scale, result metrics, weekly count and replay');
  await page.evaluate(()=>{__qa.startRace(0,null,'race',null,'rallycross');__qa.freeze();});assert.equal(await page.evaluate(()=>__qa.race.cars.length),6);
  await page.screenshot({path:'artifacts/competitive-rallycross-desktop.png'});
  await page.evaluate(()=>{__qa.force();__qa.finish();});assert.doesNotMatch(await page.locator('#result-summary').textContent(),/penalty/i);
  await page.click('#back-garage');checks.push('rallycross single-circuit setup and result');
  await page.evaluate(()=>{__qa.startRace(0,null,'race',null,'budget');__qa.freeze();});
  assert.equal(await page.evaluate(()=>__qa.profile.competitive.championships.budget.active),true);
  await page.evaluate(()=>{__qa.force();__qa.finish();});assert.ok(await page.locator('#next-career').isVisible());
  await page.click('#next-career');await page.evaluate(()=>__qa.freeze());assert.equal(await page.evaluate(()=>__qa.race.seriesRound),1);
  await page.evaluate(()=>__qa.showGarage());await page.reload();await page.waitForFunction(()=>globalThis.__qa&&!document.querySelector('#start-race').disabled);
  assert.equal(await page.evaluate(()=>__qa.profile.competitive.championships.budget.results.length),1);checks.push('championship entry, next round and persisted standings');
  for(const viewport of [{width:390,height:844},{width:844,height:390}]){
   await page.setViewportSize(viewport);await page.click('[data-garage="career"]');
   await page.locator('[data-division="weekly"]').focus();await page.click('[data-division="weekly"]');
   assert.ok(await page.locator('#competitive-weekly').isVisible());assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await page.screenshot({path:`artifacts/competitive-weekly-${viewport.width}.png`});
   await page.click('#back-race-choices');const rail=page.locator('#race-choices');await rail.evaluate(el=>el.scrollLeft=0);await rail.hover();await page.mouse.wheel(0,400);await page.waitForTimeout(200);assert.ok(await rail.evaluate(el=>el.scrollLeft>0));
  }
  checks.push('portrait and landscape entry screens, focus visibility and horizontal wheel navigation');
  assert.deepEqual(errors,[]);fs.writeFileSync('artifacts/competitive-qa.json',JSON.stringify({checks,errors},null,2));console.log(JSON.stringify({checks,errors},null,2));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});



