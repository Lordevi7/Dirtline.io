const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');
(async()=>{
  const {normalizeProfile}=await import('../src/profile.js');
  const {SAVE_KEY,RESET_KEY,SAVE_REVISION}=await import('../src/progression.js');
  const parts={handling:7,engine:7,acceleration:7,aero:7,turbo:7,nitro:7,supercharger:7};
  const seed=normalizeProfile({body:'vesper',palette:9,credits:20000,claimedMilestones:['season-6'],ownedBodies:['stock','fastback','coupe','vesper'],owned:parts,equipped:{...parts,aero:0}});
  const browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader']});
  const context=await browser.newContext({viewport:{width:1440,height:1000}}),errors=[];
  await context.addInitScript(({seed,SAVE_KEY,RESET_KEY,SAVE_REVISION})=>{
    if(!sessionStorage.getItem('evo-qa-seeded')){localStorage.setItem(RESET_KEY,SAVE_REVISION);localStorage.setItem(SAVE_KEY,JSON.stringify(seed));sessionStorage.setItem('evo-qa-seeded','yes');}
  },{seed,SAVE_KEY,RESET_KEY,SAVE_REVISION});
  await context.route('**/main.js*',async route=>{
    const response=await route.fetch(),source=await response.text();
    await route.fulfill({response,body:source.replace('startButton.disabled = false;',`globalThis.__evoQA={profile,updateProfile,get race(){return race},get views(){return views},get mode(){return mode},finish(){race.cars.forEach((car,i)=>Object.assign(car,{finishTime:race.time+i+1,finished:true,lap:race.laps}));runRace(0);}};startButton.disabled = false;`)});
  });
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.stack));
  const ready=p=>p.waitForFunction(()=>!document.querySelector('#start-race').disabled,null,{timeout:120000});
  const bodyShop=async()=>{await page.click('[data-garage="upgrades"]');await page.click('#open-body-shop');};
  try {
    await page.goto('http://127.0.0.1:5174/');await ready(page);
    assert.equal(await page.evaluate(()=>__evoQA.profile.body),'vesper');
    assert.equal(await page.evaluate(()=>__evoQA.views[0].exhaustFlames.length),3);
    await page.screenshot({path:'artifacts/evo-game-garage.png'});
    await bodyShop();assert.equal(await page.locator('[data-body]').count(),4);
    for(const id of ['stock','fastback','coupe','vesper']) {
      await page.click(`[data-body="${id}"] [data-preview]`);
      assert.doesNotMatch(await page.locator('#body-preview-name').textContent(),/unavailable/);
    }
    await page.locator('.body-preview-wrap').screenshot({path:'artifacts/evo-game-body-shop.png'});
    await page.click('[data-hub-close]');
    await page.reload();await ready(page);assert.equal(await page.evaluate(()=>__evoQA.profile.body),'vesper');
    await page.click('[data-garage="quick"]');await page.click('#start-race');
    await page.waitForFunction(()=>__evoQA.mode==='race',null,{timeout:120000});
    await page.keyboard.down('w');await page.waitForFunction(()=>__evoQA.race.time>3,null,{timeout:120000});
    await page.keyboard.up('w');await page.keyboard.down('Space');
    await page.waitForFunction(()=>__evoQA.views[0].brakeMaterial.emissiveIntensity>1,null,{timeout:60000});
    const metrics=await page.evaluate(()=>{
      const view=__evoQA.views[0];let invalid=0;view.root.traverse(m=>{if(m.isMesh)for(const a of Object.values(m.geometry.attributes))for(const n of a.array)if(!Number.isFinite(n))invalid++;});
      return{invalid,exhausts:view.exhaustFlames.length,brakes:view.brakeMaterial.emissiveIntensity,speed:__evoQA.race.player.speed};
    });assert.equal(metrics.invalid,0);assert.equal(metrics.exhausts,3);
    await page.screenshot({path:'artifacts/evo-game-race.png'});await page.keyboard.up('Space');
    await page.evaluate(()=>__evoQA.finish());const credits=await page.evaluate(()=>__evoQA.profile.credits);
    await page.click('#watch-replay');await page.selectOption('#replay-camera','orbit');
    await page.locator('#replay-seek').evaluate(e=>{e.value=e.max*.65;e.dispatchEvent(new Event('input',{bubbles:true}));});
    await page.screenshot({path:'artifacts/evo-game-replay.png'});
    await page.click('#replay-exit');assert.equal(await page.evaluate(()=>__evoQA.profile.credits),credits);
    await page.click('#back-garage');await page.setViewportSize({width:390,height:844});await bodyShop();
    assert.ok(await page.locator('#driver-hub').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    await page.screenshot({path:'artifacts/evo-game-mobile.png'});
    const offline=await browser.newContext({offline:true,viewport:{width:1280,height:800}});
    await offline.addInitScript(({seed,SAVE_KEY,RESET_KEY,SAVE_REVISION})=>{localStorage.setItem(RESET_KEY,SAVE_REVISION);localStorage.setItem(SAVE_KEY,JSON.stringify(seed));},{seed,SAVE_KEY,RESET_KEY,SAVE_REVISION});
    const release=await offline.newPage();release.on('pageerror',e=>errors.push(e.stack));
    await release.goto(pathToFileURL(path.resolve('dist/index.html')).href);await ready(release);
    await release.click('[data-garage="upgrades"]');await release.click('#open-body-shop');
    assert.match(await release.locator('#body-preview-name').textContent(),/Vesper/);
    await release.screenshot({path:'artifacts/evo-game-offline.png'});
    assert.deepEqual(errors,[]);
    const report={passed:true,garage:true,fourBodies:true,saveReload:true,race:metrics,replay:true,mobile:true,offline:true,errors};
    fs.writeFileSync('artifacts/evo-game-report.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
