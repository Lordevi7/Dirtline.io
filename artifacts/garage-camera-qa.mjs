import assert from 'node:assert/strict';
import {build} from 'vite';import{createServer}from'node:http';import{createRequire}from'node:module';import{writeFileSync}from'node:fs';
const require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_MODULE||'C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');
const result=await build({logLevel:'warn',build:{write:false},plugins:[{name:'camera-drag-review',transform(source,id){if(id.endsWith('/main.js'))return source.replace('startButton.disabled = false;', 'globalThis.__cameraQA={camera, get angle(){return garageYaw}, get target(){return desiredGarageYaw}, setAngle(value){garageYaw=desiredGarageYaw=value;redraw=true;}, inspect(value){inspectingGarage=value;document.body.classList.toggle("garage-inspecting",value);resize();}}; startButton.disabled = false;')}}]});
const html=result.output.find(f=>f.fileName==='index.html').source;const server=createServer((req,res)=>{res.setHeader('content-type','text/html');res.end(html)});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader']});const errors=[],report=[];
try{const page=await browser.newPage({viewport:{width:1440,height:900}});page.on('pageerror',e=>errors.push(e.message));await page.goto(`http://127.0.0.1:${server.address().port}`);await page.waitForFunction(()=>window.__cameraQA&&!document.getElementById('startup-screen'));
for(const inspect of [false,true]){
await page.evaluate(value=>{__cameraQA.inspect(value);__cameraQA.setAngle(.87)},inspect);await page.waitForTimeout(150);
const samples=await page.evaluate(async()=>{const samples=[];for(const angle of[-.51,0,.87,1.4,1.85,.87]){__cameraQA.setAngle(angle);await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));const c=__cameraQA.camera;samples.push({angle,radius:Math.hypot(c.position.x,c.position.z),offsetX:c.view?.enabled?c.view.offsetX:0,offsetY:c.view?.enabled?c.view.offsetY:0});}return samples});
assert.ok(Math.max(...samples.map(s=>s.radius))-Math.min(...samples.map(s=>s.radius))<.00001);assert.ok(Math.max(...samples.map(s=>s.offsetX))-Math.min(...samples.map(s=>s.offsetX))<.00001);assert.ok(Math.max(...samples.map(s=>s.offsetY))-Math.min(...samples.map(s=>s.offsetY))<.00001);
// Exercise actual pointer handlers, including reversing after hitting the stop.
await page.mouse.move(650,550);await page.mouse.down();await page.mouse.move(1300,550,{steps:5});
const atStop=await page.evaluate(()=>__cameraQA.target);await page.mouse.move(1290,550);const reversed=await page.evaluate(()=>__cameraQA.target);assert.ok(reversed<atStop);await page.mouse.up();
report.push({inspect,samples,atStop,reversed});
}
await page.evaluate(()=>{__cameraQA.inspect(false);__cameraQA.setAngle(.87)});await page.waitForTimeout(200);await page.screenshot({path:'artifacts/garage-aligned/camera-fixed.png'});
assert.deepEqual(errors,[]);writeFileSync('artifacts/garage-aligned/camera-review.json',JSON.stringify({passed:true,report,errors},null,2));console.log(JSON.stringify({passed:true,errors,report},null,2));
}finally{await browser.close();await new Promise(resolve=>server.close(resolve))}
