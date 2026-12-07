const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');

(async()=>{
  const browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader']});
  const report={engines:[],layouts:[],errors:[]};
  try {
    const page=await browser.newPage({viewport:{width:1440,height:900}});
    page.on('pageerror',e=>report.errors.push(e.message));
    await page.goto('http://127.0.0.1:5193/');
    await page.waitForFunction(()=>!document.querySelector('#start-race').disabled);
    report.engines=await page.evaluate(async()=>{
      const {engineSprite}=await import('/engine-sprites.js');
      const {ENGINES}=await import('/engines.js');
      const raf=window.requestAnimationFrame,cancel=window.cancelAnimationFrame;
      const strip=document.createElement('div');
      strip.id='engine-review';
      strip.style='position:fixed;inset:0;z-index:9999;background:#141526;display:flex;align-items:center;justify-content:center;gap:16px;color:#d4e0de';
      document.body.append(strip);
      const results=[];
      try {
        for(const[id,spec]of Object.entries(ENGINES)) {
          let callback=null;
          window.requestAnimationFrame=cb=>{callback=cb;return 987654;};
          window.cancelAnimationFrame=()=>{callback=null;};
          const button=document.createElement('button'),canvas=document.createElement('canvas');
          button.style='background:#202438;color:#d4e0de;border:1px solid #3c4b60;padding:12px';
          canvas.style='display:block;width:256px;height:192px;image-rendering:pixelated';
          button.append(canvas,document.createTextNode(spec.name));strip.append(button);
          engineSprite(canvas,{hover:true,hoverTarget:button})({id,...spec});
          const pixels=()=>canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
          const rest=[...pixels()],states=new Set();
          button.focus();let stable=true,crisp=true,clipped=false;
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
          results.push({id,states:states.size,stable,crisp,clipped,reset:[...pixels()].every((p,i)=>p===rest[i]),smoothing:canvas.getContext('2d').imageSmoothingEnabled});
        }
      } finally {window.requestAnimationFrame=raf;window.cancelAnimationFrame=cancel;}
      return results;
    });
    for(const e of report.engines) {
      assert.ok(e.states>=12,e.id+': no animation');
      assert.ok(e.stable,e.id+': silhouette moves');
      assert.ok(e.crisp&&!e.smoothing,e.id+': blurred pixels');
      assert.ok(!e.clipped,e.id+': artwork cut off');
      assert.ok(e.reset,e.id+': hover reset');
    }
    // A review image at 2x pixels, followed by actual shop sizes.
    await page.setViewportSize({width:1536,height:500});
    await page.screenshot({path:'artifacts/engine-detail-final.png'});
    await page.evaluate(()=>document.querySelector('#engine-review').remove());
    await page.click('[data-garage="engines"]');
    for(const viewport of [{width:1440,height:900},{width:390,height:844},{width:320,height:568}]) {
      await page.setViewportSize(viewport);
      for(const card of await page.locator('.powertrain-card').all()) {
        await card.scrollIntoViewIfNeeded();
        const layout=await card.evaluate(n=>{
          const art=n.querySelector('canvas').getBoundingClientRect(),copy=n.children[1].getBoundingClientRect();
          return {art:art.right,copy:copy.left,width:document.documentElement.scrollWidth};
        });
        assert.ok(layout.art<=layout.copy+1,'Sprite overlaps engine description');
        assert.ok(layout.width<=viewport.width+1,'Page overflow');
      }
      await page.locator('.powertrain-card').first().scrollIntoViewIfNeeded();
      await page.screenshot({path:`artifacts/engine-detail-shop-${viewport.width}.png`});
      report.layouts.push(viewport);
    }
    await page.emulateMedia({reducedMotion:'reduce'});
    const card=page.locator('.powertrain-card').first();
    const rest=await card.locator('canvas').evaluate(n=>n.toDataURL());
    await card.hover();await page.waitForTimeout(200);
    assert.equal(await card.locator('canvas').evaluate(n=>n.toDataURL()),rest);
    report.reducedMotion=true;
    assert.deepEqual(report.errors,[]);
    fs.writeFileSync('artifacts/engine-detail-report.json',JSON.stringify(report,null,2));
    console.log(JSON.stringify(report,null,2));
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
