const assert=require('node:assert/strict');
const fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');
(async()=>{
  const {normalizeProfile}=await import('../src/profile.js');const {SAVE_KEY}=await import('../src/progression.js');
  const seed={...normalizeProfile({credits:50000,ownedBodies:['stock','fastback','coupe','ravager'],body:'coupe',owned:{engine:2,handling:2},equipped:{engine:2,handling:2}}),cameraView:'cockpit'};
  const browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader']});
  const ctx=await browser.newContext({viewport:{width:1440,height:900}}),errors=[],checks=[];
  await ctx.addInitScript(({seed,key})=>{if(!localStorage.getItem('evolution-seeded')){localStorage.setItem(key,JSON.stringify(seed));localStorage.setItem('evolution-seeded','yes');}},{seed,key:SAVE_KEY});
  const routeMain=async route=>{const response=await route.fetch(),source=await response.text();await route.fulfill({response,body:source.replace('startButton.disabled = false;',`globalThis.__evo={profile,updateProfile, startRace,runRace,showGarage,chase,stepRace,recover,renderer,camera,ghostStore,
      get race(){return race;},get mode(){return mode;},get views(){return views;},get modeScene(){return modeScene;},
      forceRace(){mode='race';world.setLights(true);},advance(dt){runRace(dt);chase(dt);renderer.render(world.scene,camera);},
      finish(){race.player.finishTime=Math.max(1,race.time);race.player.finished=true;runRace(0);},
      freeze(){mode='paused';redraw=false;},
      draw(){renderer.render(world.scene,camera);},
      pose(){for(const car of race.cars)poseCar(views[car.index],car,0,true);},
    };startButton.disabled = false;`)});};
  await ctx.route('**/main.js*',routeMain);
  const page=await ctx.newPage();page.on('pageerror',e=>{errors.push(e.stack);console.error(e.message);});
  try{
    await page.goto('http://127.0.0.1:5174/');await page.waitForFunction(()=>globalThis.__evo&&!document.getElementById('start-race').disabled,{timeout:60000});
    assert.equal(await page.evaluate(()=>__evo.profile.credits),50000);
    await page.selectOption('#solo-mode','drift');assert.match(await page.locator('#solo-mode-detail').textContent(),/NO DC PAYOUTS/);
    await page.click('#start-race');await page.waitForFunction(()=>__evo.mode==='race',null,{timeout:60000});
    assert.equal(await page.evaluate(()=>__evo.race.cars.length),1);
    await page.keyboard.press('c');await page.keyboard.down('w');await page.waitForTimeout(1500);await page.keyboard.down('d');await page.waitForTimeout(700);
    assert.equal(await page.locator('#toggle-camera').count(),0);
    assert.ok(await page.evaluate(()=>Math.abs(__evo.race.player.steer)>.2));
    assert.equal(await page.evaluate(()=>Object.hasOwn(__evo.profile,'cameraView')),false);
    await page.screenshot({path:'artifacts/evolution-chase-desktop.png'});await page.keyboard.up('d');await page.keyboard.up('w');
    const visible=await page.evaluate(()=>__evo.views[0].root.visible);assert.equal(visible,true,'player car is visible in chase');
    await page.evaluate(()=>{__evo.race.time=90;__evo.advance(.02);});await page.waitForFunction(()=>__evo.mode==='results');
    assert.equal(await page.evaluate(()=>__evo.profile.credits),50000);assert.equal(await page.evaluate(()=>__evo.profile.racesCompleted),0);
    assert.match(await page.locator('#result-summary').textContent(),/RECORDS AND MEDALS ONLY/);checks.push('drift menu, real steering, chase rendering, timed completion and zero rewards');
    await page.click('#watch-replay');assert.equal(await page.evaluate(()=>document.body.classList.contains('cockpit-view')),false);
    assert.ok(await page.evaluate(()=>__evo.views[0].root.visible));
    const replaySave=await page.evaluate(()=>JSON.stringify(__evo.profile));
    await page.click('#replay-photo');assert.ok(await page.locator('#photo-controls').isVisible());
    assert.equal(await page.evaluate(()=>document.body.classList.contains('cockpit-view')),false);
    await page.click('#photo-exit');assert.equal(await page.evaluate(()=>JSON.stringify(__evo.profile)),replaySave);
    await page.click('#replay-exit');await page.click('#back-garage');
    await page.reload();await page.waitForFunction(()=>globalThis.__evo&&!document.querySelector('#start-race').disabled);assert.equal(await page.evaluate(()=>Object.hasOwn(__evo.profile,'cameraView')),false);
    await page.evaluate(()=>{__evo.startRace(0);__evo.forceRace();});
    await page.waitForTimeout(250);await page.screenshot({path:'artifacts/evolution-chase-grid.png'});
    await page.evaluate(()=>{const p=__evo.race.player;const old=p.power.gear;__evo.stepRace(__evo.race,{throttle:1,steer:0,brake:0,reverse:0,gearShift:1},.011);p.power.manual=true;p.power.shiftTime=0;__evo.race.time=2;__evo.advance(.001);});
    for(const size of [{width:390,height:844},{width:844,height:390}]){
      await page.setViewportSize(size);await page.waitForTimeout(250);await page.screenshot({path:`artifacts/evolution-chase-${size.width}.png`});
      assert.equal(await page.locator('#toggle-camera').count(),0);assert.ok(await page.locator('#shift-up').isVisible());
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
    await page.keyboard.press('c');assert.equal(await page.evaluate(()=>document.body.classList.contains('cockpit-view')),false);assert.ok(await page.evaluate(()=>__evo.views[0].root.visible));
    checks.push('legacy camera preference removed, replay isolation, desktop/mobile chase view');
    await page.setViewportSize({width:1440,height:900});await page.evaluate(()=>__evo.showGarage());
    await page.click('[data-garage="career"]');await page.click('#choose-stock');
    assert.equal(await page.locator('#career-optional-objective option').count(),4);
    await page.selectOption('#career-optional-objective','noNitro');
    await page.click('#start-career');await page.evaluate(()=>__evo.forceRace());
    assert.equal(await page.evaluate(()=>__evo.race.laps),2);assert.equal(await page.evaluate(()=>__evo.race.objective),'noNitro');
    const beforeObjective=await page.evaluate(()=>__evo.profile.credits);
    await page.evaluate(()=>{__evo.race.time=200;__evo.finish();});assert.equal(await page.evaluate(()=>__evo.profile.objectiveAwarded[0]),true);
    assert.ok(await page.evaluate(()=>__evo.profile.credits)>beforeObjective+100);assert.match(await page.locator('#result-extra').textContent(),/100 DC/);
    await page.evaluate(()=>__evo.showGarage());
    await page.evaluate(()=>{__evo.startRace(0,0,'qualifying');__evo.forceRace();});assert.equal(await page.evaluate(()=>__evo.race.laps),1);await page.evaluate(()=>__evo.showGarage());
    for(const id of ['ghost','elimination','pursuit']){
      await page.evaluate(id=>{__evo.startRace(0,null,'race',null,id);__evo.forceRace();},id);await page.waitForTimeout(200);
      if(id==='pursuit')await page.screenshot({path:'artifacts/evolution-pursuit.png'});
      const beforeMode=await page.evaluate(()=>JSON.stringify({...__evo.profile,soloRecords:undefined}));
      await page.evaluate(id=>{
        const r=__evo.race,p=r.player,t=r.track;
        if(id==='ghost'){
          const point=t.sample(t.length-.08,0);r.time=300;
          Object.assign(p,{point,x:point.x,z:point.z,yaw:Math.atan2(-point.tx,-point.tz),vx:point.tx*18,vz:point.tz*18,speed:18,progress:3*t.length-.08,furthest:3*t.length-.08,lap:2,started:true,lastLapAt:210,ghostLapValid:true});
          Object.assign(r.solo,{lap:2,previousStarted:true,invalid:false,samples:[[0,point.x,point.y,point.z,p.yaw],[89,point.x,point.y,point.z,p.yaw]]});
        }else if(id==='elimination'){p.progress=p.furthest=10000;r.time=180;}
        else r.solo.bust=1;
        __evo.advance(.03);
      },id);
      await page.waitForFunction(()=>__evo.mode==='results');
      assert.equal(await page.evaluate(()=>JSON.stringify({...__evo.profile,soloRecords:undefined})),beforeMode,`${id} result changes no ordinary progress`);
      assert.ok(await page.locator('#result-reward').isHidden());
      await page.evaluate(()=>__evo.showGarage());
    }
    await page.click('[data-garage="upgrades"]');await page.click('[data-open-hub="bodies"]');assert.equal(await page.locator('.body-workshop').count(),3);
    await page.screenshot({path:'artifacts/evolution-bodywork.png'});await page.click('[data-hub-close]');
    checks.push('Career 2 laps, qualifying 1, selected objective and first-event award, all solo modes launch, body workshop');
    const stored=await page.evaluate(async()=>{
      const store=__evo.ghostStore,g={time:90,setup:'coupe / inline / test',samples:[[0,0,0,0,0],[90,1,1,1,1]]};
      await store.putBest(11,g);await store.putBest(11,{...g,time:100,samples:[[0,0,0,0,0],[100,1,1,1,1]]});const slower=await store.get(11);
      await store.putBest(11,{...g,time:80,samples:[[0,0,0,0,0],[80,1,1,1,1]]});return {slower:slower.time,faster:(await store.get(11)).time};
    });assert.deepEqual(stored,{slower:90,faster:80});checks.push('real IndexedDB ghost keeps faster valid lap and rejects slower replacement');
    checks.push('ghost valid-lap finish, elimination victory and pursuit bust reach results without ordinary progression');
    await page.evaluate(()=>{__evo.startRace(0);__evo.forceRace();__evo.freeze();});
    for(const body of ['stock','fastback','coupe','ravager']){
      await page.evaluate(body=>{__evo.showGarage();__evo.profile.body=body;__evo.updateProfile();__evo.startRace(0);__evo.forceRace();__evo.freeze();__evo.chase(0,true);__evo.draw();},body);
      await page.screenshot({path:`artifacts/evolution-body-${body}.png`});
    }
    await page.evaluate(()=>__evo.showGarage());
    const touch=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    await touch.route('**/main.js*',routeMain);await touch.addInitScript(({seed,key})=>localStorage.setItem(key,JSON.stringify(seed)),{seed,key:SAVE_KEY});
    const mobile=await touch.newPage();mobile.on('pageerror',e=>errors.push(e.stack));await mobile.goto('http://127.0.0.1:5174/');await mobile.waitForFunction(()=>globalThis.__evo&&!document.querySelector('#start-race').disabled);
    await mobile.click('#start-race');await mobile.waitForFunction(()=>__evo.mode==='race',null,{timeout:60000});assert.equal(await mobile.locator('#toggle-camera').count(),0);
    assert.ok(await mobile.locator('[data-drive-key="KeyW"]').isVisible());await mobile.tap('#toggle-transmission');assert.equal(await mobile.evaluate(()=>__evo.race.player.power.manual),true);
    await mobile.tap('#body-ability');await mobile.waitForFunction(()=>__evo.race.player.ability?.uses===1);
    const touchLayout=await mobile.evaluate(()=>{
      const dash=document.querySelector('#race-hud').getBoundingClientRect();
      return {overflow:document.documentElement.scrollWidth>innerWidth,controls:[...document.querySelectorAll('.touch-controls button,#shift-up,#shift-down')].map(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight;})};
    });assert.equal(touchLayout.overflow,false);assert.ok(touchLayout.controls.every(Boolean));
    await mobile.screenshot({path:'artifacts/evolution-chase-touch.png'});
    await mobile.emulateMedia({reducedMotion:'reduce'});await mobile.waitForTimeout(150);await mobile.screenshot({path:'artifacts/evolution-chase-reduced-motion.png'});
    await touch.close();checks.push('real touch viewport: chase, manual controls, signature button, on-screen bounds and reduced motion');
    assert.deepEqual(errors,[]);
    fs.writeFileSync('artifacts/evolution-browser-report.json',JSON.stringify({checks,errors},null,2));console.log(JSON.stringify({checks,errors},null,2));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
