import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { placard, polygon, texture } from './art.js';
import { TAU, clamp, mix, smoothstep } from './math.js';

export function reflections(renderer) {
  const room = new RoomEnvironment();
  const generator = new THREE.PMREMGenerator(renderer);
  const environment = generator.fromScene(room, 0.042).texture;
  generator.dispose();
  room.dispose();
  return environment;
}

export function sunLight(scene, extent, resolution) {
  const sun = new THREE.DirectionalLight(0xfff1dd, 2.65);
  sun.castShadow = true;
  sun.shadow.mapSize.set(resolution, resolution);
  Object.assign(sun.shadow.camera, { left: -extent, right: extent, top: extent, bottom: -extent, near: 4, far: 154 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.065;
  sun.shadow.bias = -0.00015;
  sun.shadow.radius = 2;
  scene.add(sun, sun.target);
  aimSun(sun, 0, 0, 0);
  return sun;
}

export function aimSun(sun, x, y, z) {
  sun.target.position.set(x, y, z);
  sun.position.set(x + 49, y + 83, z - 35);
}

function skyNoise(x, y) {
  const hash = (a, b) => {
    const seed = Math.imul(a, 374761393) + Math.imul(b, 668265263);
    const mixed = Math.imul(seed ^ (seed >>> 13), 1274126177);
    return ((mixed ^ (mixed >>> 16)) >>> 0) / 4294967295;
  };
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const u = smoothstep(0, 1, x - ix);
  const v = smoothstep(0, 1, y - iy);
  return mix(mix(hash(ix, iy), hash(ix + 1, iy), u), mix(hash(ix, iy + 1), hash(ix + 1, iy + 1), u), v);
}

function skyTexture(weather) {
  const horizon = new THREE.Color(weather.horizon);
  const zenith = new THREE.Color(weather.zenith);
  const cloudColor = new THREE.Color(weather.cloud);
  const sunColor = new THREE.Color(weather.sun);
  return texture(1024, 512, (ctx, width, height) => {
    const image = ctx.createImageData(width, height);
    const clouds = (x, y) => 0.53 * skyNoise(x, y) + 0.26 * skyNoise(x * 2.1 + 2.2, y * 2.1 + 2.2)
      + 0.14 * skyNoise(x * 4.2, y * 4.2) + 0.07 * skyNoise(x * 8.3 + 21, y * 8.3 + 21);
    const toSrgb = (value) => (1.055 * clamp(value, 0, 1) ** (1 / 2.4) - 0.055) * 255;
    const angles = Array.from({ length: width }, (_, column) => [Math.cos(column / width * TAU), Math.sin(column / width * TAU)]);
    for (let row = 0; row < height; row++) {
      const y = Math.cos(row / height * Math.PI);
      const ring = Math.sin(row / height * Math.PI);
      const blend = smoothstep(-0.04, 0.67, y);
      const cloudFade = smoothstep(0.035, 0.19, y);
      for (let column = 0; column < width; column++) {
        const x = -angles[column][0] * ring;
        const z = angles[column][1] * ring;
        const glow = Math.max(0, x * 0.49 + y * 0.83 - z * 0.35) ** 23 * weather.light * 0.080;
        let r = mix(horizon.r, zenith.r, blend) + glow * sunColor.r;
        let g = mix(horizon.g, zenith.g, blend) + glow * sunColor.g;
        let b = mix(horizon.b, zenith.b, blend) + glow * sunColor.b;
        if (cloudFade > 0) {
          const cx = x * 1.45 / (y + 0.14) + 5.9;
          const cy = z * 1.45 / (y + 0.14) - 2.5;
          const shape = clouds(cx, cy);
          const density = smoothstep(weather.cloudBase, weather.cloudBase + 0.155, shape) * cloudFade;
          const light = clamp(0.79 + (shape - clouds(cx + 0.23, cy - 0.15)) * 2.7, 0.65, 1);
          r = mix(r, cloudColor.r * light, density);
          g = mix(g, cloudColor.g * light, density);
          b = mix(b, cloudColor.b * light, density);
        }
        const index = (row * width + column) * 4;
        image.data[index] = toSrgb(r);
        image.data[index + 1] = toSrgb(g);
        image.data[index + 2] = toSrgb(b);
        image.data[index + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
  });
}

export function makeSky(weather) {
  const material = new THREE.MeshBasicMaterial({ map: skyTexture(weather), side: THREE.BackSide, fog: false, depthWrite: false });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(620, 24, 16), material);
  sky.renderOrder = 1000;
  sky.frustumCulled = false;
  return sky;
}

export function trackSign(title, caption, width = 1024, height = 230) {
  return placard(width, height, (ctx, w, h) => {
    ctx.fillStyle = '#172129';
    ctx.fillRect(0, 0, w, h);
    for (let y = 4; y < h; y += 5) {
      ctx.fillStyle = '#f8faec07';
      ctx.fillRect(0, y, w, 1);
    }
    for (let i = 0; i < 3; i++) {
      const x = w * 0.047 + i * h * 0.12;
      polygon(ctx, '#d8f464', [[x + h * 0.13, h * 0.23], [x + h * 0.22, h * 0.23],
        [x + h * 0.076, h * 0.79], [x - h * 0.015, h * 0.79]]);
    }
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#edf4eb';
    ctx.font = `italic 900 ${h * 0.48}px Arial, sans-serif`;
    ctx.fillText(title, w * 0.19, h * 0.43, w * 0.76);
    ctx.fillStyle = '#b8d457';
    ctx.font = `bold ${h * 0.12}px Arial, sans-serif`;
    ctx.fillText(caption, w * 0.20, h * 0.758, w * 0.74);
    ctx.fillStyle = '#a9bf60';
    ctx.fillRect(0, h - h * 0.024, w, h * 0.024);
  });
}

export { createGarage } from './garage-scene.js';
