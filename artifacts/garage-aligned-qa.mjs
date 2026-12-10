import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {writeFileSync, mkdirSync} from 'node:fs';
mkdirSync('artifacts/garage-aligned', {recursive:true});
import {build} from 'vite';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');
const buildResult=await build({logLevel:'warn',build:{write:false},plugins:[{name:'garage-scene-review',transform(source,id){
if(id.endsWith('/main.js'))return source.replace('startButton.disabled = false;', 'globalThis.__garageReview = { garage, camera, renderer, profile, garageStyling, views, updateProfile, get race() { return race; }, setAngle(angle) { garageYaw = desiredGarageYaw = angle; redraw = true; }, inspect(value) { inspectingGarage = value; document.body.classList.toggle("garage-inspecting", value); resize(); } }; startButton.disabled = false;');
}}]});
const html=buildResult.output.find(file=>file.fileName==='index.html').source;
const server=createServer((req,res)=>{res.setHeader('Content-Type','text/html');res.end(html)});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
const errors=[],report=[];page.on('pageerror',error=>errors.push(error.message));
try {
await page.goto(`http://127.0.0.1:${server.address().port}`);await page.locator('#start-race:enabled').waitFor({timeout:45000});await page.waitForTimeout(3000);
for (const [width,height] of [[1100,760],[1280,720],[1440,900],[1920,1080]]) {
  await page.setViewportSize({width,height});
  const layout=await page.evaluate(()=>{const stats=document.getElementById('garage-stats').getBoundingClientRect(),panel=document.getElementById('garage-panel').getBoundingClientRect();return{statsTop:stats.top,panelTop:panel.top,overlap:stats.right>=panel.left};});
  assert.equal(layout.statsTop,layout.panelTop); assert.equal(layout.overlap,false);
}
await page.setViewportSize({width:1440,height:900});
const scene=await page.evaluate(()=>{const {garage}=__garageReview;const objects=[];garage.traverse(o=>{let node=o;while(node && node!==__garageReview.views[0].root)node=node.parent;if(o.isMesh && !node)objects.push({name:o.name,type:o.geometry.type,transparent:o.material.transparent})});return {name:garage.name,objects,storage:!!garage.getObjectByName('Workshop fixtures'),floor:!!garage.getObjectByName('Workshop fixtures'),decorMeshes:garage.getObjectByName('garage-personalization').children.length}});
assert.equal(scene.storage,true);assert.equal(scene.floor,true);assert.equal(scene.decorMeshes,0);assert.equal(scene.name, 'Dirtline workshop');
await page.screenshot({path:'artifacts/garage-aligned/final-desktop.png'});

for(const [name,angle] of [['front',0],['side',1.45],['opposite',-.5]]){
await page.evaluate(angle=>{__garageReview.inspect(true);__garageReview.setAngle(angle)},angle);await page.waitForTimeout(250);
await page.screenshot({path:`artifacts/garage-aligned/inspect-${name}.png`});
}
await page.evaluate(()=>{
const {profile,garageStyling}=__garageReview;
profile.garageStyle={lighting:'sunset',brightness:125,banner:'team',decor:'lounge',trophies:true};
profile.garageTrophies=['season-1','coast-12'];garageStyling.update(profile);__garageReview.setAngle(.87);
});await page.waitForTimeout(250);
assert.equal(await page.evaluate(()=>__garageReview.garage.getObjectByName('Garage wall lettering').visible),false);
assert.equal(await page.evaluate(()=>__garageReview.garage.getObjectByName('garage-personalization').userData.awards.length),2);
await page.screenshot({path:'artifacts/garage-aligned/customized.png'});
for(const lighting of ['workshop','ice','sunset','neon']){
await page.evaluate(lighting=>{const {profile,garageStyling}=__garageReview;if(document.getElementById('garage-lighting').querySelector(`option[value="${lighting}"]`)){profile.garageStyle.lighting=lighting;garageStyling.update(profile);}},lighting);
}
await page.evaluate(()=>{const {profile,garageStyling}=__garageReview;profile.garageStyle={lighting:'workshop',brightness:100,banner:'factory',decor:'none',trophies:true};profile.garageTrophies=[];garageStyling.update(profile);__garageReview.inspect(false);__garageReview.setAngle(.87);});
for(const [name,width,height] of [['laptop',1366,768],['tablet',800,1024],['mobile',390,844]]){
await page.setViewportSize({width,height});await page.waitForTimeout(250);
assert.ok(await page.locator('#start-race').evaluate(e=>{const r=e.getBoundingClientRect(),panel=document.getElementById('garage-panel').getBoundingClientRect();return r.top>=panel.top&&r.bottom<=panel.bottom+1;}),'Start button stays within the panel at '+name);
await page.screenshot({path:`artifacts/garage-aligned/final-${name}.png`});
assert.ok(await page.evaluate(()=>!document.getElementById('start-race').disabled));
}
await page.setViewportSize({width:1440,height:900});await page.click('#start-race');await page.waitForFunction(()=>!!__garageReview.race);await page.waitForTimeout(4500);await page.keyboard.press('Escape');await page.click('#exit-race');await page.waitForTimeout(250);assert.equal(await page.locator('#garage').isVisible(),true);
const carParent=await page.evaluate(()=>__garageReview.views[0].root.parent===__garageReview.garage);assert.equal(carParent,true);
assert.deepEqual(errors,[]);report.push({check:'restored reference workshop: desktop/mobile/tablet, inspect angles, optional themes/decor/trophies, solo race and return',passed:true,scene});
writeFileSync('artifacts/garage-aligned/review.json',JSON.stringify({passed:true,report,errors},null,2));console.log(JSON.stringify({passed:true,errors,meshCount:scene.objects.length}));
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
