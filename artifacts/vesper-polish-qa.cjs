const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');

(async()=>{
  const {normalizeProfile,EVENTS}=await import('../src/profile.js');
  const {SAVE_KEY,RESET_KEY,SAVE_REVISION}=await import('../src/progression.js');
  const parts={handling:7,engine:7,acceleration:7,aero:7,turbo:7,nitro:7,supercharger:7};
  const seed=normalizeProfile({credits:20000,owned:parts,equipped:{...parts,aero:0,turbo:0,nitro:0,supercharger:0},body:'coupe',palette:4,
    ownedBodies:['stock','fastback','coupe'],records:EVENTS.map(e=>({rank:1,time:180,course:e.course,stars:7}))});
  const browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader']});
  const context=await browser.newContext({viewport:{width:1440,height:1000}}),errors=[],cases=[];
  await context.addInitScript(({seed,SAVE_KEY,RESET_KEY,SAVE_REVISION})=>{
    if(!localStorage.getItem('vesper-polish-test')){localStorage.setItem(RESET_KEY,SAVE_REVISION);localStorage.setItem(SAVE_KEY,JSON.stringify(seed));localStorage.setItem('vesper-polish-test','yes');}
  },{seed,SAVE_KEY,RESET_KEY,SAVE_REVISION});
  await context.route('**/main.js*',async route=>{
    const response=await route.fetch(),source=await response.text();
    await route.fulfill({response,body:source.replace('startButton.disabled = false;',`globalThis.__polishQA={profile,updateProfile,get race(){return race},get mode(){return mode},get views(){return views},
      finish(){race.cars.forEach((car,i)=>Object.assign(car,{finishTime:race.time+i+1,finished:true,lap:race.laps}));runRace(0);}}; startButton.disabled = false;`)});
  });
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.stack));
  const ready=p=>p.waitForFunction(()=>!document.querySelector('#start-race').disabled,null,{timeout:60000});
  const upgrades=async()=>{await page.click('[data-garage="upgrades"]');await page.locator('#open-body-shop').scrollIntoViewIfNeeded();};
  const bodyShop=async()=>{await upgrades();await page.click('#open-body-shop');};
  const careerDesk=async tab=>{await page.click('[data-garage="career"]');await page.click(`[data-open-career="${tab}"]`);};
  const profile=()=>page.evaluate(()=>JSON.parse(JSON.stringify(__polishQA.profile)));
  const pixels=()=>page.locator('#body-shop-thumb').evaluate(c=>{
    const a=c.getContext('2d').getImageData(0,0,c.width,c.height).data,colors=new Set();
    for(let i=0;i<a.length;i+=16)colors.add([a[i],a[i+1],a[i+2]].join(','));return{colors:colors.size,image:c.toDataURL()};
  });
  try{
    await page.goto('http://127.0.0.1:5174/');await ready(page);await upgrades();
    const initial=await pixels();assert.ok(initial.colors>30,'Car Body entry must contain a rendered car');
    const layout=await page.locator('#open-body-shop').evaluate(button=>{
      const canvas=button.querySelector('canvas').getBoundingClientRect(),text=button.querySelector('strong').getBoundingClientRect();
      return{previewRight:canvas.right,labelLeft:text.left,label:button.querySelector('strong').textContent};
    });
    assert.equal(layout.label,'CAR BODY');assert.ok(layout.previewRight<layout.labelLeft);
    await page.screenshot({path:'artifacts/body-shop-entry-desktop.png'});await page.click('#open-body-shop');
    assert.equal(await page.locator('#driver-hub [data-hub-tab], #driver-hub [data-career-tab]').count(),0);
    assert.equal(await page.locator('#driver-hub #milestone-cards, #driver-hub #sponsor-cards').count(),0);
    for(const body of ['stock','fastback','coupe','vesper']){
      await page.click(`[data-body="${body}"] [data-preview]`);assert.ok(await page.locator('#body-preview').evaluate(c=>c.width>100));
    }
    assert.ok(await page.locator('[data-body="vesper"] [data-equip]').isDisabled());await page.click('[data-hub-close]');
    await careerDesk('milestones');assert.ok(await page.locator('#driver-hub').isHidden());assert.ok(await page.locator('#career-office').isVisible());
    const credits=(await profile()).credits;await page.click('[data-milestone="season-6"] button');
    assert.equal((await profile()).credits,credits+6000);assert.ok((await profile()).ownedBodies.includes('vesper'));
    assert.match(await page.locator('#career-office-status').textContent(),/Vesper/);
    await page.click('[data-career-tab="sponsors"]');await page.click('[data-contract="finish"] button');assert.equal((await profile()).activeContract,'finish');
    await page.screenshot({path:'artifacts/career-desk-sponsors-desktop.png'});await page.click('[data-career-close]');
    await bodyShop();await page.click('[data-body="vesper"] [data-equip]');assert.equal((await profile()).body,'vesper');await page.click('[data-hub-close]');
    const next=await pixels();assert.notEqual(next.image,initial.image);assert.match(await page.locator('#body-shop-current').textContent(),/Vesper/);
    assert.equal(await page.locator('#caption-kit').textContent(),'VESPER R6');
    await page.reload();await ready(page);assert.equal((await profile()).body,'vesper');assert.equal((await profile()).activeContract,'finish');
    for(const stage of [0,3,7]){
      await page.evaluate(stage=>{__polishQA.profile.equipped.aero=stage;__polishQA.updateProfile();},stage);
      await bodyShop();
      for(let angle=0;angle<13;angle++){
        if([0,3,6,9,12].includes(angle))await page.locator('.body-preview-wrap').screenshot({path:`artifacts/vesper-polished-stage${stage}-angle${angle}.png`});
        if(angle<12)await page.click('#body-turn-right');
      }
      for(let angle=0;angle<12;angle++)await page.click('#body-turn-left');
      const metrics=await page.evaluate(()=>{
        let invalid=0,meshes=0,triangles=0;__polishQA.views[0].root.traverse(m=>{if(!m.isMesh)return;meshes++;
          for(const a of Object.values(m.geometry.attributes))for(const n of a.array)if(!Number.isFinite(n))invalid++;
          triangles+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3;});return{invalid,meshes,triangles};
      });
      assert.equal(metrics.invalid,0);assert.ok(metrics.meshes<100);cases.push({stage,...metrics});await page.click('[data-hub-close]');
    }
    for(const viewport of [{width:390,height:844},{width:360,height:640},{width:320,height:568},{width:844,height:390}]){
      await page.setViewportSize(viewport);await upgrades();
      const entry=await page.locator('#open-body-shop').boundingBox();assert.ok(entry.y>=0&&entry.y+entry.height<=viewport.height+1,'visible upgrade entry at '+viewport.width);
      assert.ok((await pixels()).colors>30);await page.screenshot({path:`artifacts/body-shop-entry-${viewport.width}.png`});
      await page.click('#open-body-shop');assert.ok(await page.locator('#driver-hub').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
      await page.click('[data-body="vesper"] [data-preview]');await page.screenshot({path:`artifacts/body-shop-polished-${viewport.width}.png`});
      await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>document.activeElement.id),'open-body-shop');
      for(const tab of ['milestones','sponsors']){
        await careerDesk(tab);assert.ok(await page.locator('#career-office').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
        const controls=page.locator(`[data-career-section="${tab}"] button`);await controls.last().scrollIntoViewIfNeeded();
        await page.screenshot({path:`artifacts/career-${tab}-${viewport.width}.png`});await page.click('[data-career-close]');
      }
      await page.click('#choose-stock');const start=await page.locator('#start-career').boundingBox();assert.ok(start.y>=0&&start.y+start.height<=viewport.height+1);
    }
    await page.setViewportSize({width:1440,height:1000});await page.click('[data-garage="quick"]');await page.click('#start-race');
    await page.waitForFunction(()=>__polishQA.mode==='race',null,{timeout:60000});await page.keyboard.down('w');
    await page.waitForFunction(()=>__polishQA.race.time>3,null,{timeout:60000});await page.keyboard.up('w');await page.keyboard.down('Space');
    await page.waitForFunction(()=>__polishQA.views[0].brakeMaterial.emissiveIntensity>1);await page.screenshot({path:'artifacts/vesper-polished-race.png'});
    await page.keyboard.up('Space');await page.evaluate(()=>__polishQA.finish());const finished=(await profile()).credits;
    await page.click('#watch-replay');await page.click('#replay-play');await page.selectOption('#replay-camera','orbit');
    await page.locator('#replay-seek').evaluate(e=>{e.value=e.max*.6;e.dispatchEvent(new Event('input',{bubbles:true}));});await page.screenshot({path:'artifacts/vesper-polished-replay.png'});
    await page.click('#replay-exit');assert.equal((await profile()).credits,finished);await page.click('#back-garage');
    const offline=await browser.newContext({offline:true,viewport:{width:390,height:844}});
    await offline.addInitScript(({SAVE_KEY,RESET_KEY,SAVE_REVISION})=>{localStorage.setItem(RESET_KEY,SAVE_REVISION);localStorage.setItem(SAVE_KEY,JSON.stringify({body:'vesper',palette:9,claimedMilestones:['season-6']}));},{SAVE_KEY,RESET_KEY,SAVE_REVISION});
    const release=await offline.newPage();release.on('pageerror',e=>errors.push(e.stack));await release.goto(pathToFileURL(path.resolve('index.html')).href);await ready(release);
    await release.click('[data-garage="upgrades"]');await release.click('#open-body-shop');assert.equal(await release.locator('#driver-hub #sponsor-cards').count(),0);
    await release.screenshot({path:'artifacts/vesper-polished-offline.png'});await release.click('[data-hub-close]');
    await release.click('[data-garage="career"]');await release.click('[data-open-career="milestones"]');assert.ok(await release.locator('#career-office').isVisible());
    assert.deepEqual(errors,[]);
    const report={passed:true,bodyEntryLeftPreview:true,bodyShopSeparate:true,careerMilestonesAndSponsors:true,claimAndContractSaved:true,thumbnailTracksFittedBody:true,stages:cases,viewports:4,brakeLights:true,replay:true,offline:true,errors};
    fs.writeFileSync('artifacts/vesper-polish-report.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
