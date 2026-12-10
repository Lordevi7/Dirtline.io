import * as THREE from 'three';
import { clamp, randomGenerator } from './math.js';
import { WHEELS } from './race.js';
import { SURFACES } from './track.js';

const MAX_PARTICLES = 540;
const MAX_MARKS = 900;
const DUST_COLORS = Object.fromEntries(Object.entries(SURFACES).map(([key, data]) => [key, new THREE.Color(data.dust)]));

function attribute(geometry, name, array, size) {
  geometry.setAttribute(name, new THREE.BufferAttribute(array, size).setUsage(THREE.DynamicDrawUsage));
}

export function createRaceEffects() {
  const root = new THREE.Group();
  const particles = Array.from({ length: MAX_PARTICLES }, () => ({ life: 0 }));
  const positions = new Float32Array(MAX_PARTICLES * 3);
  const colors = new Float32Array(MAX_PARTICLES * 3);
  const styles = new Float32Array(MAX_PARTICLES * 2);
  const tracks = new Float32Array(MAX_MARKS * 18);
  const particleGeometry = new THREE.BufferGeometry();
  attribute(particleGeometry, 'position', positions, 3);
  attribute(particleGeometry, 'tint', colors, 3);
  attribute(particleGeometry, 'style', styles, 2);
  particleGeometry.setDrawRange(0, 0);
  const cloud = new THREE.ShaderMaterial({
    uniforms: { scale: { value: 600 } }, transparent: true, depthWrite: false,
    vertexShader: `
      attribute vec3 tint;
      attribute vec2 style;
      uniform float scale;
      varying vec4 paint;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        paint = vec4(tint, style.y);
        gl_PointSize = clamp(scale * style.x / max(0.5, -mv.z), 1.0, 104.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying vec4 paint;
      void main() {
        float radius = length(gl_PointCoord - vec2(0.5)) * 2.0;
        float soft = (1.0 - smoothstep(0.05, 1.0, radius));
        gl_FragColor = vec4(paint.rgb, paint.a * soft * soft);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const spray = new THREE.Points(particleGeometry, cloud);
  spray.frustumCulled = false;
  spray.renderOrder = 3;

  const trackGeometry = new THREE.BufferGeometry();
  attribute(trackGeometry, 'position', tracks, 3);
  trackGeometry.setDrawRange(0, 0);
  const marks = new THREE.Mesh(trackGeometry, new THREE.MeshBasicMaterial({ color: 0x241b16, side: THREE.DoubleSide,
    transparent: true, opacity: 0.27, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  marks.frustumCulled = false;
  root.add(marks, spray);
  const random = randomGenerator(8544);
  const emitters = [];
  let nextParticle = 0;
  let nextMark = 0;
  let markCount = 0;

  function leaveMark(previous, current) {
    const dx = current.x - previous.x;
    const dz = current.z - previous.z;
    const length = Math.hypot(dx, dz);
    if (length < 0.24 || length > 3.6) return false;
    const x = -dz / length * 0.108;
    const z = dx / length * 0.108;
    const a = [previous.x - x, previous.y + 0.029, previous.z - z];
    const b = [previous.x + x, previous.y + 0.029, previous.z + z];
    const c = [current.x - x, current.y + 0.029, current.z - z];
    const d = [current.x + x, current.y + 0.029, current.z + z];
    tracks.set([...a, ...b, ...c, ...c, ...b, ...d], nextMark * 18);
    nextMark = (nextMark + 1) % MAX_MARKS;
    markCount = Math.min(MAX_MARKS, markCount + 1);
    return true;
  }

  function emit(car, dt) {
    const emitter = emitters[car.index];
    const speed = Math.abs(car.speed);
    if (speed < 3 && !car.burningOut) {
      emitter.wheels = null;
      return false;
    }
    const surfaceSpray = car.tyreSurface.reduce((total, name) => total + SURFACES[name].spray, 0) * 0.25;
    const scrub = Math.max(...car.tyreSlip);
    const skidding = car.drifting || car.wheelspin > 0.30 || (car.braking && scrub > 0.28);
    if (!surfaceSpray && !skidding) {
      emitter.wheels = null;
      return false;
    }
    const fx = -Math.sin(car.yaw);
    const fz = -Math.cos(car.yaw);
    const contacts = WHEELS.map(([x, z], index) => {
      const side = x * car.tune.width;
      return { x: car.x - fx * z - fz * side, y: car.wheels[index], z: car.z - fz * z + fx * side, side };
    });
    const tyreSources = car.burningOut ? [2,3] : [2, 3, 0, 1].filter((wheel) => SURFACES[car.tyreSurface[wheel]].spray > 0 || car.tyreSlip[wheel] > 0.21);
    if (!tyreSources.length) return false;
    emitter.amount += dt * clamp(speed * surfaceSpray * 1.17 + (skidding ? 15 + scrub * 9 : 0), 4, 66);
    while (emitter.amount >= 1) {
      emitter.amount--;
      const wheel = tyreSources[nextParticle % tyreSources.length];
      const contact = contacts[wheel];
      const name = car.tyreSurface[wheel];
      const wet = name === 'wet' || name === 'ice';
      const clod = name === 'mud' && random() < 0.72;
      const lifetime = clod || wet ? 0.30 + random() * 0.34 : 0.53 + random() * 0.75;
      const tint = DUST_COLORS[name];
      const throwBack = speed * (wet ? 0.38 : 0.26) + 1.2;
      const scatter = Math.sign(contact.side) * (1.1 + random() * (wet ? 3.2 : 2.2));
      Object.assign(particles[nextParticle], { life: lifetime, lifetime, x: contact.x, y: contact.y + 0.09, z: contact.z, ground: contact.y,
        vx: car.vx * 0.27 - fx * throwBack - fz * scatter + (random() - 0.5) * 2.6,
        vy: 0.39 + random() * (clod ? 4.3 : wet ? 1.8 : 1.05),
        vz: car.vz * 0.27 - fz * throwBack + fx * scatter + (random() - 0.5) * 2.6,
        size: clod ? 0.10 + random() * 0.18 : wet ? 0.26 + random() * 0.33 : 0.42 + random() * 0.36,
        tint, clod, wet });
      nextParticle = (nextParticle + 1) % MAX_PARTICLES;
    }
    if (!skidding) {
      emitter.wheels = null;
      return false;
    }
    const rear = contacts.slice(2);
    const previous = emitter.wheels;
    if (!previous || Math.hypot(previous[0].x - rear[0].x, previous[0].z - rear[0].z) > 3.6) {
      emitter.wheels = rear;
      return false;
    }
    const first = leaveMark(previous[0], rear[0]);
    const second = leaveMark(previous[1], rear[1]);
    if (first || second) emitter.wheels = rear;
    return first || second;
  }

  return {
    root,
    reset(cars) {
      nextParticle = nextMark = markCount = 0;
      emitters.length = 0;
      for (const car of cars) emitters.push({ amount: car.index * 0.14, wheels: null });
      for (const item of particles) item.life = 0;
      particleGeometry.setDrawRange(0, 0);
      trackGeometry.setDrawRange(0, 0);
    },
    resize(height, fov) {
      cloud.uniforms.scale.value = height / (2 * Math.tan(fov * Math.PI / 360));
    },
    step(race, dt) {
      const focus = race.multiplayer && (race.player.finished || race.player.disconnected)
        ? race.cars.find(car => !car.finished && !car.disconnected) ?? race.player : race.player;
      let drawnMark = false;
      for (const car of race.cars) {
        if (car.finished || car.disconnected || (car.x - focus.x) ** 2 + (car.z - focus.z) ** 2 > 155 ** 2) continue;
        drawnMark = emit(car, dt) || drawnMark;
      }
      let count = 0;
      for (const particle of particles) {
        if (particle.life <= 0) continue;
        particle.life -= dt;
        if (particle.life <= 0) continue;
        particle.x += particle.vx * dt;
        particle.y += particle.vy * dt;
        particle.z += particle.vz * dt;
        if (particle.clod || particle.wet) {
          particle.vy -= dt * (particle.clod ? 8.9 : 5.8);
          if (particle.y < particle.ground - 0.10) {
            particle.life = 0;
            continue;
          }
        }
        const age = 1 - particle.life / particle.lifetime;
        positions.set([particle.x, particle.y, particle.z], count * 3);
        colors.set([particle.tint.r, particle.tint.g, particle.tint.b], count * 3);
        styles.set([particle.size * (1 + age * (particle.clod ? 0.42 : 2.05)), (1 - age) * (particle.clod ? 0.72 : particle.wet ? 0.41 : 0.29)], count * 2);
        count++;
      }
      for (const entry of Object.values(particleGeometry.attributes)) entry.needsUpdate = true;
      particleGeometry.setDrawRange(0, count);
      if (drawnMark) {
        trackGeometry.attributes.position.needsUpdate = true;
        trackGeometry.setDrawRange(0, markCount * 6);
      }
    },
  };
}
