const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');
(async()=>{
 const {normalizeProfile}=await import('../src/profile.js'),{SAVE_KEY}=await import('../src/progression.js');
 const {ENGINE_SERIES,COMPETITIVE_EVENTS,COMPETITIVE_MAPS}=await import('../src/competitive-events.js');
 const browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader']});
 const context=await browser.newContext({viewport:{width:1440,height:1000}}),errors=[],checks=[];
 await context.addInitScript(({key,seed})=>{
   if(!localStorage.getItem('engine-series-qa-seed')){localStorage.setItem(key,JSON.stringify(seed));localStorage.setItem('engine-series-qa-seed','1');}
 },{key:SAVE_KEY,seed:normalizeProfile({credits:100000})});
 await context.route('**/main.js*',async route=>{
   const response=await route.fetch(),source=await response.text();
   await route.fulfill({response,body:source.replace('startButton.disabled = false;',`globalThis.__qa={profile,startRace,showGarage,competitiveUI,updateProfile,save(){saveProfile(profile)},get race(){return race},get mode(){return mode},freeze(){mode='paused'},finish(){mode='race';race.time=100;for(const c of race.cars){c.finished=true;c.finishTime=100+c.index;}runRace(0)},bridgeView(){const p=race.track.sample(race.track.length*.2725);camera.position.set(p.x+75,p.y+54,p.z+78);camera.lookAt(p.x,p.y-4,p.z);world.focus(p.x,p.z);renderer.render(world.scene,camera)}};startButton.disabled = false;`)});
 });
 const page=await context.newPage();page.on('pageerror',e=>{errors.push(e.stack);console.error(e.stack);});
 async function ready(){await page.waitForFunction(()=>globalThis.__qa&&!document.querySelector('#start-race').disabled,null,{timeout:60000});}
 async function hub(){await page.click('[data-garage="career"]');await page.click('[data-division="engines"]');}
 try{
   await page.goto('http://127.0.0.1:5178/');await ready();await hub();
   assert.equal(await page.locator('[data-engine-series]').count(),5);
   assert.ok(await page.locator('[data-series-start]').isEnabled());
   assert.equal(await page.locator('.engine-series-schedule li').count(),5);
   for(const id of ['rotary','v','w','flat']){
     await page.click(`[data-engine-series="${id}"]`);assert.ok(await page.locator('[data-series-start]').isDisabled());assert.match(await page.locator('[data-series-status]').textContent(),/Unlock/);
     const before=await page.evaluate(()=>__qa.race?.championshipId??null);
     await page.evaluate(id=>__qa.startRace(0,null,'race',null,id),id);assert.equal(await page.evaluate(()=>__qa.race?.championshipId??null),before);
   }
   checks.push('locked engines cannot enter through the menu or direct race entry; all five families appear in the combined hub');
   await page.click('[data-engine-series="inline"]');await page.screenshot({path:'artifacts/engine-series-desktop.png',fullPage:true});
   await page.evaluate(()=>{__qa.profile.ownedEngines=['inline','rotary','v','w','flat'];__qa.competitiveUI.refresh();});
   for(const id of ENGINE_SERIES){
     await page.evaluate(id=>{__qa.profile.engineType=id;__qa.updateProfile();__qa.competitiveUI.refresh();},id);
     await page.click(`[data-engine-series="${id}"]`);await page.locator('[data-series-start]').click();await page.evaluate(()=>__qa.freeze());
     for(let round=0;round<5;round++){
       const expected=COMPETITIVE_EVENTS[id].maps[round];
       const actual=await page.evaluate(()=>({id:__qa.race.track.course.id,laps:__qa.race.laps,round:__qa.race.seriesRound,engines:__qa.race.cars.map(c=>c.tune.powertrain.id),skill:__qa.race.opponents.skill}));
       console.log(`${id} round ${round+1}: ${actual.id}`);
       assert.equal(actual.id,expected);assert.equal(actual.laps,3);assert.equal(actual.round,round);assert.ok(actual.engines.every(engine=>engine===id));assert.ok(Number.isFinite(actual.skill));
       if(round===4){
         assert.match(await page.locator('#race-event').textContent(),/FINALE \/ 5/);
         assert.match(await page.locator('#mode-live').textContent(),new RegExp(COMPETITIVE_MAPS.find(map=>map.id===expected).name));
         if(id==='inline'){await page.evaluate(()=>__qa.bridgeView());await page.screenshot({path:'artifacts/engine-series-crossover.png'});}
       }
       await page.evaluate(()=>__qa.finish());
       assert.equal(await page.evaluate(id=>__qa.profile.competitive.championships[id].results.length,id),round+1);
       assert.equal(await page.evaluate(id=>__qa.profile.competitive.championships[id].paid,id),round===4?3000:0);
       assert.equal(await page.locator('#next-career').isVisible(),round<4);
       if(round<4){
         if(id==='rotary'&&round===2){
           await page.click('#back-garage');await page.reload();await ready();await hub();await page.click('[data-engine-series="rotary"]');
           assert.match(await page.locator('[data-series-start]').textContent(),/ROUND 4/);await page.locator('[data-series-start]').click();
         }else await page.click('#next-career');
         await page.evaluate(()=>__qa.freeze());
       }
     }
     await page.click('#back-garage');await hub();
   }
   checks.push('all 25 actual race setups use the right map, family and three laps; fifth-race finale HUD, saved reload into round four, next-round flow and finale-only podium rewards');
   await page.evaluate(()=>{__qa.profile.engineType='inline';__qa.competitiveUI.refresh();});
   await page.click('[data-engine-series="inline"]');
   for(const viewport of [{width:390,height:844},{width:844,height:390}]){
     await page.setViewportSize(viewport);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
     await page.locator('[data-engine-series="flat"]').click();
     assert.ok(await page.locator('[data-series-start]').isDisabled(),'different fitted engine must block a fresh series');
     await page.screenshot({path:`artifacts/engine-series-mobile-${viewport.width}.png`,fullPage:true});
   }
   checks.push('portrait and landscape menus remain within the viewport and enforce fitting the dedicated engine');
   assert.deepEqual(errors,[]);fs.writeFileSync('artifacts/engine-series-qa.json',JSON.stringify({checks,errors},null,2));console.log(JSON.stringify({checks,errors},null,2));
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
