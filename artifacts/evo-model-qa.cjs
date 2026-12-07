const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');
(async()=>{
  const browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:1200,height:860}}),errors=[];
  page.on('pageerror',e=>errors.push(e.stack));
  await page.route('**/__evo-studio',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html><head><style>html,body{margin:0;background:#c9ccce;overflow:hidden}canvas{display:block}</style></head><body></body></html>'}));
  try {
    await page.goto('http://127.0.0.1:5174/__evo-studio');
    await page.evaluate(async()=>{
      const source=await(await fetch('/car.js')).text();
      const THREE=await import(source.match(/from ["']([^"']*three[^"']*)["']/)[1]);
      const {makeCarView,createCarArt,disposeCarView}=await import('/car.js');
      const {PALETTES}=await import('/profile.js');
      const {reflections}=await import('/world.js');
      const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setSize(1200,860);renderer.setPixelRatio(1);
      renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.95;
      renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;document.body.append(renderer.domElement);
      const scene=new THREE.Scene();scene.background=new THREE.Color('#c9ccce');scene.environment=reflections(renderer);scene.environmentIntensity=.6;
      scene.add(new THREE.HemisphereLight(0xf6fbff,0x414344,1.45));
      const key=new THREE.DirectionalLight(0xffffff,2.5);key.position.set(-3,7,-4);key.castShadow=true;key.shadow.mapSize.set(2048,2048);
      Object.assign(key.shadow.camera,{left:-4,right:4,top:4,bottom:-4,near:.1,far:20});key.shadow.bias=-.0004;key.shadow.normalBias=.012;scene.add(key);
      const fill=new THREE.DirectionalLight(0xc9d9ee,.8);fill.position.set(4,3,5);scene.add(fill);
      const floor=new THREE.Mesh(new THREE.PlaneGeometry(200,200),new THREE.MeshStandardMaterial({color:'#bfc2c3',roughness:.9}));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
      const art=createCarArt(),camera=new THREE.OrthographicCamera(-3.6*1200/860,3.6*1200/860,3.6,-3.6,.1,100);let view;
      globalThis.studio={
        set(stage=0,paint=PALETTES[0].paint){
          if(view)disposeCarView(view,art);
          view=makeCarView({body:'vesper',paint,accent:PALETTES[0].accent,number:'27'},art,{aero:stage});
          for(const f of view.exhaustFlames)for(const m of [...f.fire,...f.nitro])m.visible=false;
          for(const m of view.grimePanels)m.visible=false;
          scene.add(view.root);this.view=view;
        },
        render(position,top=false){camera.up.set(0,top?0:1,top?1:0);camera.position.set(...position);camera.lookAt(0,.78,0);camera.zoom=top?1.12:1.45;camera.updateProjectionMatrix();renderer.render(scene,camera);},
        metrics(){let triangles=0,meshes=0,invalid=0;view.root.traverse(m=>{if(!m.isMesh)return;meshes++;triangles+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3;for(const a of Object.values(m.geometry.attributes))for(const n of a.array)if(!Number.isFinite(n))invalid++;});return{triangles,meshes,invalid,exhausts:view.exhaustFlames.length};}
      };studio.set();
    });
    const stages=[];
    for(const stage of [0,3,7]){
      await page.evaluate(s=>studio.set(s),stage);
      const metrics=await page.evaluate(()=>studio.metrics());assert.equal(metrics.invalid,0);assert.equal(metrics.exhausts,3);assert.ok(metrics.meshes<100);stages.push({stage,...metrics});
      for(const [name,position,top] of [['front',[0,1.05,-9]],['front-quarter',[-6,3,-7]],['left',[-9,1.2,0]],['right',[9,1.2,0]],['rear',[0,1.25,9]],['rear-quarter',[6,3,7]],['top',[0,9,0],true]]){
        if(stage!==0&&!['front-quarter','rear-quarter'].includes(name))continue;
        await page.evaluate(({position,top})=>studio.render(position,top),{position,top:!!top});
        await page.screenshot({path:`artifacts/evo-stage${stage}-${name}.png`});
      }
    }
    assert.deepEqual(errors,[]);const report={passed:true,stages,errors};fs.writeFileSync('artifacts/evo-model-report.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
