const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');

(async()=>{
  const browser = await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader']});
  const context = await browser.newContext({viewport:{width:1440,height:1000}});
  const errors=[],cases=[];
  await context.route('**/main.js*',async route=>{
    const response=await route.fetch(),source=await response.text();
    await route.fulfill({response,body:source.replace('startButton.disabled = false;',`globalThis.__bodyQA={ profile,updateProfile,renderer, get views(){return views}, get race(){return race}, get mode(){return mode},
      finish(){race.cars.forEach((car,i)=>Object.assign(car,{finishTime:race.time+i+1,finished:true,lap:race.laps}));runRace(0);}
    }; startButton.disabled = false;`)});
  });
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.stack));
  const ready=p=>p.waitForFunction(()=>!document.querySelector('#start-race').disabled,null,{timeout:60000});
  const hub=async()=>{await page.click('[data-garage="upgrades"]');await page.click('[data-open-hub="bodies"]');};
  try{
    await page.goto('http://127.0.0.1:5174/');await ready(page);
    for(const stage of [0,7]){
      await page.evaluate(stage=>{
        const p=__bodyQA.profile;p.credits=25000;p.ownedBodies=['stock','fastback','coupe'];p.owned.aero=p.equipped.aero=stage;__bodyQA.updateProfile();
      },stage);
      await hub();
      for(const id of ['stock','fastback','coupe']){
        await page.click(`[data-body="${id}"] [data-preview]`);
        await page.locator('#body-preview').scrollIntoViewIfNeeded();
        await page.locator('.body-preview-wrap').screenshot({path:`artifacts/body-redesign-${id}-stage${stage}-front.png`});
        for(let i=0;i<7;i++)await page.click('#body-turn-right');
        await page.locator('.body-preview-wrap').screenshot({path:`artifacts/body-redesign-${id}-stage${stage}-rear.png`});
        for(let i=0;i<7;i++)await page.click('#body-turn-left');
        await page.click('[data-hub-close]');
        await page.evaluate(id=>{__bodyQA.profile.body=id;__bodyQA.updateProfile();},id);
        const geometry=await page.evaluate(()=>{
          const view=__bodyQA.views[0];let meshes=0,triangles=0,invalid=0;const extents={minY:Infinity,maxY:-Infinity};
          view.root.traverse(mesh=>{
            if(!mesh.isMesh)return;meshes++;const p=mesh.geometry.attributes.position;
            triangles+=(mesh.geometry.index?.count??p.count)/3;
            for(const attribute of Object.values(mesh.geometry.attributes))for(let i=0;i<attribute.array.length;i++)if(!Number.isFinite(attribute.array[i]))invalid++;
            if(mesh.parent===view.body.children[0])for(let i=0;i<p.count;i++){extents.minY=Math.min(extents.minY,p.getY(i));extents.maxY=Math.max(extents.maxY,p.getY(i));}
          });return{meshes,triangles,invalid,wheels:view.wheels.length,extents};
        });
        assert.equal(geometry.invalid,0);assert.equal(geometry.wheels,4);assert.ok(geometry.meshes<100);
        cases.push({body:id,stage,geometry});await hub();
      }
      await page.click('[data-hub-close]');
    }
    // Both new bodies retain distinct rear lights and geometry in races/replays.
    for(const id of ['fastback','coupe']){
      await page.evaluate(id=>{const p=__bodyQA.profile;p.body=id;p.owned.aero=p.equipped.aero=0;__bodyQA.updateProfile();},id);
      await page.click('[data-garage="quick"]');await page.click('#start-race');
      await page.waitForFunction(()=>__bodyQA.mode==='race',null,{timeout:60000});
      await page.keyboard.down('w');await page.waitForFunction(()=>__bodyQA.race.time>2,null,{timeout:60000});await page.keyboard.up('w');
      await page.keyboard.down('Space');await page.waitForTimeout(150);
      assert.ok(await page.evaluate(()=>__bodyQA.views[0].brakeMaterial.emissiveIntensity>1));
      await page.screenshot({path:`artifacts/body-redesign-${id}-race-braking.png`});await page.keyboard.up('Space');
      await page.evaluate(()=>__bodyQA.finish());await page.click('#watch-replay');await page.click('#replay-play');
      await page.locator('#replay-seek').evaluate(e=>{e.value=e.max*.6;e.dispatchEvent(new Event('input',{bubbles:true}));});
      assert.equal(await page.evaluate(()=>__bodyQA.race.player.driver.body),id);
      await page.screenshot({path:`artifacts/body-redesign-${id}-replay.png`});await page.click('#replay-exit');await page.click('#back-garage');
    }
    for(const viewport of [{width:390,height:844},{width:844,height:390}]){
      await page.setViewportSize(viewport);await hub();await page.click('[data-body="coupe"] [data-preview]');
      await page.screenshot({path:`artifacts/body-redesign-shop-${viewport.width}.png`});
      assert.ok(await page.locator('#driver-hub').evaluate(e=>e.scrollWidth<=e.clientWidth+1));await page.click('[data-hub-close]');
    }
    const offline=await browser.newContext({offline:true,viewport:{width:1280,height:800}});
    const release=await offline.newPage();release.on('pageerror',e=>errors.push(e.stack));
    await release.goto(pathToFileURL(path.resolve('index.html')).href);await ready(release);
    await release.click('[data-garage="upgrades"]');await release.click('[data-open-hub="bodies"]');await release.click('[data-body="fastback"] [data-preview]');
    await release.screenshot({path:'artifacts/body-redesign-offline.png'});
    assert.match(await release.locator('[data-body="fastback"]').textContent(),/quad round lamps/);
    assert.deepEqual(errors,[]);const result={passed:true,cases,raceBrakeReplay:true,responsive:true,offline:true,errors};
    fs.writeFileSync('artifacts/body-redesign-report.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
  }catch(error){console.error(JSON.stringify({cases,errors},null,2));throw error;}
  finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
