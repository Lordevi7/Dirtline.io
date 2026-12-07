const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');
(async()=>{
  const {normalizeProfile}=await import('../src/profile.js');
  const {SAVE_KEY,RESET_KEY,SAVE_REVISION}=await import('../src/progression.js');
  const seed=normalizeProfile({body:'vesper',palette:0,credits:10000,claimedMilestones:['season-6'],ownedBodies:['stock','fastback','coupe','vesper'],owned:{aero:2,handling:2},equipped:{aero:1,handling:1}});
  const browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader']});
  const context=await browser.newContext({viewport:{width:1440,height:1000}}),errors=[];
  const init=({seed,SAVE_KEY,RESET_KEY,SAVE_REVISION})=>{
    if(!sessionStorage.getItem('vesper-aero-seeded')){localStorage.setItem(RESET_KEY,SAVE_REVISION);localStorage.setItem(SAVE_KEY,JSON.stringify(seed));sessionStorage.setItem('vesper-aero-seeded','yes');}
  };
  await context.addInitScript(init,{seed,SAVE_KEY,RESET_KEY,SAVE_REVISION});
  await context.route('**/main.js*',async route=>{
    const response=await route.fetch(),source=await response.text();
    await route.fulfill({response,body:source.replace('startButton.disabled = false;',`globalThis.__aeroQA={profile,updateProfile,get tune(){return tune},get race(){return race},get mode(){return mode},part(key,level){const result=setPart(profile,key,level);updateProfile();return result;}};startButton.disabled = false;`)});
  });
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.stack));
  const ready=p=>p.waitForFunction(()=>!document.querySelector('#start-race').disabled,null,{timeout:120000});
  const card=p=>p.locator('.part').filter({has:p.locator('#part-aero')});
  const locked=async p=>{
    assert.ok(await p.locator('#part-aero').isDisabled());assert.equal(await p.locator('#part-aero').inputValue(),'7');
    assert.equal(await card(p).locator('button').textContent(),'MAX UPGRADED');assert.ok(await card(p).locator('button').isDisabled());
    assert.equal(await card(p).locator('.part-stages .equipped').count(),7);
    assert.ok(await p.locator('#part-handling').isEnabled(),'other upgrades must remain available');
  };
  const fit=async id=>{
    await page.click('#open-body-shop');await page.click(`[data-body="${id}"] [data-equip]`);await page.click('[data-hub-close]');
  };
  try{
    await page.goto('http://127.0.0.1:5174/');await ready(page);await page.click('[data-garage="upgrades"]');await locked(page);
    assert.equal(await page.evaluate(()=>__aeroQA.tune.aero),7);
    for(const level of [0,3,7])assert.equal(await page.evaluate(level=>__aeroQA.part('aero',level),level),false);
    await locked(page);await card(page).scrollIntoViewIfNeeded();await page.screenshot({path:'artifacts/vesper-max-aero-desktop.png'});
    const bodies=[];
    for(const id of ['stock','fastback','coupe']){
      await fit(id);assert.ok(await page.locator('#part-aero').isEnabled());assert.ok(await card(page).locator('button').isEnabled());
      assert.equal(await page.locator('#part-aero').inputValue(),'1');assert.equal(await page.evaluate(()=>__aeroQA.tune.aero),1);
      await page.selectOption('#part-aero','0');assert.equal(await page.evaluate(()=>__aeroQA.tune.aero),0);
      await page.selectOption('#part-aero','1');bodies.push(id);
    }
    await fit('vesper');await locked(page);await page.reload();await ready(page);await page.click('[data-garage="upgrades"]');await locked(page);
    const saved=await page.evaluate(()=>({aero:__aeroQA.tune.aero,owned:__aeroQA.profile.owned.aero,fitted:__aeroQA.profile.equipped.aero,credits:__aeroQA.profile.credits}));
    assert.deepEqual(saved,{aero:7,owned:2,fitted:1,credits:10000});
    await page.setViewportSize({width:390,height:844});await card(page).scrollIntoViewIfNeeded();await page.screenshot({path:'artifacts/vesper-max-aero-mobile.png'});
    assert.ok(await card(page).evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    await page.setViewportSize({width:1440,height:1000});await page.click('[data-garage="quick"]');await page.click('#start-race');
    await page.waitForFunction(()=>__aeroQA.mode==='race',null,{timeout:120000});
    const race=await page.evaluate(()=>({body:__aeroQA.race.player.driver.body,aero:__aeroQA.race.player.tune.aero,downforce:__aeroQA.race.player.tune.downforce}));
    assert.equal(race.body,'vesper');assert.equal(race.aero,7);assert.equal(race.downforce,7*.049);
    const offline=await browser.newContext({offline:true,viewport:{width:1280,height:900}});
    await offline.addInitScript(init,{seed,SAVE_KEY,RESET_KEY,SAVE_REVISION});
    const release=await offline.newPage();release.on('pageerror',e=>errors.push(e.stack));await release.goto(pathToFileURL(path.resolve('dist/index.html')).href);await ready(release);
    await release.click('[data-garage="upgrades"]');await locked(release);await card(release).scrollIntoViewIfNeeded();
    await release.screenshot({path:'artifacts/vesper-max-aero-offline.png'});
    assert.deepEqual(errors,[]);const report={passed:true,vesperFixedMax:true,otherBodies:bodies,saved,race,mobile:true,offline:true,errors};
    fs.writeFileSync('artifacts/vesper-max-aero-report.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
