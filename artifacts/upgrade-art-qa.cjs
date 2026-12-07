const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');

(async()=>{
  const browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader']});
  const report={parts:[],layouts:[],errors:[]};
  try {
    const page=await browser.newPage({viewport:{width:1440,height:900}});
    page.on('pageerror',e=>report.errors.push(e.message));
    const {normalizeProfile}=await import('../src/profile.js');
    const {SAVE_KEY,RESET_KEY,SAVE_REVISION}=await import('../src/progression.js');
    const seed=normalizeProfile({credits:50000});
    await page.addInitScript(({seed,SAVE_KEY,RESET_KEY,SAVE_REVISION})=>{
      localStorage.setItem(SAVE_KEY,JSON.stringify(seed));localStorage.setItem(RESET_KEY,SAVE_REVISION);
      localStorage.setItem('dirtline.graphics.v1','low');
    },{seed,SAVE_KEY,RESET_KEY,SAVE_REVISION});
    await page.goto('http://127.0.0.1:5193/');
    await page.waitForFunction(()=>!document.querySelector('#start-race').disabled);
    report.parts=await page.evaluate(async()=>{
      const {partSprite}=await import('/part-sprites.js');
      const raf=window.requestAnimationFrame,cancel=window.cancelAnimationFrame;
      const strip=document.createElement('div');strip.id='part-review';
      strip.style='position:fixed;inset:0;z-index:9999;background:#141526;display:grid;grid-template-columns:repeat(3,280px);gap:16px;align-content:center;justify-content:center;color:#d4e0de';
      document.body.append(strip);
      const results=[];
      try {
        for(const type of ['handling','acceleration','aero','turbo','nitro','supercharger']) {
          let callback=null;
          window.requestAnimationFrame=cb=>{callback=cb;return 987654;};
          window.cancelAnimationFrame=()=>{callback=null;};
          const button=document.createElement('button'),canvas=document.createElement('canvas');
          button.style='background:#202438;color:#d4e0de;border:1px solid #3c4b60;padding:12px';
          canvas.style='display:block;width:256px;height:192px;image-rendering:pixelated';
          button.append(canvas,document.createTextNode(type));strip.append(button);
          partSprite(canvas,type,button);
          const pixels=()=>canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
          const rest=[...pixels()],states=new Set();button.focus();
          let stable=true,crisp=true,clipped=false;
          const now=performance.now();
          for(let step=0;step<24;step++) {
            callback(now+step*72+5);
            const p=pixels();states.add([...p].join(','));
            for(let i=3;i<p.length;i+=4) {
              if(p[i]!==rest[i])stable=false;
              if(p[i]!==0&&p[i]!==255)crisp=false;
              const x=((i-3)/4)%canvas.width,y=Math.floor((i-3)/4/canvas.width);
              if(p[i]&&(x===0||y===0||x===canvas.width-1||y===canvas.height-1))clipped=true;
            }
          }
          button.blur();
          results.push({type,states:states.size,stable,crisp,clipped,reset:[...pixels()].every((p,i)=>p===rest[i]),smoothing:canvas.getContext('2d').imageSmoothingEnabled});
        }
      } finally {window.requestAnimationFrame=raf;window.cancelAnimationFrame=cancel;}
      return results;
    });
    console.log(JSON.stringify(report.parts,null,2));
    for(const p of report.parts) {
      assert.ok(p.states>=3,p.type+': no animation');
      assert.ok(p.stable,p.type+': silhouette moves');
      assert.ok(p.crisp&&!p.smoothing,p.type+': blurred pixels');
      assert.ok(!p.clipped,p.type+': artwork cut off');
      assert.ok(p.reset,p.type+': hover reset');
    }
    await page.setViewportSize({width:1100,height:700});
    await page.screenshot({path:'artifacts/upgrade-art-final.png'});
    await page.evaluate(()=>document.querySelector('#part-review').remove());
    await page.click('[data-garage="upgrades"]');
    for(const viewport of [{width:1440,height:900},{width:1280,height:720},{width:390,height:844},{width:320,height:568},{width:844,height:390},{width:568,height:320}]) {
      await page.setViewportSize(viewport);
      for(const card of await page.locator('.part').all()) {
        await card.scrollIntoViewIfNeeded();
        const layout=await card.evaluate(n=>{
          const r=n.getBoundingClientRect(),art=n.querySelector('canvas').getBoundingClientRect(),copy=n.children[1].getBoundingClientRect();
          const controls=[...n.querySelectorAll('select,button')].map(c=>c.getBoundingClientRect());
          return {fits:art.right<=copy.left+1&&controls.every(c=>c.left>=r.left&&c.right<=r.right+1),overflow:n.scrollWidth>n.clientWidth+1,page:document.documentElement.scrollWidth};
        });
        assert.ok(layout.fits&&!layout.overflow,'Upgrade content overlaps at '+viewport.width);
        assert.ok(layout.page<=viewport.width+1,'Page overflow');
      }
      await page.locator('.part').first().scrollIntoViewIfNeeded();
      await page.screenshot({path:`artifacts/upgrade-art-shop-${viewport.width}.png`});
      report.layouts.push(viewport);
    }
    await page.setViewportSize({width:1440,height:900});
    for(const type of ['handling','acceleration','aero','turbo','nitro','supercharger']) {
      const card=page.locator('.part').filter({has:page.locator('#part-'+type)});
      await card.scrollIntoViewIfNeeded();
      await card.locator('button').click();
      await page.selectOption('#part-'+type,'1');
      assert.equal(await page.locator('#part-'+type).inputValue(),'1');
    }
    report.purchases=true;
    await page.emulateMedia({reducedMotion:'reduce'});
    const card=page.locator('.part').first();await card.scrollIntoViewIfNeeded();
    const rest=await card.locator('canvas').evaluate(n=>n.toDataURL());
    await card.hover();await page.waitForTimeout(200);
    assert.equal(await card.locator('canvas').evaluate(n=>n.toDataURL()),rest);
    report.reducedMotion=true;
    assert.deepEqual(report.errors,[]);
    fs.writeFileSync('artifacts/upgrade-art-report.json',JSON.stringify(report,null,2));
    console.log('All upgrade illustrations, six layouts, purchases and reduced motion passed.');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
