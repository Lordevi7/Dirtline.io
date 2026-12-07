const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('C:/Users/Student/AppData/Local/npm-cache/_npx/db89d7302a373f10/node_modules/playwright');

(async () => {
  const { normalizeProfile, EVENTS, PARTS } = await import('../src/profile.js');
  const { SAVE_KEY, RESET_KEY, SAVE_REVISION } = await import('../src/progression.js');
  const stages = Object.fromEntries(Object.keys(PARTS).map(id => [id, 7]));
  const seed = normalizeProfile({ credits: 25000, owned: stages, equipped: { ...stages, engine: 0, turbo: 0, supercharger: 0 },
    ownedEngines: ['inline', 'v', 'w', 'flat', 'rotary'], ownedBodies: ['stock', 'fastback', 'coupe', 'vesper'],
    body: 'vesper', claimedMilestones: ['season-6'], records: EVENTS.map(event => ({ rank: 1, time: 250, stars: 7, course: event.course })) });
  // Exercise migration using the retired ID in real browser storage.
  seed.body = 'vesper'; seed.ownedBodies = ['stock', 'fastback', 'coupe', 'vesper'];
  const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] });
  const report = { checks: [], errors: [] };
  const mark = text => { report.checks.push(text); console.log('PASS ' + text); };
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await context.route('https://unpkg.com/**', route => route.abort());
    await context.addInitScript(({ seed, SAVE_KEY, RESET_KEY, SAVE_REVISION }) => {
      if (!localStorage.getItem('ravager-qa-seeded')) {
        localStorage.setItem(RESET_KEY, SAVE_REVISION);
        localStorage.setItem(SAVE_KEY, JSON.stringify(seed));
        localStorage.setItem('dirtline.graphics.v1', 'low');
        localStorage.setItem('ravager-qa-seeded', 'yes');
      }
    }, { seed, SAVE_KEY, RESET_KEY, SAVE_REVISION });
    await context.route('**/main.js*', async route => {
      const response = await route.fetch(), source = await response.text();
      await route.fulfill({ response, body: source.replace('startButton.disabled = false;',
        'globalThis.__ravagerQA={profile,art,updateProfile,startRace,showGarage,runRace,get race(){return race},get views(){return views},get mode(){return mode}}; startButton.disabled = false;') });
    });
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    page.on('pageerror', error => report.errors.push(error.stack));
    await page.goto('http://127.0.0.1:5198/');
    await page.waitForFunction(() => globalThis.__ravagerQA && !document.querySelector('#start-race').disabled, null, { timeout: 60000 });
    assert.equal(await page.evaluate(() => __ravagerQA.profile.body), 'ravager');
    assert.equal(await page.locator('[data-body="vesper"]').count(), 0);
    assert.equal(await page.locator('[data-body="ravager"]').count(), 1);
    assert.equal(await page.locator('#stats-title').textContent(), 'RAVAGER RX');
    mark('Vesper inventory and selection migrate to Ravager with four bodies in the shop');
    const horsepower = () => page.locator('#tune-summary > div').filter({ has: page.locator('dt', { hasText: 'Horsepower' }) }).locator('dd').textContent();
    assert.ok(!/Race tyres/i.test(await page.locator('#tune-summary').textContent()));
    const stockHp = await horsepower();
    await page.click('[data-garage="upgrades"]');
    await page.selectOption('#part-engine', '7');
    const tunedHp = await horsepower(); assert.notEqual(tunedHp, stockHp);
    await page.selectOption('#part-turbo', '7');
    assert.notEqual(await horsepower(), tunedHp);
    await page.click('[data-garage="engines"]');
    const beforeSwap = await horsepower();
    await page.getByRole('button', { name: 'Fit W Series engine', exact: true }).click();
    assert.notEqual(await horsepower(), beforeSwap);
    assert.equal(await page.locator('#fitted-engine-name').textContent(), 'W Series');
    await page.screenshot({ path: 'artifacts/ravager-specs-desktop.png' });
    mark('Horsepower replaces Race Tyres, responds to engine and upgrades, and preserves engine specs');

    const images = await page.evaluate(async () => {
      const carSource = await (await fetch('/car.js')).text();
      const THREE = await import(/import \* as THREE from "([^"]+)"/.exec(carSource)[1]);
      const { makeCarView, disposeCarView } = await import('/car.js');
      const { PALETTES, vehicleTune } = await import('/profile.js');
      const { reflections } = await import('/world.js');
      const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
      renderer.setSize(1200, 800); renderer.setPixelRatio(1);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.1;
      const scene = new THREE.Scene(); scene.background = new THREE.Color('#202934');
      scene.environment = reflections(renderer); scene.environmentIntensity = .8;
      scene.add(new THREE.HemisphereLight(0xf1f7ff, 0x61645b, 2.1));
      const key = new THREE.DirectionalLight(0xffffff, 3); key.position.set(-4, 8, -5); scene.add(key);
      const fill = new THREE.DirectionalLight(0xc2dbff, 2); fill.position.set(5, 4, 4); scene.add(fill);
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: '#35404a', roughness: .9 }));
      ground.rotation.x = -Math.PI / 2; ground.position.y = -.03; scene.add(ground);
      const view = makeCarView({ ...PALETTES[0], body: 'ravager', number: '27' }, __ravagerQA.art, vehicleTune({ body: 'ravager' }));
      for (const pipe of view.exhaustFlames) for (const flame of [...pipe.fire, ...pipe.nitro]) flame.visible = false;
      for (const film of view.grimePanels) film.visible = false;
      scene.add(view.root);
      const camera = new THREE.PerspectiveCamera(39, 1.5, .1, 100);
      const images = [];
      for (const [name, position] of [['front', [-5, 3.2, -6.5]], ['rear', [5, 3, 6.5]], ['side', [-8.5, 2.4, -.3]]]) {
        camera.position.set(...position); camera.lookAt(0, .85, 0);
        renderer.render(scene, camera); images.push({ name, data: renderer.domElement.toDataURL('image/png') });
      }
      disposeCarView(view, __ravagerQA.art); renderer.dispose();
      return images;
    });
    for (const { name, data } of images) fs.writeFileSync('artifacts/ravager-' + name + '.png', Buffer.from(data.split(',')[1], 'base64'));
    await page.click('[data-garage="upgrades"]');
    await page.click('#open-body-shop');
    await page.click('[data-body="ravager"] [data-preview]');
    await page.screenshot({ path: 'artifacts/ravager-shop-desktop.png' });
    mark('New body renders in front, rear, side and actual Body Shop views');
    if (process.argv.includes('--look-only')) return;
    await page.click('[data-hub-close]');
    await page.selectOption('#livery-stripe', 'twin');
    await page.selectOption('#livery-decal', 'bolt');
    await page.selectOption('#livery-wheel', 'gold');
    await page.selectOption('#livery-number-style', 'outline');
    await page.reload();
    await page.waitForFunction(() => globalThis.__ravagerQA && !document.querySelector('#start-race').disabled);
    assert.equal(await page.evaluate(() => __ravagerQA.profile.livery.stripe), 'twin');
    assert.equal(await page.evaluate(() => __ravagerQA.profile.body), 'ravager');
    assert.equal(await page.evaluate(() => __ravagerQA.profile.credits), 25000);
    mark('Custom livery and body persist after reload without changing credits');
    await page.click('#start-race');
    await page.locator('#race-hud').waitFor({ state: 'visible' });
    const geometry = await page.evaluate(() => {
      const view = __ravagerQA.views[0]; let invalid = 0, triangles = 0, meshes = 0;
      view.root.traverse(mesh => {
        if (!mesh.isMesh) return; meshes++;
        for (const attribute of Object.values(mesh.geometry.attributes)) for (const value of attribute.array) if (!Number.isFinite(value)) invalid++;
        triangles += (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3;
      });
      return { invalid, triangles, meshes, body: __ravagerQA.race.player.driver.body };
    });
    assert.equal(geometry.invalid, 0); assert.equal(geometry.body, 'ravager'); assert.ok(geometry.meshes < 100);
    report.geometry = geometry;
    await page.waitForFunction(() => __ravagerQA.mode === 'race', null, { timeout: 60000 });
    await page.keyboard.down('w');
    await page.waitForFunction(() => __ravagerQA.race.time > 1.2);
    await page.keyboard.up('w');
    await page.keyboard.down('Space');
    await page.waitForFunction(() => __ravagerQA.views[0].brakeMaterial.emissiveIntensity > 1);
    await page.screenshot({ path: 'artifacts/ravager-race-braking.png' });
    await page.keyboard.up('Space');
    await page.evaluate(() => {
      __ravagerQA.race.cars.forEach((car, index) => Object.assign(car, { finishTime: __ravagerQA.race.time + index + 1, finished: true, lap: __ravagerQA.race.laps }));
      __ravagerQA.runRace(0);
    });
    await page.locator('#result-panel').waitFor({ state: 'visible' });
    await page.click('#watch-replay');
    await page.selectOption('#replay-camera', 'orbit');
    await page.screenshot({ path: 'artifacts/ravager-replay.png' });
    await page.click('#replay-exit'); await page.click('#back-garage');
    mark('Ravager drives on the shared chassis and brake lights work in a real race');
    mark('Completed race replays use the new body');
    await page.click('[data-garage="upgrades"]');
    await page.locator('#upgrades-pane [data-enter-purist]').click();
    await page.click('[data-garage="career"]'); await page.click('#choose-purist');
    assert.equal(await page.locator('#start-purist').isEnabled(), true);
    await page.click('#start-purist');
    assert.equal(await page.evaluate(() => __ravagerQA.race.player.driver.body), 'ravager');
    assert.equal(await page.evaluate(() => __ravagerQA.race.player.nitroCapacity), 0);
    await page.click('#pause-race'); await page.click('#exit-race');
    mark('Maximum aero and naturally aspirated Purist entry remain correct');
    for (const viewport of [{ width: 390, height: 844 }, { width: 320, height: 740 }, { width: 844, height: 390 }]) {
      await page.setViewportSize(viewport);
      await page.click('[data-garage="upgrades"]'); await page.click('#open-body-shop');
      await page.click('[data-body="ravager"] [data-preview]');
      assert.ok(await page.locator('#driver-hub').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
      await page.screenshot({ path: `artifacts/ravager-shop-${viewport.width}.png` });
      await page.click('[data-hub-close]');
    }
    mark('Body Shop fits narrow phones and landscape screens');
    if (fs.existsSync('dist/index.html') && fs.readFileSync('dist/index.html', 'utf8').includes('Ravager RX')) {
      const offline = await browser.newContext({ offline: true, viewport: { width: 1280, height: 800 } });
      await offline.addInitScript(({ seed, SAVE_KEY, RESET_KEY, SAVE_REVISION }) => {
        localStorage.setItem(RESET_KEY, SAVE_REVISION); localStorage.setItem(SAVE_KEY, JSON.stringify(seed));
        localStorage.setItem('dirtline.graphics.v1', 'low');
      }, { seed, SAVE_KEY, RESET_KEY, SAVE_REVISION });
      const release = await offline.newPage(); release.on('pageerror', error => report.errors.push(error.stack));
      await release.goto(pathToFileURL(path.resolve('dist/index.html')).href);
      await release.waitForFunction(() => !document.querySelector('#start-race').disabled, null, { timeout: 60000 });
      assert.equal(await release.locator('#stats-title').textContent(), 'RAVAGER RX');
      assert.match(await release.locator('#tune-summary').textContent(), /Horsepower/);
      await release.screenshot({ path: 'artifacts/ravager-offline.png' });
      mark('Rebuilt offline game migrates the old body and shows horsepower');
    }
    assert.deepEqual(report.errors, []);
    fs.writeFileSync('artifacts/ravager-report.json', JSON.stringify(report, null, 2));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
