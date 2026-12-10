import { CatmullRomCurve3, Vector3 } from 'three';
import { WEATHER } from './courses.js';
import { TAU, clamp, mix, smoothstep, wrap } from './math.js';

export { COURSES } from './courses.js';

export const ROAD_EDGE = 6.35;
export const GRAVEL_EDGE = 8.75;
export const WALL_EDGE = 11.45;
export const TRACK_EDGE = 12.6;
export const RUT_SPACING = 7.5;
export const RUT_LANES = 3;
export const GRID_ROWS = [-7, -14, -21, -28, -35];
export const GRID_LANE = 2.95;
export const GRID_BOX_HALF_WIDTH = 1.55;
export const GRID_BOX_HALF_LENGTH = 2.65;

// Used by both the painted boxes and multiplayer spawns (odd slots left).
export function startingGridSlot(slot) {
  const position = clamp(Math.trunc(slot) - 1, 0, 9);
  return { progress: GRID_ROWS[Math.floor(position / 2)], lane: position % 2 ? GRID_LANE : -GRID_LANE };
}

export const SURFACES = {
  asphalt: { name: 'Asphalt', grip: 1, drag: 0.025, limit: 54, color: '#d9e2ee', dust: 0x9c9d99, spray: 0 },
  wet: { name: 'Wet asphalt', grip: 0.76, drag: 0.042, limit: 50, color: '#9bd8ed', dust: 0xb3d4dd, spray: 0.74, water: 0.14 },
  gravel: { name: 'Gravel', grip: 0.73, drag: 0.079, limit: 43, color: '#dfc5a0', dust: 0xc9b085, spray: 0.66 },
  dirt: { name: 'Packed dirt', grip: 0.80, drag: 0.056, limit: 47, color: '#f1b981', dust: 0xc59a6f, spray: 0.87 },
  mud: { name: 'Mud', grip: 0.57, drag: 0.135, limit: 38, color: '#e5aa83', dust: 0x90623f, spray: 1.25, water: 0.06 },
  grass: { name: 'Grass', grip: 0.55, drag: 0.151, limit: 34, color: '#bfdf86', dust: 0xac9d72, spray: 0.57 },
  snow: { name: 'Packed snow', grip: 0.61, drag: 0.103, limit: 42, color: '#e1f7ff', dust: 0xf5fafe, spray: 0.91 },
  ice: { name: 'Black ice', grip: 0.43, drag: 0.035, limit: 39, color: '#b6e5fb', dust: 0xbcdce9, spray: 0.22 },
};

export const isPaved = (surface) => surface === 'asphalt' || surface === 'wet';

export function rutIndex(track, distance, lane) {
  const segment = Math.floor(wrap(distance, track.length) / RUT_SPACING);
  const laneIndex = clamp(Math.round((lane + 3.2) / 3.2), 0, RUT_LANES - 1);
  return segment * RUT_LANES + laneIndex;
}

const CELL = 24;

export class Circuit {
  constructor(course) {
    this.course = course;
    this.weather = WEATHER[course.weather];
    if (course.drag) {
      this.open = true;
      this.start = -60;
      this.end = 750;
      this.length = this.end - this.start;
      this.step = 1;
      this.radius = 750;
      this.samples = Array.from({length: this.length + 1}, (_, i) => ({
        x: this.start + i, z: 0, tx: 1, tz: 0, curve: 0,
      }));
      return;
    }
    const curve = new CatmullRomCurve3(course.points.map(([x, z]) => new Vector3(x, 0, z)), true, 'centripetal');
    curve.arcLengthDivisions = 8192;
    this.length = curve.getLength();
    const sampleCount = Math.ceil(this.length / 1.1);
    this.step = this.length / sampleCount;
    this.radius = Math.max(...course.points.flat().map(Math.abs));
    this.samples = Array.from({ length: sampleCount }, (_, index) => {
      const point = curve.getPointAt(index / sampleCount);
      return { x: point.x, z: point.z };
    });

    for (let index = 0; index < sampleCount; index++) {
      const before = this.atIndex(index - 2);
      const after = this.atIndex(index + 2);
      const length = Math.hypot(after.x - before.x, after.z - before.z);
      this.samples[index].tx = (after.x - before.x) / length;
      this.samples[index].tz = (after.z - before.z) / length;
    }

    this.cells = new Map();
    for (let index = 0; index < sampleCount; index++) {
      const point = this.samples[index];
      const before = this.atIndex(index - 5);
      const after = this.atIndex(index + 5);
      point.curve = ((after.tx - before.tx) * -point.tz + (after.tz - before.tz) * point.tx) / (10 * this.step);
      const next = this.atIndex(index + 1);
      point.dx = next.x - point.x;
      point.dz = next.z - point.z;
      point.segmentSq = point.dx ** 2 + point.dz ** 2;
      for (let x = Math.floor(point.x / CELL) - 1; x <= Math.floor(point.x / CELL) + 1; x++) {
        for (let z = Math.floor(point.z / CELL) - 1; z <= Math.floor(point.z / CELL) + 1; z++) {
          const key = `${x},${z}`;
          if (!this.cells.has(key)) this.cells.set(key, []);
          this.cells.get(key).push(index);
        }
      }
    }
  }

  atIndex(index) {
    if (this.open) return this.samples[clamp(index, 0, this.samples.length - 1)];
    return this.samples[wrap(index, this.samples.length)];
  }

  sample(distance, lane = 0) {
    if (this.open) {
      const s = clamp(distance, this.start, this.end);
      return {s, lane, tx:1, tz:0, nx:0, nz:1, curve:0, x:s, y:0, z:lane};
    }
    const s = wrap(distance, this.length);
    const index = s / this.step;
    const a = this.samples[Math.floor(index)];
    const b = this.atIndex(Math.floor(index) + 1);
    const fraction = index % 1;
    const tx = mix(a.tx, b.tx, fraction);
    const tz = mix(a.tz, b.tz, fraction);
    const curve = mix(a.curve, b.curve, fraction);
    return {
      s, lane, tx, tz, nx: -tz, nz: tx, curve,
      x: mix(a.x, b.x, fraction) - tz * lane,
      y: this.height(s, lane, curve),
      z: mix(a.z, b.z, fraction) + tx * lane,
    };
  }

  project(x, z, hint) {
    if (this.open) {
      const p = this.sample(x, z);
      return {...p, offset: Math.hypot(x-p.x, z)};
    }
    const search = (index) => {
      const a = this.atIndex(index);
      const fraction = clamp(((x - a.x) * a.dx + (z - a.z) * a.dz) / a.segmentSq, 0, 1);
      const dx = x - (a.x + a.dx * fraction);
      const dz = z - (a.z + a.dz * fraction);
      const squared = dx * dx + dz * dz;
      if (squared < nearestSq) {
        nearestSq = squared;
        bestIndex = index + fraction;
        offsetX = dx;
        offsetZ = dz;
      }
    };

    let nearestSq = Infinity;
    let bestIndex = 0;
    let offsetX = 0;
    let offsetZ = 0;
    if (hint === undefined) {
      const indices = this.cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`);
      if (!indices) return null;
      for (const index of indices) search(index);
    } else {
      const index = Math.floor(wrap(hint, this.length) / this.step);
      for (let offset = -10; offset <= 10; offset++) search(index + offset);
    }

    const point = this.sample(bestIndex * this.step);
    const lane = offsetX * point.nx + offsetZ * point.nz;
    point.lane = lane;
    point.offset = Math.sqrt(nearestSq);
    point.y = this.height(point.s, lane, point.curve);
    return point;
  }

  surfaceAt(distance, lane) {
    const edge = Math.abs(lane);
    if (edge > GRAVEL_EDGE) return this.course.verge ?? 'grass';
    if (edge > ROAD_EDGE) return this.course.shoulder ?? 'gravel';
    const fraction = wrap(distance, this.length) / this.length;
    return this.course.sectors.find(({ since, until }) => fraction >= since && fraction < until)?.surface ?? this.course.paved ?? 'asphalt';
  }

  bankAt(curve) {
    return clamp(-curve * (this.course.banking ?? 11.7), -0.195, 0.195);
  }

  bridgeHeight(s) {
    const bridge=this.course.bridge,lap=wrap(s,this.length)/this.length;
    return bridge&&lap>bridge.since&&lap<bridge.until
      ? bridge.height*Math.sin(Math.PI*(lap-bridge.since)/(bridge.until-bridge.since))**2:0;
  }

  height(s, lane, curve) {
    if (this.open) return 0;
    const lap = s / this.length;
    const phase = this.course.terrainPhase;
    const grade = (this.course.relief ?? 1) * (9.2 * Math.sin(TAU * lap * 2 + phase) + 4.3 * Math.sin(TAU * lap * 5 + 0.5)
      + 1.65 * Math.sin(TAU * lap * 11 + phase));
    let bank = this.bankAt(curve);
    let roughness = 0.009;
    let ruts = 0;
    for (const sector of this.course.sectors) {
      if (lap < sector.since - 0.003 || lap > sector.until + 0.003 || isPaved(sector.surface)) continue;
      const blend = smoothstep(sector.since - 0.003, sector.since + 0.004, lap)
        * (1 - smoothstep(sector.until - 0.004, sector.until + 0.003, lap));
      roughness += blend * (sector.surface === 'mud' ? 0.077 : sector.surface === 'ice' ? 0.009 : 0.061);
      if (sector.surface === 'mud') ruts = Math.max(ruts, blend);
      bank *= 1 - blend * 0.32;
    }
    const verge = smoothstep(ROAD_EDGE - 0.3, TRACK_EDGE, Math.abs(lane));
    roughness += verge * 0.091;
    const waves = Math.sin(s * 0.54 + lane * 0.67) * 0.51 + Math.sin(s * 0.98 - lane * 1.01) * 0.22
      + Math.cos(s * 0.21 + lane * 1.2) * 0.29;
    const rutOffset = Math.abs(Math.abs(lane + Math.sin(s * 0.055) * 0.34) - 2.05);
    const rut = ruts * (1 - smoothstep(0.22, 0.85, rutOffset)) * (0.033 + Math.sin(s * 0.29) * 0.022);
    const crown = -Math.min(Math.abs(lane), GRAVEL_EDGE) * 0.011;
    const jump=this.course.jump;
    const ramp=jump&&lap>=jump.since&&lap<jump.until ? jump.height*Math.sin(Math.PI*(lap-jump.since)/(jump.until-jump.since)) : 0;
    return grade + bank * clamp(lane, -GRAVEL_EDGE, GRAVEL_EDGE) + crown + roughness * waves - rut - verge * 0.21 + ramp + this.bridgeHeight(s);
  }

  groundHeight(x, z, closest = this.project(x, z)) {
    const hills = Math.sin(x * 0.027 + 1.1) * Math.cos(z * 0.021 - 0.4) * 6
      + Math.cos(z * 0.036 + x * 0.015) * 2 + Math.sin(x * 0.08) * Math.cos(z * 0.082) * 0.7;
    const distance = Math.hypot(x * 0.95, z);
    const ridges = smoothstep(this.radius * 0.82, this.radius + 220, distance) * (9 + 26 * Math.sin(x * 0.009 + z * 0.012) ** 2);
    const upland = hills + ridges - 1.5;
    const natural = this.course.weather === 'coast' ? mix(upland, -18, smoothstep(667, 785, -x)) : upland;
    if (!closest || closest.offset > TRACK_EDGE + 18) return natural;
    const edge = clamp(closest.lane, -TRACK_EDGE, TRACK_EDGE);
    const height = this.height(closest.s, edge, closest.curve) - this.bridgeHeight(closest.s) - 0.58;
    return mix(height, natural, smoothstep(TRACK_EDGE - 0.5, TRACK_EDGE + 18, closest.offset));
  }
}
