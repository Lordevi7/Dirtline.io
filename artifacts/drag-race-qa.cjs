const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');

async function checkFinishMarker(page, distance) {
  const map = await page.locator('#minimap').evaluate((canvas, metres) => {
    const track = __dragQA.race.track;
    const ctx = canvas.getContext('2d');
    function whitePixels(at) {
      const x = Math.round((20 + (at - track.start) / (track.end - track.start) * 296) * canvas.width / 336);
      const rgba = ctx.getImageData(x - 4, Math.floor(canvas.height / 2) - 11, 9, 22).data;
      let count = 0;
      for (let i = 0; i < rgba.length; i += 4) {
        if (rgba[i] > 244 && rgba[i + 1] > 244 && rgba[i + 2] > 244 && rgba[i + 3] > 240) count++;
      }
      return count;
    }
    return { sharp: canvas.width === canvas.clientWidth * 2, finish: whitePixels(metres), other: whitePixels(metres === 201 ? 402 : 201) };
  }, distance);
  assert.ok(map.sharp && map.finish >= 12 && map.other === 0, 'Misplaced or blurry finish marker: ' + JSON.stringify(map));
}

(async()=>{
 const {normalizeProfile}=await import('../src/profile.js'),{SAVE_KEY}=await import('../src/progression.js');
 const browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader']});
 const context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:2}),errors=[],checks=[];
 await context.addInitScript(({key,seed})=>{if(!localStorage.getItem('drag-qa-seed')){localStorage.setItem(key,JSON.stringify(seed));localStorage.setItem('drag-qa-seed','1');}},{key:SAVE_KEY,seed:normalizeProfile({credits:10000})});
 await context.route('**/main.js*',async route=>{
  const response=await route.fetch(),source=await response.text();
  await route.fulfill({response,body:`import {dragBotInput as qaBot} from '/drag-race.js';\n`+source.replace('startButton.disabled = false;',`
   globalThis.__dragQA={profile,startRace,showGarage,pause,resume,keys,
    get race(){return race},get world(){return world},get mode(){return mode},freeze(){mode='paused'},
    advance(until,max=16000){
     for(let i=0;i<max&&!until(race);i++){rememberRenderPoses(race.cars);stepRace(race,qaBot(race,race.player),STEP);}
     runRace(0);for(const c of race.cars)poseCar(views[c.index],c,0,true);chase(0,true);renderer.render(world.scene,camera);
    },
    burnout(){keys.add('KeyW');keys.add('Space');for(let i=0;i<190;i++)runRace(STEP);keys.clear();},
    paint(){runRace(0);renderer.render(world.scene,camera)},
    setRaceMode(){mode='race'},refresh(){competitiveUI.refresh()}
   };startButton.disabled = false;`)});
 });
 const page=await context.newPage();page.on('pageerror',e=>{errors.push(e.stack);console.error(e.stack)});
 page.on('console',m=>{if(m.type()==='error')console.error(m.text())});
 try{
  await page.goto(process.env.DIRTLINE_URL || 'http://127.0.0.1:5176/');
  await page.waitForFunction(()=>globalThis.__dragQA&&!document.querySelector('#start-race').disabled,null,{timeout:60000});
  await page.click('[data-garage="career"]');
  assert.equal(await page.locator('[data-division="drag"]').count(),1);
  assert.equal(await page.locator('[data-division="drag201"],[data-division="drag402"]').count(),0);
  await page.locator('[data-division="drag"]').click();
  const choices=page.locator('[data-drag-distance]');assert.equal(await choices.count(),2);
  const left=await choices.nth(0).boundingBox(),right=await choices.nth(1).boundingBox();assert.ok(left.x<right.x);
  await page.screenshot({path:'artifacts/drag-distance-desktop.png'});
  await page.click('[data-drag-distance="drag201"]');
  const main=await page.locator('.drag-event-main').boundingBox(),rules=await page.locator('.drag-rules').boundingBox();assert.ok(main.x<rules.x);
  assert.match(await page.locator('.drag-map-preview').getAttribute('aria-label'),/Straight 201 meter/);
  assert.match(await page.locator('.drag-rules').textContent(),/False starts disqualify/);
  await page.screenshot({path:'artifacts/drag-rules-desktop.png'});
  await page.click('[data-drag-start]');await page.evaluate(()=>__dragQA.freeze());
  assert.equal(await page.evaluate(()=>__dragQA.profile.credits),9800);
  assert.equal(await page.evaluate(()=>__dragQA.race.cars.length),2);
  assert.deepEqual(await page.evaluate(()=>{
    const t=__dragQA.race.track;
    return {id:t.course.id,open:t.open,sceneUsesTrack:__dragQA.world.track===t,straight:t.samples.every(p=>p.z===0&&p.curve===0),start:t.sample(0).x,finish:t.sample(201).x};
  }),{id:'drag-strip',open:true,sceneUsesTrack:true,straight:true,start:0,finish:201});
  assert.equal(await page.locator('#map-kind').textContent(),'DRAG STRIP');
  await checkFinishMarker(page,201);
  assert.equal(await page.locator('#race-distance-label').textContent(),'DISTANCE');
  assert.equal(await page.locator('.race-delta').isVisible(),false);
  await page.evaluate(()=>{__dragQA.burnout();__dragQA.paint()});
  assert.equal(await page.evaluate(()=>__dragQA.race.player.burnoutSeconds),2);
  assert.equal(await page.evaluate(()=>__dragQA.race.player.progress),-22);
  checks.push('shared distance selector, desktop rules layout, paid entry, keyboard burnout');
  await page.evaluate(()=>__dragQA.advance(r=>r.drag.phase==='armed'));
  assert.equal(await page.locator('#drag-hud').getAttribute('data-phase'),'armed');
  assert.equal(await page.locator('#mode-live').isVisible(),false);
  assert.equal(await page.locator('#drag-hud').isVisible(),true);
  assert.equal(await page.locator('.drag-light-row i').count(),5);
  await page.screenshot({path:'artifacts/drag-staged-desktop.png'});
  const before=await page.evaluate(()=>{__dragQA.setRaceMode();__dragQA.pause();return {time:__dragQA.race.time,green:__dragQA.race.drag.greenAt}});
  await page.waitForTimeout(250);
  assert.deepEqual(await page.evaluate(()=>({time:__dragQA.race.time,green:__dragQA.race.drag.greenAt})),before);
  await page.evaluate(()=>{__dragQA.resume();__dragQA.freeze();__dragQA.advance(r=>r.drag.phase==='racing')});
  assert.equal(await page.locator('#drag-hud').getAttribute('data-phase'),'racing');
  const colors=await page.locator('.drag-light-row i').evaluateAll(nodes=>nodes.map(n=>getComputedStyle(n).backgroundColor));
  assert.equal(new Set(colors).size,1);assert.equal(colors[0],'rgb(141, 255, 86)');
  await page.screenshot({path:'artifacts/drag-green-desktop.png'});
  await page.evaluate(()=>__dragQA.advance(r=>r.time-r.drag.greenAt>1.2));
  assert.equal(await page.locator('#drag-hud').isVisible(),false);
  assert.equal(await page.locator('#mode-live').isVisible(),true);
  await page.evaluate(()=>__dragQA.advance(r=>r.complete));
  assert.match(await page.locator('#result-summary').textContent(),/Reaction.*Elapsed/);
  checks.push('physical staging, five lights turn green together, pause preserves timer, 201 m timed result');
  // Re-entering an active attempt is rejected without a second debit.
  await page.evaluate(()=>{__dragQA.showGarage();__dragQA.startRace(0,null,'race',null,'drag402');const balance=__dragQA.profile.credits;__dragQA.startRace(0,null,'race',null,'drag402');if(__dragQA.profile.credits!==balance)throw Error('Duplicate entry charge');__dragQA.freeze()});
  await checkFinishMarker(page,402);
  await page.evaluate(()=>__dragQA.advance(r=>r.complete));
  assert.equal(await page.evaluate(()=>__dragQA.race.competitive.distance),402);
  assert.deepEqual(await page.evaluate(()=>({id:__dragQA.world.track.course.id,open:__dragQA.world.track.open,finish:__dragQA.world.track.sample(402).x})),{id:'drag-strip',open:true,finish:402});
  assert.match(await page.locator('#result-summary').textContent(),/Reaction.*Elapsed/);
  checks.push('201 m and 402 m both render the straight strip, correct distance HUD, 402 m full race and duplicate-start protection');
  await page.evaluate(()=>{__dragQA.showGarage();__dragQA.profile.credits=199;__dragQA.refresh()});
  await page.click('[data-garage="career"]');await page.click('[data-division="drag"]');await page.click('.drag-back');await page.click('[data-drag-distance="drag201"]');
  assert.equal(await page.locator('[data-drag-start]').isDisabled(),true);
  for(const viewport of [{width:390,height:844},{width:844,height:390}]){
   await page.setViewportSize(viewport);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   if(viewport.width<800){const a=await page.locator('.drag-event-main').boundingBox(),b=await page.locator('.drag-rules').boundingBox();assert.ok(b.y>a.y);}
   await page.screenshot({path:`artifacts/drag-rules-${viewport.width}.png`});
  }
  checks.push('insufficient funds, portrait and landscape layout');
  assert.deepEqual(errors,[]);fs.writeFileSync('artifacts/drag-race-qa.json',JSON.stringify({checks,errors},null,2));
  console.log(JSON.stringify({checks,errors},null,2));
 }catch(e){console.error(await page.locator('#startup-error').textContent().catch(()=>''));await page.screenshot({path:'artifacts/drag-qa-failure.png'});throw e;}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
