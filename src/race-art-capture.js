// Asset authoring only: imported by artifacts/capture-race-art.cjs, never by the game.
import * as THREE from 'three';
import { createCarArt, makeCarView, disposeCarView } from './car.js';
import { createCircuitScene } from './circuit-scene.js';
import { Circuit } from './track.js';
import { COURSES, WEATHER } from './courses.js';
import { DRIVERS } from './race.js';
import { aimSun, reflections } from './world.js';
import { COMPETITIVE_MAPS } from './competitive-events.js';

const eventShots = {
  'purist-grid': { course: COURSES[1], fraction: .57, weather: 'dust', paint: '#eee3c8', accent: '#f47c32', camera: [6.4, 1.3, -3.5], pack: [0, -5.5, -12], roll: .025 },
  'coast-marathon': { course: COURSES[6], fraction: .69, paint: '#674988', accent: '#eae6ff', camera: [-6.4, 3.6, 5.1], pack: [0, 7.5, 16], roll: -.045 },
  rallycross: { map: 'rx-quarry', fraction: .49, paint: '#e65026', accent: '#ffdb81', body: 'ravager', camera: [7.8, 1.65, -5.9], yaw: .16, roll: -.055 },
  budget: { map: 'budget-orchard', fraction: .58, paint: '#227c67', accent: '#fff1cc', camera: [-7.8, 4.6, 6.8], roll: .022, pack: [0, 7, 15] },
  engines: { map: 'v-temple', fraction: .27, paint: '#732649', accent: '#f1b7cb', body: 'fastback', camera: [4.2, 1.55, 7.2], roll: .032 },
  weekly: { map: 'rx-harbor', fraction: .36, paint: '#d6eb55', accent: '#152833', body: 'coupe', camera: [-6, 10, -6], roll: -.10, pack: [0, 4.2, 10, 15] },
};

export function captureCircuitPhoto(course, index) {
  const paints = ['#205b70', '#a34439', '#284f3e', '#57568d'];
  return captureRaceArt('circuit', {
    course, fraction: course.sectors.length ? course.sectors[0].since + .025 : .15 + (index % 6) * .105,
    paint: paints[index % paints.length], accent: '#f5ebc7',
    camera: [index % 3 === 1 ? -7 : 8, 2.8 + index % 4, index % 2 ? -5.8 : 6.0],
    pack: [0, -5.8], roll: index % 2 ? -.025 : .025,
  });
}

export function captureDragPhoto(distance) {
  const short = distance === 201;
  return captureRaceArt('circuit', {
    map: 'drag-strip', distance: distance - 4, dragFinish: distance, pack: [0, -1.7],
    paint: short ? '#13617a' : '#a72e49', accent: short ? '#d8fa56' : '#fbe4be',
    camera: short ? [8, 3.5, 7.8] : [-7.5, 4.8, -7], roll: short ? .025 : -.02,
  });
}

export function captureRaceArt(mode, shot = eventShots[mode]) {
  const purist = mode === true;
  const endurance = mode === 'endurance';
  const drag = mode === 'drag';
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  const thumbnail = mode === 'circuit';
  const width = thumbnail ? 512 : shot ? 1120 : 1536;
  const height = thumbnail ? 256 : shot ? 660 : 1024;
  renderer.setPixelRatio(1); renderer.setSize(width, height);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  const environment = reflections(renderer);
  const course = shot?.course ?? (shot ? COMPETITIVE_MAPS.find(map => map.id === shot.map)
    : drag ? COMPETITIVE_MAPS.find(map => map.drag) : COURSES[endurance ? 6 : purist ? 1 : 0]);
  const track = new Circuit(course);
  if (purist) track.weather = { ...WEATHER.dust };
  if (shot?.weather) track.weather = WEATHER[shot.weather];
  const world = createCircuitScene(track, environment, false);
  const art = createCarArt();
  const distance = shot ? shot.distance ?? track.length * shot.fraction : drag ? 8 : purist ? 420 : 530;
  const hero = track.sample(distance, track.open ? 2.95 : 1.8);
  if (shot?.dragFinish) world.setDragState('racing', shot.dragFinish);
  const offsets = shot?.pack ?? (drag ? [0, -1.4] : [0, -7.5, -15]);
  const cars = offsets.map((offset, index) => {
    const driver = index === 0 ? { ...DRIVERS[0], paint: endurance ? '#584182' : purist ? '#e2d7b1' : '#15465c',
      accent: endurance ? '#e7e2fc' : purist ? '#ef6d30' : '#d9ff54', ink: purist ? '#323a3d' : '#111d24' } : DRIVERS[index];
    if (shot && index === 0) Object.assign(driver, { body: shot.body ?? 'stock', paint: shot.paint, accent: shot.accent });
    const point = track.sample(distance + offset, track.open ? index === 0 ? 2.95 : -2.95 : index % 2 ? -2.6 : 1.8);
    const car = makeCarView(driver, art, { aero: purist ? 1 : 3, width: purist ? 1.036 : 1.108 });
    car.root.position.set(point.x, point.y, point.z);
    car.root.rotation.y = Math.atan2(-point.tx, -point.tz) + (index === 0 ? shot?.yaw ?? 0 : 0);
    car.body.rotation.z = purist ? -0.024 : 0.028;
    car.body.position.y = -0.015;
    for (const wheel of car.wheels) wheel.spin.rotation.x = 0.4 + index;
    world.scene.add(car.root); return car;
  });
  const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 1000);
  camera.position.set(hero.x + hero.tx * 7.4 + hero.nx * 5.1, hero.y + 2.5,
    hero.z + hero.tz * 7.4 + hero.nz * 5.1);
  camera.lookAt(hero.x - hero.tx * 1.7 - hero.nx * 0.7, hero.y + 0.55, hero.z - hero.tz * 1.7 - hero.nz * 0.7);
  if (shot) {
    const [along, above, side] = shot.camera;
    camera.position.set(hero.x + hero.tx * along + hero.nx * side, hero.y + above, hero.z + hero.tz * along + hero.nz * side);
    camera.lookAt(hero.x + hero.tx * (along < 0 ? 2 : -1), hero.y + .65, hero.z + hero.tz * (along < 0 ? 2 : -1));
  }
  if (drag) {
    world.setDragState('racing', 402);
    camera.position.set(18, 3.9, 10.5);
    camera.lookAt(5.5, 1.9, .2);
    // The export camera faces back toward the start: show the lamps on this face.
    world.scene.traverse(object => {
      if (object.geometry?.type === 'CircleGeometry') {
        object.position.z = -.32;
        object.rotation.y = Math.PI;
      }
    });
    // Small tire-smoke trails use the same faceted shapes as the game scenery.
    const smokeGeometry = new THREE.IcosahedronGeometry(1, 1);
    const smokeMaterial = new THREE.MeshStandardMaterial({color:0xd6dce0, transparent:true, opacity:.17, depthWrite:false, roughness:1});
    for (const lane of [-2.95, 2.95]) for (let i=0; i<7; i++) {
      const smoke = new THREE.Mesh(smokeGeometry, smokeMaterial);
      smoke.position.set(4-i*.48, .36+i*.1, lane + Math.sin(i*2)*.4);
      smoke.scale.set(.52+i*.06, .38+i*.07, .42+i*.05);
      world.scene.add(smoke);
    }
  }
  camera.rotateZ(shot?.roll ?? (purist ? -0.045 : -0.035));
  world.sky.position.copy(camera.position);
  world.focus(hero.x, hero.z);
  aimSun(world.sun, hero.x, hero.y, hero.z);
  const shadowSize = thumbnail ? 512 : 2048;
  world.sun.shadow.mapSize.set(shadowSize, shadowSize);
  const fill = new THREE.DirectionalLight(purist ? '#ffd6a8' : '#d7f5ff', 0.9);
  fill.position.copy(camera.position); world.scene.add(fill);
  renderer.render(world.scene, camera);
  const result = renderer.domElement.toDataURL('image/webp', thumbnail ? .81 : .92);
  for (const car of cars) disposeCarView(car, art);
  world.dispose(); environment.dispose(); renderer.dispose(); renderer.forceContextLoss();
  return result;
}
