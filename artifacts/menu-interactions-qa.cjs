const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');

(async () => {
  const browser = await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader']});
  const report = {checks:[],engines:[]};
  try {
    const page = await browser.newPage({viewport:{width:1280,height:720}});
    const {normalizeProfile} = await import('../src/profile.js');
    const {SAVE_KEY,RESET_KEY,SAVE_REVISION} = await import('../src/progression.js');
    const seed = normalizeProfile({credits:50000, enduranceRecords:{'ridge-6':{finishes:1000000,wins:999999,rank:1,time:387.54}}});
    await page.addInitScript(({seed,SAVE_KEY,RESET_KEY,SAVE_REVISION})=>{
      localStorage.setItem(SAVE_KEY,JSON.stringify(seed));localStorage.setItem(RESET_KEY,SAVE_REVISION);
      localStorage.setItem('dirtline.graphics.v1','low');
    },{seed,SAVE_KEY,RESET_KEY,SAVE_REVISION});
    await page.goto('http://127.0.0.1:5193/');
    await page.waitForFunction(()=>!document.querySelector('#start-race').disabled);
    async function reachable(selector) {
      await page.locator(selector).scrollIntoViewIfNeeded();
      assert.ok(await page.locator(selector).evaluate(n=>{
        const r=n.getBoundingClientRect(), hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
        return hit && (hit===n||n.contains(hit));
      }),`${selector} blocked`);
    }
    for(const viewport of [{width:1280,height:720},{width:390,height:844},{width:320,height:568},{width:844,height:390},{width:568,height:320}]) {
      await page.setViewportSize(viewport);
      console.log(`Checking circuit and specs interactions at ${viewport.width}x${viewport.height}`);
      await reachable('#tune-summary > div:last-child');
      await reachable('#tune-summary > div:nth-last-child(2)');
      for(let i=0;i<12;i++) {
        const card=page.locator('.track-card').nth(i);await card.click();
        assert.equal(await card.getAttribute('aria-pressed'),'true');
        const name=await card.locator('strong').textContent();
        assert.equal(await page.locator('.preview-caption strong').textContent(),name);
      }
      await reachable('#start-race');
      if(viewport.width===1280) {
        const count=await page.locator('.courses').evaluate(n=>{
          n.scrollTop=0;const r=n.getBoundingClientRect();return [...n.children].filter(c=>{const t=c.getBoundingClientRect();return t.top>=r.top&&t.bottom<=r.bottom;}).length;
        });
        assert.ok(count>=4,`Only ${count} circuit choices fit on desktop`);
      }
      report.checks.push(`${viewport.width}x${viewport.height}: all circuits selectable; tyres, nitro and launch reachable`);
    }
    await page.setViewportSize({width:1440,height:900});
    await page.click('[data-garage="career"]');await page.click('#choose-stock');
    for(let season=1;season<=6;season++) {
      await page.selectOption('#career-season',String(season));
      assert.equal(await page.locator('.career-card:visible').count(),10);
      for(const card of await page.locator('.career-card:visible').all()) await card.scrollIntoViewIfNeeded();
    }
    await page.click('#back-race-choices');await page.click('#choose-endurance');
    for(const viewport of [{width:1440,height:900},{width:390,height:844},{width:568,height:320}]) {
      await page.setViewportSize(viewport);
      for(const card of await page.locator('.endurance-card').all()) {
        await card.locator('button').scrollIntoViewIfNeeded();
        const overlap=await card.evaluate(n=>{
          const rects=[...n.children].map(c=>c.getBoundingClientRect());
          return rects.some((r,i)=>rects.slice(i+1).some(s=>r.left<s.right-1&&s.left<r.right-1&&r.top<s.bottom-1&&s.top<r.bottom-1));
        });
        assert.ok(!overlap,`Endurance text collision at ${viewport.width}`);
      }
      await page.screenshot({path:`artifacts/menu-endurance-record-${viewport.width}.png`});
    }
    report.checks.push('All six Career seasons and all Endurance cards, including a long saved record');
    await page.setViewportSize({width:1440,height:900});
    await page.click('[data-garage="engines"]');
    await page.locator('.powertrain-card').nth(1).click();
    await page.locator('[data-engine-purchase-confirm]').click();
    assert.equal(await page.locator('#fitted-engine-name').textContent(),'V Series');
    await page.locator('.powertrain-card').nth(0).click();
    assert.equal(await page.locator('#fitted-engine-name').textContent(),'Inline');
    report.checks.push('Engine purchase confirmation and fitted-engine switching');
    const animation=await page.evaluate(async()=>{
      const {engineSprite}=await import('/engine-sprites.js');
      const {ENGINES}=await import('/engines.js');
      const raf=window.requestAnimationFrame, cancel=window.cancelAnimationFrame;
      const results=[], strip=document.createElement('div');
      strip.style='position:fixed;inset:0;z-index:9999;background:#141526;display:flex;align-items:center;justify-content:center;gap:24px;color:white';
      document.body.append(strip);
      try {
        for(const [id,spec]of Object.entries(ENGINES)) {
          let callback=null;
          window.requestAnimationFrame=cb=>{callback=cb;return 987654;};window.cancelAnimationFrame=()=>{callback=null;};
          const button=document.createElement('button'),canvas=document.createElement('canvas');
          button.style='background:#202438;color:#d6e2e5;border:1px solid #465064;padding:20px';
          canvas.style='display:block;width:144px;height:96px;image-rendering:pixelated';
          button.append(canvas,document.createTextNode(spec.name));strip.append(button);
          engineSprite(canvas,{hover:true,hoverTarget:button})({id,...spec});
          const pixels=()=>canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
          const rest=[...pixels()],alpha=rest.filter((_,i)=>i%4===3);
          button.focus();
          const states=new Set();let stable=true,crisp=true;
          const now=performance.now();
          for(let step=0;step<24;step++) {
            callback(now+step*72+5);
            const p=pixels();states.add([...p].join(','));
            for(let i=3;i<p.length;i+=4) {
              if(p[i]!==alpha[(i-3)/4])stable=false;
              if(p[i]!==0&&p[i]!==255)crisp=false;
            }
          }
          button.blur();const reset=[...pixels()].every((p,i)=>p===rest[i]);
          results.push({id,states:states.size,stable,crisp,reset,smoothing:canvas.getContext('2d').imageSmoothingEnabled});
        }
      } finally {window.requestAnimationFrame=raf;window.cancelAnimationFrame=cancel;}
      window.__engineStrip=strip;
      return results;
    });
    for(const e of animation) {assert.ok(e.states>=12,`${e.id}: missing animation`);assert.ok(e.stable,`${e.id}: housing moved`);assert.ok(e.crisp&&!e.smoothing,`${e.id}: blurred pixels`);assert.ok(e.reset,`${e.id}: blur did not restore image`);}
    report.engines=animation;
    await page.screenshot({path:'artifacts/menu-engine-sprites.png'});
    await page.evaluate(()=>window.__engineStrip.remove());
    await page.emulateMedia({reducedMotion:'reduce'});
    const canvas=page.locator('.powertrain-card canvas').first();
    const rest=await canvas.evaluate(n=>n.toDataURL());
    await page.locator('.powertrain-card').first().hover();
    await page.waitForTimeout(250);
    assert.equal(await canvas.evaluate(n=>n.toDataURL()),rest);
    report.checks.push('All five engine animations: stationary silhouette, opaque pixels, blur reset and reduced motion');
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.click('[data-garage="quick"]');await page.selectOption('#race-modifier','low-grip');
    await page.click('#start-race');await page.locator('#race-hud').waitFor({state:'visible'});
    report.checks.push('Quick Race launches with chosen circuit and race rule');
    fs.writeFileSync('artifacts/menu-interactions-report.json',JSON.stringify(report,null,2));
    console.log(JSON.stringify(report,null,2));
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
