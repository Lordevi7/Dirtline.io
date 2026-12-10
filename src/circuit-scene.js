import * as THREE from 'three';
import { bakeStatic, box, quad, surface, texture } from './art.js';
import { TAU, clamp, heading, mix, randomGenerator, smoothstep, wrap } from './math.js';
import { GRID_BOX_HALF_LENGTH, GRID_BOX_HALF_WIDTH, GRID_LANE, GRID_ROWS, GRAVEL_EDGE, isPaved, ROAD_EDGE, TRACK_EDGE, WALL_EDGE } from './track.js';
import { createPrecipitation } from './weather-effects.js';
import { makeSky, sunLight, trackSign } from './world.js';
import { addStadium } from './stadium.js';

const FLAT = new THREE.BoxGeometry(1, 1, 1);
const paved = new THREE.MeshStandardMaterial({ color: 0xf2ecdb, roughness: 0.89, polygonOffset: true, polygonOffsetFactor: -1 });
const charcoal = new THREE.MeshStandardMaterial({ color: 0x20252a, roughness: 0.90 });
const curbRed = new THREE.MeshStandardMaterial({ color: 0xb83c28, roughness: 0.88 });
const gridLime = new THREE.MeshStandardMaterial({ color: 0xc4d85b, roughness: 0.88 });
const sharedMaterials = new Set([paved, charcoal, curbRed, gridLime]);

function groundMap(color, kind, seed) {
  const map = texture(384, 384, (ctx, w, h) => {
    const random = randomGenerator(seed);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, h);
    const light = { asphalt: '#b8b9b629', wet: '#bacee338', gravel: '#d8cdb081', dirt: '#dcb68a46', mud: '#d0a48046', grass: '#c4cc8238', snow: '#f5faff7c', ice: '#d8eff06b' };
    const dark = { asphalt: '#161b2038', wet: '#17263050', gravel: '#41352c84', dirt: '#392a1f55', mud: '#38281f68', grass: '#32462648', snow: '#687e8b37', ice: '#223a4c42' };
    for (let i = 0; i < 28500; i++) {
      const radius = 0.52 + random() ** 4 * (isPaved(kind) ? 1.35 : kind === 'gravel' ? 4 : 2.6);
      ctx.fillStyle = random() < 0.54 ? light[kind] : dark[kind];
      ctx.fillRect(random() * w, random() * h, radius, radius * (0.42 + random()));
    }
    for (let x = 0; x < w; x += 2) {
      const band = Math.abs(x / w - 0.5);
      const tireLine = Math.max(0, 1 - Math.abs(band - 0.159) / 0.065);
      const wash = (0.5 + 0.5 * Math.cos(x * 0.16)) * (0.5 + 0.5 * Math.cos(x * 0.053));
      const alpha = kind === 'mud' ? 0.31 * tireLine + 0.105 * wash : kind === 'dirt' ? 0.18 * tireLine + 0.068 * wash
        : isPaved(kind) ? 0.075 * tireLine + 0.038 * wash : kind === 'snow' ? 0.10 * tireLine + 0.018 * wash : 0.045 * wash;
      ctx.fillStyle = `rgba(19, 16, 12, ${alpha})`;
      ctx.fillRect(x, 0, 2, h);
    }
    if (kind === 'mud' || kind === 'wet' || kind === 'ice') {
      const muddy = kind === 'mud';
      for (let i = 0; i < 23; i++) {
        const x = (random() < 0.5 ? 0.34 : 0.66) * w + (random() - 0.5) * 105;
        const y = random() * h;
        const radius = 1 + random() ** 2 * 13;
        ctx.fillStyle = muddy ? (i % 4 === 0 ? '#ae94706b' : '#4b3a2da8') : (i % 4 === 0 ? '#c5dfea38' : '#293c4756');
        ctx.beginPath();
        ctx.ellipse(x, y, radius, radius * (1.5 + random() * 2.8), random() * 0.15, 0, TAU);
        ctx.fill();
        ctx.fillStyle = muddy ? '#d4bc9b7d' : '#c5e3ee67';
        ctx.fillRect(x - radius * 0.59, y - radius * 1.1, radius * 0.87, 0.9);
      }
    }
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return map;
}

function sceneryMaterial(lowDetail, appearance, physical = {}) {
  return lowDetail ? new THREE.MeshLambertMaterial(appearance) : new THREE.MeshStandardMaterial({ ...appearance, ...physical });
}

function makeTrack(track, lowDetail) {
  const { course, length } = track;
  const colors = { grass: course.grass, gravel: course.gravel ?? '#a28e70', asphalt: '#4c5154', wet: '#3d5059',
    dirt: course.soil, mud: '#6b4e3e', snow: '#b9cad3', ice: '#52717f' };
  const names = [...new Set([course.verge ?? 'grass', course.shoulder ?? 'gravel', course.paved ?? 'asphalt', ...course.sectors.map(({ surface }) => surface)])];
  const materials = names.map((type, index) => {
    const map = groundMap(colors[type], type, course.seed + index * 83);
    if (lowDetail) map.anisotropy = 1;
    const glossy = type === 'wet' || type === 'ice';
    return sceneryMaterial(lowDetail, { map, vertexColors: true }, { roughness: glossy ? 0.39 : type === 'mud' ? 0.53 : 0.93, metalness: glossy ? 0.15 : 0 });
  });
  const edges = [TRACK_EDGE, 12.12, WALL_EDGE, 10.1, GRAVEL_EDGE, 7.55];
  const across = lowDetail ? 12 : 18;
  const columns = [...edges.map((value) => -value), ...Array.from({ length: across + 1 }, (_, i) => mix(-ROAD_EDGE, ROAD_EDGE, i / across)), ...edges.reverse()];
  const rows = lowDetail ? Math.ceil(length / 1.55) : track.samples.length;
  const distances = new Set(Array.from({ length: rows + 1 }, (_, i) => (track.open?track.start:0) + i / rows * length));
  for (const { since, until } of course.sectors) distances.add(since * length).add(until * length);
  const ordered = [...distances].sort((a, b) => a - b);
  const sectionSize = lowDetail ? 65 : 96;
  const result = new THREE.Group();
  for (let start = 0; start < ordered.length - 1; start += sectionSize) {
    result.add(trackSection(track, ordered.slice(start, start + sectionSize + 1), columns, names, materials));
  }
  return result;
}

function trackSection(track, distances, columns, names, materials) {
  const positions = [];
  const uv = [];
  const shades = [];
  const indices = Object.fromEntries(names.map((name) => [name, []]));
  const { length } = track;
  const repeats = Math.round(length / 11.5);
  for (let row = 0; row < distances.length; row++) {
    const s = distances[row];
    for (let column = 0; column < columns.length; column++) {
      const lane = columns[column];
      const point = track.sample(s, lane);
      const falloff = smoothstep(12.12, TRACK_EDGE, Math.abs(lane));
      const y = point.y - falloff * 0.62;
      positions.push(point.x, y, point.z);
      uv.push(0.5 + lane / (ROAD_EDGE * 2), s / length * repeats);
      const wear = 0.91 + 0.049 * Math.sin((s / length) * TAU * 17 + lane * 0.56)
        + 0.043 * Math.cos((s / length) * TAU * 39 + lane * 0.82);
      shades.push(wear, wear, wear);
      if (row === distances.length - 1 || column === columns.length - 1) continue;
      const type = track.surfaceAt((s + distances[row + 1]) / 2, (lane + columns[column + 1]) / 2);
      const a = row * columns.length + column;
      const b = a + columns.length;
      indices[type].push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const geometry = surface(positions, uv, names.flatMap((name) => indices[name]));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3));
  let offset = 0;
  for (let i = 0; i < names.length; i++) {
    const count = indices[names[i]].length;
    if (count > 0) geometry.addGroup(offset, count, i);
    offset += count;
  }
  const mesh = new THREE.Mesh(geometry, materials);
  mesh.receiveShadow = true;
  return mesh;
}

function makeTerrain(track, lowDetail) {
  const material = sceneryMaterial(lowDetail, { vertexColors: true }, { roughness: 1 });
  const group = new THREE.Group();
  const size = 132;
  const halfTiles = Math.ceil((track.radius + 465) / size);
  const segments = lowDetail ? 21 : 27;
  for (let row = -halfTiles; row < halfTiles; row++) {
    for (let column = -halfTiles; column < halfTiles; column++) {
      const x = (column + 0.5) * size;
      const z = (row + 0.5) * size;
      const geometry = new THREE.PlaneGeometry(size, size, segments, segments).rotateX(-Math.PI / 2).translate(x, 0, z);
      group.add(terrainTile(track, geometry, material));
    }
  }
  return group;
}

function terrainTile(track, geometry, material) {
  const positions = geometry.attributes.position;
  const colors = [];
  const deep = new THREE.Color(track.course.grass);
  const pale = new THREE.Color(track.course.lightGrass);
  const dull = new THREE.Color(0x6e8057);
  const color = new THREE.Color();
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    const z = positions.getZ(i);
    const point = track.project(x, z);
    const y = track.groundHeight(x, z, point);
    positions.setY(i, y);
    const meadow = 0.5 + Math.sin(x * 0.044 + z * 0.072) * 0.21 + Math.cos(z * 0.096 - x * 0.053) * 0.19
      + Math.sin(z * 0.18) * Math.cos(x * 0.21) * 0.13;
    const weight = point ? mix(0.17, meadow, smoothstep(TRACK_EDGE, TRACK_EDGE + 16, point.offset)) : meadow;
    color.copy(deep).lerp(pale, clamp(weight, 0, 1))
      .lerp(dull, smoothstep(track.radius - 95, track.radius + 360, Math.hypot(x, z)) * 0.72);
    colors.push(color.r, color.g, color.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}

class Markings {
  constructor(track, material) {
    this.track = track;
    this.material = material;
    this.positions = [];
    this.uvs = [];
    this.indices = [];
  }

  add(s0, s1, lane0, lane1, lift = 0.026) {
    const index = this.positions.length / 3;
    for (const [s, lane] of [[s0, lane0], [s0, lane1], [s1, lane0], [s1, lane1]]) {
      const point = this.track.sample(s, lane);
      this.positions.push(point.x, point.y + lift, point.z);
    }
    this.indices.push(index, index + 1, index + 2, index + 2, index + 1, index + 3);
    this.uvs.push(0, 0, 1, 0, 0, 1, 1, 1);
  }

  mesh() {
    const mesh = new THREE.Mesh(surface(this.positions, this.uvs, this.indices), this.material);
    mesh.receiveShadow = true;
    return mesh;
  }
}

function roadPaint(scene, track) {
  if(track.open){
    const white=new Markings(track,paved),yellow=new Markings(track,gridLime),dark=new Markings(track,charcoal);
    for(const lane of [-6.04,0,6.04])white.add(track.start,track.end,lane-.06,lane+.06);
    white.add(-.08,.08,-6,6);
    for(const lane of [-2.95,2.95]){
      for(const s of [-30,-10])yellow.add(s,s+.15,lane-1.5,lane+1.5);
      for(const edge of [-1.5,1.5]){
        yellow.add(-30,-10,lane+edge-.05,lane+edge+.05);
        yellow.add(-5.5,-.5,lane+edge-.05,lane+edge+.05);
      }
      yellow.add(-5.5,-5.35,lane-1.5,lane+1.5);
      yellow.add(-.65,-.5,lane-1.5,lane+1.5);
      for(const offset of [-.9,.9])dark.add(-29,-11,lane+offset-.16,lane+offset+.16);
    }
    scene.add(white.mesh(),yellow.mesh(),dark.mesh());return;
  }
  const steps = Math.ceil(track.length / 1.25);
  const batch = 91;
  for (let start = 0; start < steps; start += batch) {
    const white = new Markings(track, paved);
    const red = new Markings(track, curbRed);
    for (let i = start; i < Math.min(steps, start + batch); i++) {
      const s = i * track.length / steps;
      const end = (i + 1) * track.length / steps;
      if (!isPaved(track.surfaceAt(s + 0.25, 0))) continue;
      white.add(s, end, -6.10, -5.98);
      white.add(s, end, 5.98, 6.10);
      const curve = track.sample(s).curve;
      if (Math.abs(curve) < 0.0095 || s < 7 || s > track.length - 46) continue;
      const stripe = Math.floor(i / 2) % 2 ? red : white;
      if (curve < 0) stripe.add(s, end, -6.55, -6.14, 0.035);
      else stripe.add(s, end, 6.14, 6.55, 0.035);
    }
    for (const markings of [white, red]) if (markings.indices.length) scene.add(markings.mesh());
  }

  const white = new Markings(track, paved);
  const dark = new Markings(track, charcoal);
  const yellow = new Markings(track, gridLime);
  const cells = 16;
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < cells; i++) {
      const color = (row + i) % 2 === 0 ? white : dark;
      color.add(row * 0.45 - 0.67, (row + 1) * 0.45 - 0.67, mix(-5.97, 5.97, i / cells), mix(-5.97, 5.97, (i + 1) / cells), 0.038);
    }
  }
  for (const s of GRID_ROWS) {
    for (const lane of [-GRID_LANE, GRID_LANE]) {
      const w = GRID_BOX_HALF_WIDTH, length = GRID_BOX_HALF_LENGTH;
      white.add(s - length, s - length + 0.13, lane - w, lane + w);
      white.add(s - length, s + length, lane - w, lane - w + 0.10);
      white.add(s - length, s + length, lane + w - 0.10, lane + w);
    }
  }
  const s = GRID_ROWS.at(-1);
  yellow.add(s - 2.57, s - 2.41, -1.13, 1.13);
  yellow.add(s - 2.57, s - 1.22, -1.13, -1.01);
  yellow.add(s - 2.57, s - 1.22, 1.01, 1.13);
  scene.add(white.mesh(), dark.mesh(), yellow.mesh());
}

function instanceBatch(scene, geometry, material, data, shadows) {
  const mesh = new THREE.InstancedMesh(geometry, material, data.length);
  const dummy = new THREE.Object3D();
  dummy.rotation.order = 'YXZ';
  for (let i = 0; i < data.length; i++) {
    const { x, y, z, sx = 1, sy = 1, sz = 1, yaw = 0, pitch = 0, roll = 0, color } = data[i];
    dummy.position.set(x, y, z);
    dummy.rotation.set(pitch, yaw, roll);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    if (color) mesh.setColorAt(i, color);
  }
  mesh.castShadow = shadows;
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  scene.add(mesh);
}

function instances(scene, geometry, material, data, shadows = false) {
  const tiles = new Map();
  for (const entry of data) {
    const key = `${Math.floor(entry.x / 84)},${Math.floor(entry.z / 84)}`;
    if (!tiles.has(key)) tiles.set(key, []);
    tiles.get(key).push(entry);
  }
  for (const tile of tiles.values()) instanceBatch(scene, geometry, material, tile, shadows);
}

function barriers(scene, track, lowDetail) {
  const beams = [];
  const lower = [];
  const supports = [];
  const reflectors = [];
  const segments = Math.round(track.length / (lowDetail ? 4.45 : 3.55));
  for (const side of [-1, 1]) {
    for (let i = 0; i < segments; i++) {
      const s = (track.open?track.start:0) + i / segments * track.length;
      const a = track.sample(s, WALL_EDGE * side);
      const b = track.sample((track.open?track.start:0) + (i + 1) / segments * track.length, WALL_EDGE * side);
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const horizontal = Math.hypot(dx, dz);
      const common = { x: (a.x + b.x) * 0.5, z: (a.z + b.z) * 0.5, yaw: Math.atan2(dx, dz),
        pitch: -Math.atan2(b.y - a.y, horizontal), sz: Math.hypot(horizontal, b.y - a.y) + 0.045 };
      beams.push({ ...common, y: (a.y + b.y) * 0.5 + 0.76, sx: 0.141, sy: 0.205 });
      lower.push({ ...common, x: common.x + a.nx * side * 0.03, z: common.z + a.nz * side * 0.03,
        y: (a.y + b.y) * 0.5 + 0.45, sx: 0.13, sy: 0.145 });
      supports.push({ x: a.x + a.nx * side * 0.09, y: a.y + 0.39, z: a.z + a.nz * side * 0.09,
        yaw: common.yaw, sx: 0.23, sy: 0.94, sz: 0.15 });
      if (i % 3 === 0) reflectors.push({ x: a.x - a.nx * side * 0.076, y: a.y + 0.776, z: a.z - a.nz * side * 0.076,
        yaw: common.yaw, sx: 0.042, sy: 0.075, sz: 0.265 });
    }
  }
  const steel = sceneryMaterial(lowDetail, { color: 0xaab6b5 }, { metalness: 0.46, roughness: 0.62 });
  const base = sceneryMaterial(lowDetail, { color: 0x606b69 }, { metalness: 0.36, roughness: 0.70 });
  instances(scene, FLAT, steel, beams, true);
  instances(scene, FLAT, base, lower);
  instances(scene, FLAT, base, supports, true);
  instances(scene, FLAT, gridLime, reflectors);
}

function grassGeometry(bladeCount) {
  const positions = [];
  const index = [];
  const uv = [];
  const color = [];
  const random = randomGenerator(4255);
  for (let i = 0; i < bladeCount; i++) {
    const angle = random() * TAU;
    const x = Math.cos(angle) * random() * 0.19;
    const z = Math.sin(angle) * random() * 0.19;
    const w = 0.028 + random() * 0.036;
    const bend = 0.10 + random() * 0.14;
    const h = 0.18 + random() * 0.35;
    positions.push(x - w, 0, z, x + w, 0, z, x + Math.cos(angle) * bend, h, z + Math.sin(angle) * bend);
    uv.push(0, 0, 1, 0, 0.5, 1);
    index.push(i * 3, i * 3 + 1, i * 3 + 2);
    color.push(0.31, 0.39, 0.17, 0.31, 0.39, 0.17, 0.83, 0.87, 0.44);
  }
  const geometry = surface(positions, uv, index);
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return geometry;
}

function plants(scene, track, lowDetail) {
  const random = randomGenerator(track.course.seed);
  const pine = track.course.trees === 'pine';
  const sparse = track.course.trees === 'scrub';
  const frosted = track.course.weather === 'snow';
  const trunks = [];
  const evergreen = [];
  const broadleaf = [];
  const scrub = [];
  const grass = [];
  const rocks = [];
  const pineColors = (frosted ? [0x9aaeb8, 0xb2c3c8, 0x5e7a76, 0x839e9f] : [0x435a38, 0x476834, 0x526c39, 0x405a3b, 0x5c7537, 0x657c45]).map((c) => new THREE.Color(c));
  const cedarColors = (sparse ? [0x857747, 0x7f7248, 0x928b53, 0x656740] : [0x567332, 0x6f873b, 0x5d7e34, 0x738d3e, 0x5a7a3a, 0x7c9145]).map((c) => new THREE.Color(c));
  const grassColors = (frosted ? [0xa1b3bd, 0xbfcdd1, 0x9aacb1] : sparse ? [0xb6a875, 0x9c8a57, 0x867846]
    : [0x799348, 0x93a44e, 0x5e7834, 0x9caa58, 0x7f964e]).map((c) => new THREE.Color(c));
  const pick = (colors) => colors[Math.floor(random() * colors.length)];
  const paddock = (point) => point && point.lane > 0 && point.offset < 33 && (point.s < 30 || point.s > track.length - 46);

  const nearbyCount = Math.ceil(track.length * (lowDetail ? 0.38 : 0.61) * (sparse ? 0.43 : 1));
  const totalTrees = nearbyCount + (sparse ? 240 : lowDetail ? 350 : 920);
  for (let i = 0; i < totalTrees; i++) {
    const distance = random() * track.length;
    const side = random() < 0.51 ? 1 : -1;
    let x;
    let z;
    if (i < nearbyCount) {
      const point = track.sample(distance, side * (16.1 + random() ** 1.65 * 75));
      x = point.x;
      z = point.z;
    } else {
      const span = track.radius * (i < nearbyCount + 260 ? 1.32 : 2.45);
      x = (random() - 0.5) * span;
      z = (random() - 0.5) * span;
    }
    const point = track.project(x, z);
    if ((point && point.offset < 15.0) || paddock(point)) continue;
    const y = track.groundHeight(x, z, point);
    const yaw = random() * TAU;
    const height = (3.15 + random() ** 0.69 * 8.5) * (sparse ? 0.55 : 1);
    const width = (0.88 + random() * 0.39) * height;
    const conifer = pine ? random() < (frosted ? 0.99 : 0.88) : random() < (sparse ? 0.06 : 0.48);
    trunks.push({ x, y: y + height * 0.33, z, sx: height * 0.035, sy: height * 0.68, sz: height * 0.032, roll: (random() - 0.5) * 0.11 });
    if (conifer) {
      evergreen.push({ x, y, z, sx: width, sy: height, sz: width * (0.86 + random() * 0.24), yaw,
        roll: (random() - 0.5) * 0.068, color: pick(pineColors) });
    } else {
      for (let j = 0; j < 3; j++) {
        const shift = j === 0 ? 0 : width * 0.157;
        const size = j === 0 ? 0.29 : 0.22;
        const angle = yaw + j * 2.4;
        broadleaf.push({ x: x + Math.cos(angle) * shift, y: y + height * (j === 0 ? 0.80 : 0.66), z: z + Math.sin(angle) * shift,
          sx: width * size, sy: height * size * 0.91, sz: width * size, yaw: angle, color: pick(cedarColors) });
      }
    }
  }

  const grassCount = Math.ceil(track.length * (lowDetail ? 1.68 : 3.8) * (frosted || sparse ? 0.57 : 1));
  for (let i = 0; i < grassCount; i++) {
    const lane = (random() < 0.5 ? -1 : 1) * (10.8 + random() ** 2.3 * 28);
    const onTrack = track.sample(random() * track.length, lane);
    const { x, z } = onTrack;
    const point = track.project(x, z);
    if (!point || point.offset < 10.65 || (paddock(point) && point.offset > 14)) continue;
    const y = point.offset < TRACK_EDGE - 0.48 ? point.y : track.groundHeight(x, z, point) - 0.035;
    const scale = 0.67 + random() * 0.94;
    grass.push({ x, y, z, yaw: random() * TAU, sx: scale, sy: scale, sz: scale, color: pick(grassColors) });
    if (i % 14 === 0 && point.offset > 13.3) {
      scrub.push({ x, y: y + 0.24, z, yaw: random() * TAU, sx: scale * 0.70, sy: scale * 0.39, sz: scale * 0.51, color: pick(cedarColors) });
    }
    if (i % 31 === 0 && point.offset > 11.7) {
      rocks.push({ x, y: y - 0.08, z, yaw: random() * TAU, sx: scale * 0.50, sy: scale * 0.32, sz: scale * 0.42,
        color: new THREE.Color(random() < 0.5 ? 0x807b6b : 0x726d5b) });
    }
  }
  const branches = lowDetail ? [[0.025, 0.28], [0.226, 0.35], [0.125, 0.55], [0.162, 0.54], [0.005, 1.04]]
    : [[0.025, 0.28], [0.226, 0.35], [0.146, 0.47], [0.188, 0.46], [0.111, 0.63], [0.142, 0.61], [0.074, 0.77], [0.091, 0.76], [0.005, 1.04]];
  const crown = new THREE.LatheGeometry(branches.map(([x, y]) => new THREE.Vector2(x, y)), lowDetail ? 5 : 8);
  const crownShade = [];
  for (let i = 0; i < crown.attributes.position.count; i++) {
    const y = crown.attributes.position.getY(i);
    const tint = frosted ? 0.31 + y * 0.90 : 0.52 + y * 0.43 + (i % 3) * 0.04;
    crownShade.push(tint, tint, tint * (frosted ? 1.06 : 0.89));
  }
  crown.setAttribute('color', new THREE.Float32BufferAttribute(crownShade, 3));
  const bark = sceneryMaterial(lowDetail, { color: 0x635241 }, { roughness: 1, flatShading: true });
  const leaves = sceneryMaterial(lowDetail, { color: 0xe5ead0 }, { roughness: 0.91, flatShading: true });
  const needles = sceneryMaterial(lowDetail, { color: 0xf8f7e3, vertexColors: true }, { roughness: 0.96, flatShading: true });
  const blades = sceneryMaterial(lowDetail, { color: 0xf5f2d5, side: THREE.DoubleSide, vertexColors: true }, { roughness: 0.94 });
  const stone = sceneryMaterial(lowDetail, { color: 0xd4d1c5 }, { roughness: 0.96, flatShading: true });
  const bush = new THREE.IcosahedronGeometry(1, lowDetail ? 0 : 1);
  const pebble = new THREE.IcosahedronGeometry(1, 0);
  instances(scene, new THREE.CylinderGeometry(0.51, 1, 1, lowDetail ? 5 : 7), bark, trunks, true);
  instances(scene, crown, needles, evergreen, true);
  instances(scene, bush, leaves, broadleaf, true);
  instances(scene, bush, leaves, scrub);
  instances(scene, grassGeometry(lowDetail ? 4 : 6), blades, grass);
  instances(scene, pebble, stone, rocks);
}

function edgeLights(scene, track) {
  if (track.course.weather !== 'coast') return;
  const markers = [];
  for (let s = 0; s < track.length; s += 18) {
    for (const side of [-1, 1]) {
      const point = track.sample(s, side * WALL_EDGE);
      markers.push({ x: point.x, y: point.y + 0.91, z: point.z, yaw: heading(point.tx, point.tz), sx: 0.081, sy: 0.074, sz: 0.36 });
    }
  }
  instances(scene, FLAT, new THREE.MeshBasicMaterial({ color: 0xffdfa3 }), markers);
}

function coastWater(scene, lowDetail) {
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(660, 2400), sceneryMaterial(lowDetail, { color: 0x506d86 }, { roughness: 0.37, metalness: 0.12 }));
  sea.rotation.x = -Math.PI / 2;
  sea.position.set(-1000, -8.2, 0);
  scene.add(sea);
}

function alignedGroup(parent, track, s, lane, height) {
  const point = track.sample(s, lane);
  const group = new THREE.Group();
  group.position.set(point.x, height ?? point.y, point.z);
  group.rotation.y = heading(point.tx, point.tz);
  parent.add(group);
  return group;
}

function crossoverBridge(parent,track) {
  const bridge=track.course.bridge;if(!bridge)return;
  const group=new THREE.Group();
  const center=(bridge.since+bridge.until)*.5*track.length;
  const concrete=new THREE.MeshStandardMaterial({color:0x65757b,roughness:.9});
  // A deck under the upper road leaves the lower crossing clear.
  for(let offset=-58;offset<58;offset+=4){
    const deck=alignedGroup(group,track,center+offset,0);
    box(deck,concrete,25.3,.65,4.3,0,-.44,0);
  }
  for(const offset of [-49,49])for(const side of [-1,1]){
    const s=center+offset,p=track.sample(s,side*10.5),ground=track.groundHeight(p.x,p.z);
    box(group,concrete,1.4,Math.max(.5,p.y-ground-.7),1.4,p.x,(p.y+ground-.7)/2,p.z);
  }
  bakeStatic(group);parent.add(...group.children);
}

function trackside(scene, track) {
  if(track.open)return dragTrackside(scene,track);
  const set = new THREE.Group();
  scene.add(set);
  const frame = new THREE.MeshStandardMaterial({ color: 0x243039, roughness: 0.66, metalness: 0.32 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x9caeb0, roughness: 0.57, metalness: 0.33 });
  const wall = new THREE.MeshStandardMaterial({ color: 0x4a6266, roughness: 0.89 });
  const roof = new THREE.MeshStandardMaterial({ color: 0x243c43, roughness: 0.73 });
  const floor = new THREE.MeshStandardMaterial({ color: 0x80807b, roughness: 0.94 });
  const red = new THREE.MeshStandardMaterial({ color: 0x5c2119, emissive: 0xff381b, emissiveIntensity: 0.18, roughness: 0.46 });
  const green = new THREE.MeshStandardMaterial({ color: 0x254c1b, emissive: 0xbbff66, emissiveIntensity: 0.05, roughness: 0.46 });
  const finish = alignedGroup(set, track, 0, 0);
  for (const x of [-12.42, 12.42]) {
    box(finish, frame, 0.52, 6.8, 0.81, x, 2.58, 0);
    box(finish, trim, 1.33, 0.39, 1.47, x, 0.37, 0);
    for (const y of [1.30, 1.66, 2.02]) box(finish, gridLime, 0.31, 0.103, 0.059, x, y, 0.419, false);
  }
  box(finish, frame, 25.3, 0.43, 0.71, 0, 5.70, 0);
  box(finish, frame, 9.95, 1.79, 0.28, 0, 5.75, 0.21);
  const title = trackSign(track.course.name.toUpperCase(), 'D I R T L I N E   /   S T O C K   S E R I E S');
  finish.add(quad([[-4.85, 4.93, 0.364], [4.85, 4.93, 0.364], [4.85, 6.58, 0.364], [-4.85, 6.58, 0.364]], title));
  box(finish, frame, 2.95, 0.42, 0.45, 0, 4.68, 0.24);
  for (const x of [-0.95, -0.47, 0, 0.47, 0.95]) {
    const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.125, 16), red);
    lamp.position.set(x, 4.69, 0.476);
    finish.add(lamp);
  }
  const go = new THREE.Mesh(new THREE.CircleGeometry(0.116, 16), green);
  go.position.set(1.25, 4.69, 0.477);
  finish.add(go);

  const paddockPoint = track.sample(-21, 21.6);
  const paddock = alignedGroup(set, track, -21, 21.6, track.groundHeight(paddockPoint.x, paddockPoint.z));
  const foundation = [];
  const cos = Math.cos(paddock.rotation.y);
  const sin = Math.sin(paddock.rotation.y);
  for (const x of [-6.35, -0.8, 4.75]) {
    for (const z of [-13.9, 0, 13.9]) {
      foundation.push(track.groundHeight(paddock.position.x + x * cos + z * sin, paddock.position.z - x * sin + z * cos));
    }
  }
  const depth = Math.max(0.82, paddock.position.y - Math.min(...foundation) + 0.36);
  box(paddock, floor, 11.1, depth, 27.8, -0.80, 0.04 - depth / 2, 0);
  box(paddock, wall, 7.6, 3.90, 25.7, 0, 1.76, 0);
  box(paddock, roof, 8.34, 0.26, 26.36, -0.08, 3.77, 0);
  box(paddock, frame, 1.65, 0.24, 26.40, -4.42, 2.96, 0);
  box(paddock, gridLime, 0.073, 0.076, 26.16, -5.26, 2.914, 0, false);
  for (const z of [-8.2, -2.74, 2.74, 8.2]) {
    box(paddock, frame, 0.13, 2.09, 4.09, -3.83, 1.30, z);
    for (let y = 0.45; y < 2.3; y += 0.18) box(paddock, trim, 0.075, 0.033, 3.78, -3.92, y, z, false);
    box(paddock, wall, 0.20, 0.94, 0.20, -5.1, 0.48, z - 2.33);
  }
  const paddockSign = trackSign('DIRTLINE', 'P A D D O C K   /   G A R A G E', 768, 215);
  paddock.add(quad([[-3.40, 2.22, 12.89], [3.40, 2.22, 12.89], [3.40, 3.56, 12.89], [-3.40, 3.56, 12.89]], paddockSign));

  const sponsor = trackSign('APEX', 'T R A I L   S P E C   /   S T O C K   C A R S', 768, 215);
  const dirty = trackSign('LOW GRIP AHEAD', 'L I F T   /   S U R F A C E   C H A N G E', 768, 215);
  for (const [s, lane, face, warning] of [[48, -15.8, -0.24, false], [track.length * (track.course.sectors[0]?.since??.3) - 18, 14.6, -0.24, track.course.sectors.length>0],
    [track.length * 0.47, -15.7, 0.24, false], [track.length * 0.78, -15.5, 0.35, false]]) {
    const position = track.sample(s, lane);
    const pole = alignedGroup(set, track, s, lane, track.groundHeight(position.x, position.z));
    pole.rotateY(face);
    box(pole, frame, 4.95, 1.23, 0.17, 0, 1.47, 0);
    for (const x of [-1.7, 1.7]) box(pole, trim, 0.11, 1.53, 0.17, x, 0.60, 0);
    pole.add(quad([[-2.42, 0.89, 0.097], [2.42, 0.89, 0.097], [2.42, 2.05, 0.097], [-2.42, 2.05, 0.097]], warning ? dirty : sponsor));
  }
  bakeStatic(set);
  return { setLights(running) {
    red.emissiveIntensity = running ? 0.04 : 2;
    green.emissiveIntensity = running ? 2.8 : 0.04;
  } };
}

function dragTrackside(scene,track){
  const set=new THREE.Group();scene.add(set);
  const frame=new THREE.MeshStandardMaterial({color:0x17242c,roughness:.7});
  const lamps=[];
  const gantry=alignedGroup(set,track,1.5,0);
  for(const side of [-1,1])box(gantry,frame,.4,7,.5,side*7.5,3.5,0);
  box(gantry,frame,15.4,.6,.6,0,7,0);
  box(gantry,frame,7,1.4,.5,0,5.8,0);
  for(let i=0;i<5;i++){
    const material=new THREE.MeshStandardMaterial({color:0x293b40,emissive:0xff3025,emissiveIntensity:0});
    const lamp=new THREE.Mesh(new THREE.CircleGeometry(.43,24),material);
    lamp.position.set((i-2)*1.25,5.8,.27);gantry.add(lamp);lamps.push(material);
  }
  const sign=(s,text,sub)=>{
    const group=alignedGroup(set,track,s,8.7);
    box(group,frame,.16,3.8,.16,0,1.9,0);
    group.add(quad([[-1.65,2.7,.1],[1.65,2.7,.1],[1.65,4.2,.1],[-1.65,4.2,.1]],trackSign(text,sub,512,230)));
  };
  sign(-23,'BURNOUT','HEAT TIRES / W + SPACE');sign(-4,'STAGE','BRAKE / HOLD POSITION');
  sign(201,'201 M','FINISH');sign(402,'402 M','FINISH');sign(460,'SHUTDOWN','BRAKE / SLOW DOWN');
  const finishes=new Map();
  for(const distance of [201,402]){
    const marks=new Markings(track,paved),dark=new Markings(track,charcoal);
    for(let row=0;row<3;row++)for(let col=0;col<16;col++){
      ((row+col)%2?dark:marks).add(distance+row*.4,distance+(row+1)*.4,-6+col*.75,-6+(col+1)*.75,.04);
    }
    const group=new THREE.Group();group.add(marks.mesh(),dark.mesh());set.add(group);finishes.set(distance,group);
  }
  return {setLights(){},setDragState(phase,distance){
    const green=phase==='racing'||phase==='results',armed=phase==='armed';
    for(const m of lamps){m.color.setHex(green?0x86ff4a:armed?0xff392d:0x293b40);m.emissive.setHex(green?0x62ff20:0xff3025);m.emissiveIntensity=green||armed?2:0;}
    for(const [d,group] of finishes)group.visible=d===distance;
  }};
}

export function createCircuitScene(track, environment, lowDetail, night = false) {
  const scene = new THREE.Scene();
  const weather = track.weather;
  const sceneWeather = night ? { ...weather, fog: 0x17283c, horizon: 0x27364a, zenith: 0x071120, cloud: 0x293647, sun: 0x7e9ac8, light: 0.18, ambient: 0.72, range: Math.min(weather.range, 278) } : weather;
  const range = sceneWeather.range * (lowDetail ? 0.73 : 1);
  scene.fog = new THREE.Fog(sceneWeather.fog, range * 0.33, range);
  if (!lowDetail) scene.environment = environment;
  scene.environmentIntensity = night ? 0.12 : 0.28;
  scene.add(new THREE.HemisphereLight(night ? 0x8799bb : 0xe0ecff, night ? 0x202b3d : 0xa29878, sceneWeather.ambient * (night ? 1 : 0.82)));
  const sun = sunLight(scene, 46, 1024);
  sun.color.setHex(sceneWeather.sun);
  sun.intensity = sceneWeather.light * (night ? 1 : 0.94);
  sun.shadow.intensity = 0.63;
  sun.shadow.normalBias = 0.049;
  const sky = makeSky(sceneWeather);
  const terrain = makeTerrain(track, lowDetail);
  const road = makeTrack(track, lowDetail);
  const shoulders = new THREE.Group();
  const greenery = new THREE.Group();
  scene.add(sky, terrain, road, shoulders, greenery);
  crossoverBridge(shoulders,track);
  if (track.course.weather === 'coast') coastWater(scene, lowDetail);
  roadPaint(shoulders, track);
  barriers(shoulders, track, lowDetail);
  edgeLights(shoulders, track);
  plants(greenery, track, lowDetail);
  const precipitation = createPrecipitation(weather.precipitation === 'snow' ? 'snow' : 'rain', lowDetail, track.course.seed);
  if (precipitation) scene.add(precipitation.root);
  const { setLights, setDragState } = trackside(scene, track);
  if(!track.open)addStadium(scene, track, lowDetail, night);
  const chunks = [[terrain, scene.fog.far + 105], [road, scene.fog.far], [shoulders, scene.fog.far], [greenery, lowDetail ? 215 : 342]]
    .flatMap(([group, range]) => group.children.map((mesh) => {
      if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
      const { center, radius } = mesh.boundingSphere ?? mesh.geometry.boundingSphere;
      return { mesh, x: center.x, z: center.z, squared: (range + radius) ** 2 };
    }));
  let focusX = Infinity;
  let focusZ = Infinity;
  return { track, scene, sun, sky, setLights, setDragState, precipitation, focus(x, z) {
    if ((focusX - x) ** 2 + (focusZ - z) ** 2 < 16 ** 2) return;
    focusX = x;
    focusZ = z;
    for (const chunk of chunks) chunk.mesh.visible = (chunk.x - x) ** 2 + (chunk.z - z) ** 2 <= chunk.squared;
  }, dispose() {
    const geometries = new Set();
    const materials = new Set();
    scene.traverse((object) => {
      if (!object.geometry) return;
      if (object.geometry !== FLAT) geometries.add(object.geometry);
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
        if (material && !sharedMaterials.has(material)) materials.add(material);
      }
      if (object.isInstancedMesh) object.dispose();
    });
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) {
      material.map?.dispose();
      material.dispose();
    }
    sun.shadow.dispose();
  } };
}
