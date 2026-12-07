const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');
(async()=>{
  const {SAVE_KEY,RESET_KEY,SAVE_REVISION}=await import('../src/progression.js');
  const browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader']});
  const context=await browser.newContext({offline:true,viewport:{width:390,height:844}}),errors=[];
  await context.addInitScript(({SAVE_KEY,RESET_KEY,SAVE_REVISION})=>{localStorage.setItem(RESET_KEY,SAVE_REVISION);localStorage.setItem(SAVE_KEY,JSON.stringify({body:'vesper',palette:9,claimedMilestones:['season-6']}));},{SAVE_KEY,RESET_KEY,SAVE_REVISION});
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.stack));
  try{
    await page.goto(pathToFileURL(path.resolve('dist/index.html')).href);
    await page.waitForFunction(()=>!document.querySelector('#start-race').disabled,null,{timeout:120000});
    await page.click('[data-garage="upgrades"]');await page.click('#open-body-shop');
    assert.equal(await page.locator('#palette button').nth(0).getAttribute('aria-pressed'),'true','old orange saves must load in Trail colours');
    const cases=[];
    for(const width of [390,320]){
      await page.setViewportSize({width,height:844});
      await page.waitForTimeout(150);
      const bounds=await page.locator('#body-preview').evaluate(c=>{
        const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data,bg=[data[0],data[1],data[2]];
        let left=c.width,right=0,top=c.height,bottom=0;
        for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){
          const i=(y*c.width+x)*4;if(Math.max(...bg.map((v,j)=>Math.abs(v-data[i+j])))<20)continue;
          left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
        }
        return{width:c.width,height:c.height,left,right,top,bottom};
      });
      assert.ok(bounds.left>bounds.width*.025,'nose must fit with left breathing room: '+JSON.stringify(bounds));
      assert.ok(bounds.right<bounds.width*.975,'tail must fit with right breathing room');
      assert.ok(bounds.top>2&&bounds.bottom<bounds.height-2,'vertical fit');
      cases.push({viewport:width,...bounds});
      await page.screenshot({path:`artifacts/evo-mobile-fit-${width}.png`});
      if(width===390)await page.screenshot({path:'artifacts/evo-game-mobile.png'});
    }
    assert.deepEqual(errors,[]);const report={passed:true,offline:true,cases,errors};
    fs.writeFileSync('artifacts/evo-mobile-report.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
