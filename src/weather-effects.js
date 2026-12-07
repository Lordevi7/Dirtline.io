import * as THREE from 'three';
import { texture } from './art.js';
import { randomGenerator, wrap } from './math.js';

export function createPrecipitation(kind, lowDetail, seed) {
  if (!kind) return null;
  const snow = kind === 'snow';
  const count = snow ? (lowDetail ? 230 : 510) : (lowDetail ? 270 : 660);
  const stride = snow ? 3 : 6;
  const random = randomGenerator(seed + 124);
  const area = 52;
  const height = 22;
  const offsets = Array.from({ length: count }, () => [random() * area, random() * height, random() * area, 0.73 + random() * 0.49]);
  const coordinates = new Float32Array(count * stride);
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(coordinates, 3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', position);

  let root;
  if (snow) {
    const flake = texture(32, 32, (ctx) => {
      const fade = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
      fade.addColorStop(0, 'rgba(255,255,255,1)');
      fade.addColorStop(0.37, 'rgba(255,255,255,.80)');
      fade.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = fade;
      ctx.fillRect(0, 0, 32, 32);
    });
    root = new THREE.Points(geometry, new THREE.PointsMaterial({ map: flake, transparent: true, depthWrite: false, size: 0.23, opacity: 0.76 }));
  } else {
    root = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: 0xcbdce9, transparent: true, opacity: 0.32, depthWrite: false }));
  }
  root.frustumCulled = false;
  root.renderOrder = 4;
  let time = 0;
  return { root, update(car, dt, intensity = 1) {
    time += dt;
    if (!snow) root.material.opacity = 0.32 * Math.max(0, Math.min(1, intensity));
    root.position.set(car.x, car.point.y, car.z);
    for (let i = 0; i < count; i++) {
      const [x0, y0, z0, speed] = offsets[i];
      const x = wrap(x0 + time * (snow ? 0.72 : 4.1) - car.x, area) - area * 0.5;
      const y = wrap(y0 - time * speed * (snow ? 2.28 : 19.0), height) - 1.5;
      const z = wrap(z0 + time * speed * (snow ? 0.6 : 1.3) - car.z, area) - area * 0.5;
      const index = i * stride;
      coordinates[index] = x + (snow ? Math.sin(time * 1.8 + i) * 0.74 : 0);
      coordinates[index + 1] = y;
      coordinates[index + 2] = z;
      if (snow) continue;
      coordinates[index + 3] = x - 0.16 * speed;
      coordinates[index + 4] = y + 0.81 * speed;
      coordinates[index + 5] = z - 0.064;
    }
    position.needsUpdate = true;
  } };
}
