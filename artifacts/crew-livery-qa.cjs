const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');
(async () => {
  const browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader']});
  const errors=[],report=[];
  const context=await browser.newContext({viewport:{width:1440,height:960}});
  await context.addInitScript(()=>localStorage.setItem('dirtline.graphics.v1','low'));
  await context.route('**/main.js*',async route=>{
    const response=await route.fetch(); const source=await response.text();
    assert.ok(source.includes('startButton.disabled = false;'));
    await route.fulfill({response,body:source.replace('startButton.disabled = false;', 'globalThis.__featureQA = { profile, art, renderer, garage, menu, startRace, runRace, updateProfile, get race() { return race; }, get views() { return views; }, get mode() { return mode; } }; startButton.disabled = false;')});
  });
  const page=await context.newPage();page.on('pageerror',error=>errors.push(error.stack));
  const boot=async()=>{await page.goto('http://127.0.0.1:5183/');await page.waitForFunction(()=>window.__featureQA&&!document.querySelector('#start-race').disabled,{timeout:45000});};
  const finish=async order=>page.evaluate(order=>{
    const q=__featureQA,r=q.race;r.time=200;r.player.contactCount=0;r.player.offTrackTime=0;
    for(const car of r.cars){car.finishTime=180+order.indexOf(car.index);car.lap=r.laps;car.finished=true;}
    q.runRace(.016);
  },order);
  const geometry=async selector=>page.locator(selector).evaluate(el=>({scroll:el.scrollWidth,client:el.clientWidth,width:el.getBoundingClientRect().width}));
  try {
    await boot();
    await page.click('[data-garage="upgrades"]');
    await page.selectOption('#livery-stripe','twin');await page.selectOption('#livery-decal','bolt');
    await page.selectOption('#livery-wheel','gold');await page.selectOption('#livery-number-style','outline');
    await page.locator('#livery-color').evaluate(el=>{el.value='#66ddff';el.dispatchEvent(new Event('change',{bubbles:true}));});
    assert.deepEqual(await page.evaluate(()=>__featureQA.profile.livery),{stripe:'twin',decal:'bolt',wheel:'gold',numberStyle:'outline',stripeColor:'#66ddff'});
    await page.fill('#car-number','81');await page.click('#number-form button');
    await page.screenshot({path:'artifacts/crew-livery-desktop.png'});
    await page.click('#open-body-shop');await page.screenshot({path:'artifacts/crew-body-preview.png'});await page.keyboard.press('Escape');
    const geometryReport=await page.evaluate(async()=>{
      const {makeCarView,disposeCarView}=await import('/car.js');const {PALETTES,vehicleTune}=await import('/profile.js');
      const results=[];
      for(const body of ['stock','fastback','coupe','vesper']){
        const view=makeCarView({...PALETTES[0],number:'81',body,livery:__featureQA.profile.livery},__featureQA.art,vehicleTune({body}));
        let meshes=0,maps=0,valid=true;view.root.traverse(mesh=>{if(!mesh.isMesh)return;meshes++;if(mesh.material.map?.image?.getContext)maps++;for(const attribute of Object.values(mesh.geometry.attributes))for(const value of attribute.array)if(!Number.isFinite(value))valid=false;});
        results.push({body,meshes,maps,valid});disposeCarView(view,__featureQA.art);
      }return results;
    });
    assert.ok(geometryReport.every(body=>body.valid&&body.maps>=3));report.push({allBodyArtwork:geometryReport});
    await page.reload();await page.waitForFunction(()=>!!window.__featureQA);
    assert.equal(await page.evaluate(()=>__featureQA.profile.livery.stripe),'twin');assert.equal(await page.evaluate(()=>__featureQA.profile.number),'81');
    await page.click('[data-garage="career"]');await page.click('#choose-stock');await page.click('[data-open-career="rivals"]');
    assert.equal(await page.locator('[data-rival]').count(),5);await page.click('[data-rival="cruz"] button');
    assert.equal(await page.evaluate(()=>__featureQA.profile.rivalry.active),'cruz');
    await page.screenshot({path:'artifacts/crew-rivalries-desktop.png'});
    await page.click('[data-career-tab="team"]');await page.fill('#team-name','Gravel Works');await page.click('#team-name-form button');
    await page.click('[data-teammate="wynn"] button');assert.equal(await page.evaluate(()=>__featureQA.profile.team.teammate),'wynn');
    assert.equal(await page.evaluate(()=>__featureQA.profile.credits),0);assert.ok(await page.locator('[data-teammate="cruz"] button').isDisabled());
    await page.screenshot({path:'artifacts/crew-team-desktop.png'});
    await page.keyboard.press('Escape');await page.click('#start-career');
    assert.equal(await page.evaluate(()=>__featureQA.race.cars[4].driver.team),0);
    assert.equal(await page.evaluate(()=>__featureQA.race.cars[4].driver.livery.stripe),'twin');
    assert.equal(await page.evaluate(()=>__featureQA.race.cars[4].driver.number),'63');
    await finish([0,4,1,2,3,5]);assert.ok(await page.locator('#result-panel').isVisible());
    assert.equal(await page.evaluate(()=>__featureQA.profile.rivalry.records.cruz.stage),1);
    assert.match(await page.locator('#result-extra').textContent(),/175 team points/);
    assert.ok(await page.evaluate(()=>__featureQA.profile.team.results[0]));
    const credits=await page.evaluate(()=>__featureQA.profile.credits);
    await page.screenshot({path:'artifacts/crew-feature-results.png'});
    await page.click('#retry-race');await finish([0,4,1,2,3,5]);
    assert.match(await page.locator('#result-extra').textContent(),/best retained/);
    await page.click('#back-garage');
    await page.reload();await page.waitForFunction(()=>!!window.__featureQA);
    assert.equal(await page.evaluate(()=>__featureQA.profile.team.name),'Gravel Works');
    assert.equal(await page.evaluate(()=>__featureQA.profile.team.teammate),'wynn');
    assert.equal(await page.evaluate(()=>__featureQA.profile.rivalry.records.cruz.stage),1);
    await page.click('[data-garage="career"]');await page.click('#choose-stock');await page.click('[data-open-career="team"]');
    assert.match(await page.locator('#team-rounds').textContent(),/1\/10/);
    assert.match(await page.locator('#team-standings .player').textContent(),/175 PTS/);
    await page.selectOption('#team-season','2');assert.match(await page.locator('#team-rounds').textContent(),/0\/10/);
    report.push({desktop:'livery preview, all bodies, save reload, rival challenge payout, teammate hiring and real feature result integration passed',creditsAfterFirstFinish:credits});
    await page.keyboard.press('Escape');
    for(const viewport of [{width:390,height:844},{width:320,height:740},{width:844,height:390}]){
      await page.setViewportSize(viewport);await page.click('[data-open-career="rivals"]');
      const rivals=await geometry('#career-office');assert.ok(rivals.scroll<=rivals.client+1);
      await page.screenshot({path:'artifacts/crew-rivals-'+viewport.width+'.png'});
      await page.click('[data-career-tab="team"]');const team=await geometry('#career-office');assert.ok(team.scroll<=team.client+1);
      await page.screenshot({path:'artifacts/crew-team-'+viewport.width+'.png'});
      await page.keyboard.press('Escape');await page.click('[data-garage="upgrades"]');
      const grid=await geometry('.livery-grid');assert.ok(grid.scroll<=grid.client+1);
      for(const selector of ['#livery-stripe','#livery-wheel','#livery-number-style']){await page.locator(selector).scrollIntoViewIfNeeded();assert.ok(await page.locator(selector).isVisible());}
      await page.screenshot({path:'artifacts/crew-livery-'+viewport.width+'.png'});
      await page.click('[data-garage="career"]');report.push({viewport,rivals,team,livery:grid});
    }
    const offline=await context.newPage();offline.on('pageerror',error=>errors.push(error.stack));
    await offline.goto('file:///C:/Users/Student/Documents/Project/Rom/Dirtline%20v12/dist/index.html');
    await offline.waitForFunction(()=>!document.querySelector('#start-race').disabled,{timeout:45000});
    await offline.click('[data-garage="upgrades"]');await offline.selectOption('#livery-stripe','chevron');
    await offline.click('[data-garage="career"]');await offline.click('#choose-stock');await offline.click('[data-open-career="rivals"]');
    assert.equal(await offline.locator('[data-rival]').count(),5);await offline.keyboard.press('Escape');
    await offline.click('[data-open-career="team"]');await offline.click('[data-teammate="wynn"] button');
    assert.match(await offline.locator('[data-teammate="wynn"] button').textContent(),/RACING WITH YOU/);
    await offline.close();report.push({offline:'Built single-file game boots, edits liveries, opens rivalries and recruits a teammate without a server.'});
    assert.deepEqual(errors,[]);
    fs.writeFileSync('artifacts/crew-livery-report.json',JSON.stringify({passed:true,report,errors},null,2));console.log(JSON.stringify({passed:true,report,errors},null,2));
  }catch(error){await page.screenshot({path:'artifacts/crew-qa-failure.png'}).catch(()=>{});console.error(error);console.error({errors});process.exitCode=1;}
  finally{await browser.close();}
})();
