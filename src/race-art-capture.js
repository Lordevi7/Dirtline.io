// Asset authoring only: imported by artifacts/capture-race-art.cjs, never by the game.
import * as THREE from 'three';
import { createCarArt, makeCarView, disposeCarView } from './car.js';
import { createCircuitScene } from './circuit-scene.js';
import { Circuit } from './track.js';
import { COURSES, WEATHER } from './courses.js';
import { DRIVERS } from './race.js';
import { aimSun, reflections } from './world.js';

export function captureRaceArt(mode) {
  const purist = mode === true;
  const endurance = mode === 'endurance';
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(1536, 1024);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  const environment = reflections(renderer);
  const track = new Circuit(COURSES[endurance ? 6 : purist ? 1 : 0]);
  if (purist) track.weather = { ...WEATHER.dust };
  const world = createCircuitScene(track, environment, false);
  const art = createCarArt();
  const distance = purist ? 420 : 530;
  const hero = track.sample(distance, 1.8);
  const cars = [0, 1, 2].map((index) => {
    const driver = index === 0 ? { ...DRIVERS[0], paint: endurance ? '#584182' : purist ? '#e2d7b1' : '#15465c',
      accent: endurance ? '#e7e2fc' : purist ? '#ef6d30' : '#d9ff54', ink: purist ? '#323a3d' : '#111d24' } : DRIVERS[index];
    const point = track.sample(distance - index * 7.5, index === 0 ? 1.8 : index === 1 ? -2.6 : 2.4);
    const car = makeCarView(driver, art, { aero: purist ? 1 : 3, width: purist ? 1.036 : 1.108 });
    car.root.position.set(point.x, point.y, point.z);
    car.root.rotation.y = Math.atan2(-point.tx, -point.tz);
    car.body.rotation.z = purist ? -0.024 : 0.028;
    car.body.position.y = -0.015;
    for (const wheel of car.wheels) wheel.spin.rotation.x = 0.4 + index;
    world.scene.add(car.root); return car;
  });
  const camera = new THREE.PerspectiveCamera(46, 1.5, 0.1, 1000);
  camera.position.set(hero.x + hero.tx * 7.4 + hero.nx * 5.1, hero.y + 2.5,
    hero.z + hero.tz * 7.4 + hero.nz * 5.1);
  camera.lookAt(hero.x - hero.tx * 1.7 - hero.nx * 0.7, hero.y + 0.55, hero.z - hero.tz * 1.7 - hero.nz * 0.7);
  camera.rotateZ(purist ? -0.045 : -0.035);
  world.sky.position.copy(camera.position);
  world.focus(hero.x, hero.z);
  aimSun(world.sun, hero.x, hero.y, hero.z);
  world.sun.shadow.mapSize.set(2048, 2048);
  const fill = new THREE.DirectionalLight(purist ? '#ffd6a8' : '#d7f5ff', 0.9);
  fill.position.copy(camera.position); world.scene.add(fill);
  renderer.render(world.scene, camera);
  const result = renderer.domElement.toDataURL('image/webp', 0.94);
  for (const car of cars) disposeCarView(car, art);
  world.dispose(); environment.dispose(); renderer.dispose(); renderer.forceContextLoss();
  return result;
}
