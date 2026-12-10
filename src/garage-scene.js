import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { bakeStatic, box, cylinder, placard, polygon, texture } from './art.js';
import { TAU, randomGenerator } from './math.js';
import { sunLight, trackSign } from './world.js';

// Original workshop layout from Dirtline.io-mp fix, with softer lighting and
// finer concrete. The rear inspection light frame is intentionally omitted.
function concrete() {
  const map = texture(768, 768, (ctx, w, h) => {
    const random = randomGenerator(572);
    ctx.fillStyle = '#4c565c';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 14000; i++) {
      const radius = 0.6 + random() ** 4 * 5;
      ctx.fillStyle = random() > 0.48 ? '#c3caca0c' : '#10141a10';
      ctx.fillRect(random() * w, random() * h, radius, radius * 0.77);
    }
    for (let i = 0; i < 8; i++) {
      const x = random() * w;
      const y = random() * h;
      const spread = 30 + random() * 120;
      const wash = ctx.createRadialGradient(x, y, 1, x, y, spread);
      wash.addColorStop(0, i % 4 === 0 ? '#cab4870c' : '#08111616');
      wash.addColorStop(1, '#101c2000');
      ctx.fillStyle = wash;
      ctx.fillRect(x - spread, y - spread, spread * 2, spread * 2);
    }
    ctx.strokeStyle = '#242d3638';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(1.5, 1.5, w - 3, h - 3);
    ctx.fillStyle = '#b0b7b71c';
    ctx.fillRect(5, 5, w - 10, 2);
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(5, 4);
  return new THREE.MeshStandardMaterial({ map, roughness: 0.76, metalness: 0.04 });
}

export function createGarage(environment) {
  RectAreaLightUniformsLib.init();
  const scene = new THREE.Scene();
  scene.name = 'Dirtline workshop';
  scene.background = new THREE.Color(0x242d32);
  scene.environment = environment;
  scene.environmentIntensity = 0.55;
  scene.add(new THREE.HemisphereLight(0xe5edf1, 0x383d3f, 0.95));
  // Keep the photographic key inside the workshop roof so its shadows agree
  // with the overhead fixtures, rather than shining through from outdoors.
  const key = sunLight(scene, 9, 2048);
  key.position.set(4.0, 4.8, -4.6);
  key.target.position.set(0, 0.65, 0);
  key.color.setHex(0xfff7ea);
  key.intensity = 2.2;
  key.shadow.normalBias = 0.018;
  key.shadow.intensity = 0.52;
  key.shadow.radius = 4;
  key.shadow.camera.near = 0.3;
  key.shadow.camera.far = 28;
  key.shadow.camera.updateProjectionMatrix();
  const fill = new THREE.DirectionalLight(0xc7e7f5, 0.6);
  fill.position.set(-6, 2.8, 4);
  scene.add(fill);
  // Broad area lights create soft paint highlights instead of point-light glare.
  for (const [color, intensity, x, y, z, width] of [
    [0xfff5e7, 4.7, -3.1, 5.0, -1.6, 4.5],
    [0xe5edf5, 3.5, 3.1, 5.0, 2.85, 3.8],
  ]) {
    const light = new THREE.RectAreaLight(color, intensity, width, 0.65);
    light.position.set(x, y, z);
    light.lookAt(0, 0.65, 0);
    scene.add(light);
  }

  const staticSet = new THREE.Group();
  staticSet.name = 'Workshop fixtures';
  scene.add(staticSet);
  const make = (color, roughness = 0.78, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const wall = make(0x3d484d);
  const panel = make(0x253038);
  const steel = make(0x4b5960, 0.49, 0.38);
  const steelDark = make(0x202b32, 0.66, 0.27);
  const floorMark = make(0xb1bd72);
  const rubber = make(0x1c2226, 0.94);
  const bench = make(0x50616a, 0.49, 0.25);
  const handle = make(0x91a0a4, 0.48, 0.48);
  const mat = make(0x222e31, 0.92);
  const cabinet = make(0x34535e, 0.47, 0.24);
  const amber = make(0xb76a39);
  const roof = make(0x2c343a);
  const led = new THREE.MeshBasicMaterial({ color: 0xf0f5e4 });
  const glass = placard(448, 96, (ctx, w, h) => {
    const gradient = ctx.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, '#637f91');
    gradient.addColorStop(0.32, '#a9c7d4');
    gradient.addColorStop(1, '#d0dce0');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    polygon(ctx, '#eef3e24a', [[21, 0], [91, 0], [159, h], [89, h]]);
    polygon(ctx, '#6a8b9e55', [[330, 0], [357, 0], [413, h], [386, h]]);
  }, true);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(30, 26), concrete());
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.018;
  ground.receiveShadow = true;
  scene.add(ground);
  // An inset workshop pad and interrupted illuminated ring frame the car.
  const pad = new THREE.Mesh(new THREE.CircleGeometry(4.45, 96), make(0x3d4a53, 0.59, 0.22));
  pad.rotation.x = -Math.PI / 2;
  pad.position.y = -0.012;
  pad.receiveShadow = true;
  staticSet.add(pad);
  for (const [radius, thickness, material, start, sweep] of [
    [4.47, 0.085, steelDark, 0, TAU],
    [4.36, 0.035, new THREE.MeshBasicMaterial({ color: 0xbbe7f3 }), 0.16, Math.PI * 1.58],
    [4.25, 0.014, steel, 0, TAU],
  ]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(radius, radius + thickness, 96, 1, start, sweep), material);
    ring.rotation.x = -Math.PI / 2; ring.position.y = -0.007; staticSet.add(ring);
  }
  // Flush inspection deck: radial markers, illuminated edge segments and
  // recessed wheel tracks give the car a clear, purpose-built display space.
  const iceLed = new THREE.MeshBasicMaterial({ color: 0x91d9eb });
  const deckTrim = make(0x92a3aa, 0.38, 0.58);
  for (let index = 0; index < 48; index++) {
    const angle = index / 48 * TAU;
    const tick = box(staticSet, index % 4 === 0 ? deckTrim : steelDark, 0.025, 0.009,
      index % 4 === 0 ? 0.27 : 0.12, Math.sin(angle) * 4.1, -0.003, Math.cos(angle) * 4.1, false);
    tick.rotation.y = angle;
  }
  for (let index = 0; index < 8; index++) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(4.48, 4.53, 16, 1, index * TAU / 8 + 0.08, TAU / 8 - 0.17), iceLed);
    ring.rotation.x = -Math.PI / 2; ring.position.y = -0.003; staticSet.add(ring);
  }
  for (const x of [-1.0, 1.0]) {
    box(staticSet, steelDark, 0.52, 0.012, 5.45, x, -0.005, 0, false);
    for (const z of [-2.5, 2.5]) box(staticSet, deckTrim, 0.52, 0.014, 0.1, x, 0.001, z, false);
  }
  // Keep the original workshop composition, with the old rear light frame
  // removed. Its broad fill comes from the roof, above the car's silhouette.
  const bayLight = new THREE.RectAreaLight(0xc8e7f3, 2.0, 5.0, 0.8);
  bayLight.position.set(0, 5.12, 2.85); bayLight.lookAt(0, 0.5, 0); scene.add(bayLight);
  box(staticSet, wall, 21, 5.6, 0.37, 1.1, 2.77, 5.7);
  box(staticSet, panel, 0.36, 5.6, 15.7, -8.6, 2.77, -1.95);
  box(staticSet, roof, 20.5, 0.38, 14.0, 1.4, 5.76, -1.05);
  box(staticSet, steelDark, 20, 0.48, 0.09, 1, 0.24, 5.46);
  for (let x = -8.1; x < 10; x += 0.32) box(staticSet, panel, 0.045, 3.8, 0.06, x, 2.75, 5.46, false);
  const limeLed = new THREE.MeshBasicMaterial({ color: 0xb9d581 });
  for (const x of [-3.35, 5.12]) {
    box(staticSet, steelDark, 0.15, 3.5, 0.1, x, 2.25, 5.34, false);
    box(staticSet, limeLed, 0.035, 3.34, 0.03, x, 2.25, 5.27, false);
  }
  const rimLight = new THREE.RectAreaLight(0xc4dce5, 2.5, 4.2, 1.0);
  rimLight.position.set(-3.8, 2.9, 3.8); rimLight.lookAt(0, 0.8, 0); scene.add(rimLight);
  box(staticSet, steel, 20, 0.12, 0.12, 1, 0.83, 5.4);
  for (const x of [-8.35, -4.5, 0.3, 5.0, 9.9]) {
    box(staticSet, steelDark, 0.20, 5.6, 0.32, x, 2.78, 5.37);
    box(staticSet, steel, 0.16, 0.34, 13.5, x, 5.49, -1.35);
  }
  for (const x of [-6.425, -2.10, 2.65, 7.45]) {
    box(staticSet, steelDark, 3.49, 0.94, 0.18, x, 4.66, 5.39);
    const lightWindow = new THREE.Mesh(new THREE.PlaneGeometry(3.35, 0.76), glass);
    lightWindow.position.set(x, 4.66, 5.287);
    lightWindow.rotation.y = Math.PI;
    staticSet.add(lightWindow);
    for (const dx of [-1.08, 0, 1.08]) box(staticSet, steel, 0.056, 0.79, 0.063, x + dx, 4.66, 5.27, false);
    box(staticSet, steel, 3.36, 0.045, 0.06, x, 4.67, 5.26, false);
  }
  for (const z of [-6.0, -1.6, 2.85]) {
    box(staticSet, steelDark, 20, 0.31, 0.25, 1.12, 5.50, z);
    for (const x of [-4.15, 3.39]) {
      box(staticSet, panel, 4.73, 0.15, 0.35, x, 5.27, z);
      box(staticSet, led, 4.51, 0.044, 0.20, x, 5.18, z, false);
    }
  }

  const signage = new THREE.Mesh(new THREE.PlaneGeometry(7.3, 1.62), trackSign('DIRTLINE', 'S E R V I C E   B A Y   /   0 1'));
  signage.position.set(1.05, 3.15, 5.14);
  signage.rotation.y = Math.PI;
  signage.receiveShadow = true;
  signage.name = 'Garage wall lettering';
  scene.add(signage);
  box(staticSet, steelDark, 7.53, 1.78, 0.13, 1.05, 3.15, 5.27);
  const monitor = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.48), placard(768, 448, (ctx, w, h) => {
    ctx.fillStyle = '#0d211b'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#294737'; ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 48) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 0; y < h; y += 48) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    ctx.fillStyle = '#d3e4b8'; ctx.font = 'bold 27px Arial'; ctx.fillText('DIRTLINE / RACE ENGINEERING', 32, 53);
    ctx.fillStyle = '#92a984'; ctx.font = '16px Arial'; ctx.fillText('POWER DELIVERY     /     VEHICLE DIAGNOSTICS', 32, 87);
    ctx.beginPath(); ctx.moveTo(40, 340);
    for (let x = 40; x < 730; x += 8) ctx.lineTo(x, 340 - Math.sin((x - 40) / 690 * Math.PI * .8) * 162);
    ctx.strokeStyle = '#d9f65e'; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = '#d3e4b8'; ctx.font = 'bold 19px Arial'; ctx.fillText('SYSTEMS READY', 32, 411);
  }, true));
  monitor.position.set(6.85, 2.83, 5.23); monitor.rotation.y = Math.PI; staticSet.add(monitor);
  box(staticSet, steelDark, 2.55, 1.64, 0.12, 6.85, 2.83, 5.33, false);
  const padLabel = new THREE.Mesh(new THREE.PlaneGeometry(4.8, .9), placard(1024, 192, (ctx, w, h) => {
    ctx.fillStyle = '#48534a'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#c1ccac'; ctx.font = 'italic bold 81px Arial'; ctx.fillText('01', 22, 112);
    ctx.font = 'bold 23px Arial'; ctx.fillText('DIRTLINE RACE DIVISION', 180, 81);
    ctx.fillStyle = '#a6b39c'; ctx.font = '16px Arial'; ctx.fillText('BUILT FOR THE GRID / SERVICE BAY', 183, 118);
  }));
  padLabel.rotation.set(-Math.PI / 2, 0, Math.PI); padLabel.position.set(0, -.008, -4.98); staticSet.add(padLabel);
  for (const z of [-3.1, 3.1]) box(staticSet, floorMark, 5.48, 0.011, 0.073, 0.0, 0.001, z, false);
  for (const x of [-2.74, 2.74]) {
    for (let z = -2.85; z <= 2.85; z += 0.57) box(staticSet, floorMark, 0.075, 0.011, 0.269, x, 0.002, z, false);
  }
  for (const x of [-2.21, 2.21]) {
    box(staticSet, mat, 0.48, 0.015, 4.2, x, -0.007, 0.4, false);
    for (const z of [-1.9, -1.4, -0.9, 1.1, 1.6, 2.1]) {
      const stripe = box(staticSet, floorMark, 0.075, 0.012, 0.34, x, 0.008, z, false);
      stripe.rotation.y = 0.62;
    }
  }

  for (const x of [-5.52, 2.20]) {
    box(staticSet, steelDark, 2.55, 0.95, 0.70, x, 0.50, 4.53);
    box(staticSet, bench, 2.75, 0.12, 0.84, x, 1.02, 4.51);
    for (const offset of [-0.76, 0, 0.76]) {
      for (const y of [0.25, 0.47, 0.69, 0.87]) {
        box(staticSet, cabinet, 0.70, 0.15, 0.075, x + offset, y, 4.14);
        box(staticSet, handle, 0.33, 0.024, 0.068, x + offset, y + 0.02, 4.077);
      }
    }
    for (const [offset, shade] of [[0.74, amber], [1.02, handle], [-1.0, steelDark]]) {
      box(staticSet, shade, 0.205, 0.32, 0.177, x + offset, 1.24, 4.55);
      cylinder(staticSet, steelDark, 0.047, 0.06, x + offset, 1.428, 4.55, 10);
    }
  }
  // Workshop tool wall, racing helmets and a low rolling service trolley.
  box(staticSet, steelDark, 2.7, 1.15, 0.09, -5.52, 2.08, 5.20, false);
  for (let column = 0; column < 7; column++) {
    const x = -6.54 + column * 0.34;
    const toolLength = 0.35 + column % 3 * 0.09;
    box(staticSet, handle, 0.055, toolLength, 0.045, x, 2.36 - toolLength / 2, 5.12, false);
    const head = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.022, 6, 12), handle);
    head.position.set(x, 2.40, 5.12); staticSet.add(head);
  }
  box(staticSet, cabinet, 1.15, 0.71, 0.66, -5.52, 0.48, 1.9);
  box(staticSet, steel, 1.26, 0.08, 0.76, -5.52, 0.88, 1.9);
  for (const y of [0.3, 0.5, 0.7]) box(staticSet, handle, 0.64, 0.025, 0.05, -5.52, y, 1.53, false);
  for (const x of [-5.92, -5.12]) for (const z of [1.67, 2.14]) {
    const caster = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.07, 12), rubber);
    caster.rotation.z = Math.PI / 2; caster.position.set(x, 0.10, z); staticSet.add(caster);
  }
  for (const [x, color] of [[1.7, 0xe4e7df], [2.55, 0xc4e36b]]) {
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12, 0, TAU, 0, Math.PI * 0.63), make(color, 0.27, 0.22));
    helmet.position.set(x, 1.15, 4.45); staticSet.add(helmet);
    box(staticSet, steelDark, 0.29, 0.075, 0.025, x, 1.22, 4.23, false);
  }
  for (const [x, z, count] of [[5.3, 4.2, 4], [6.2, 4.5, 3], [-7.6, 3.9, 3]]) {
    for (let index = 0; index < count; index++) {
      const tire = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.117, 10, 28), rubber);
      tire.rotation.x = Math.PI / 2;
      tire.position.set(x, 0.116 + index * 0.228, z);
      tire.castShadow = true;
      tire.receiveShadow = true;
      staticSet.add(tire);
    }
  }
  for (const x of [-8.13, 7.35, 8.10]) {
    cylinder(staticSet, amber, 0.097, 0.91, x, 0.446, 5.03, 10);
    cylinder(staticSet, floorMark, 0.101, 0.078, x, 0.74, 5.03, 10);
  }
  bakeStatic(staticSet);
  return scene;
}
