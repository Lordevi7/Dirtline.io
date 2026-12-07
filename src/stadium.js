import * as THREE from 'three';
import { heading, randomGenerator } from './math.js';

const CROWD_COLORS = [0xd75f4d, 0xe4c66a, 0x65aec5, 0xd8ded1, 0x9574b8, 0x608c57, 0xeb8b61];

function fillInstances(scene, geometry, material, placements, seed) {
  if (!placements.length) return;
  const mesh = new THREE.InstancedMesh(geometry, material, placements.length);
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  const matrix = new THREE.Matrix4();
  const rotation = new THREE.Quaternion();
  const scale = new THREE.Vector3(1, 1, 1);
  const position = new THREE.Vector3();
  const random = randomGenerator(seed);
  for (let index = 0; index < placements.length; index++) {
    const item = placements[index];
    position.set(item.x, item.y, item.z);
    rotation.setFromAxisAngle(new THREE.Vector3(0, 1, 0), item.yaw);
    matrix.compose(position, rotation, scale);
    mesh.setMatrixAt(index, matrix);
    if (item.color) mesh.setColorAt(index, new THREE.Color(item.color));
    else mesh.setColorAt(index, new THREE.Color(CROWD_COLORS[Math.floor(random() * CROWD_COLORS.length)]));
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  scene.add(mesh);
}

export function addStadium(scene, track, lowDetail, night = false) {
  const people = { body: [], head: [], legs: [], seat: [] };
  const step = lowDetail ? 5.4 : 3.0;
  const rowCount = lowDetail ? 2 : 3;
  const seed = track.course.seed + 91;
  for (let s = 24; s <= 132; s += step) {
    for (const side of [-1, 1]) {
      for (let row = 0; row < rowCount; row++) {
        const lane = side * (14.15 + row * 1.38);
        const point = track.sample(s, lane);
        const yaw = heading(point.tx, point.tz);
        const rise = row * 0.46;
        people.seat.push({ x: point.x, y: point.y + rise + 0.12, z: point.z, yaw,
          color: row === 0 ? 0x3b4649 : row === 1 ? 0x555e60 : 0x737b79 });
        const seated = track.sample(s + ((s / step) % 1 - 0.5) * 0.72, lane + side * 0.10);
        const baseY = seated.y + rise;
        people.body.push({ x: seated.x, y: baseY + 0.56, z: seated.z, yaw });
        people.head.push({ x: seated.x, y: baseY + 0.94, z: seated.z, yaw });
        people.legs.push({ x: seated.x - side * 0.13, y: baseY + 0.20, z: seated.z, yaw });
      }
    }
  }

  const stadiumSeed = seed + 701;
  const seatMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0.04 });
  const shirtMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.97 });
  const skinMaterial = new THREE.MeshStandardMaterial({ color: 0xf0c8a0, roughness: 0.99 });
  const jeansMaterial = new THREE.MeshStandardMaterial({ color: 0x61707a, roughness: 0.99 });
  fillInstances(scene, new THREE.BoxGeometry(3.0, 0.20, 1.02), seatMaterial, people.seat, stadiumSeed);
  fillInstances(scene, new THREE.BoxGeometry(0.43, 0.46, 0.32), shirtMaterial, people.body, stadiumSeed + 1);
  fillInstances(scene, new THREE.SphereGeometry(0.16, 7, 6), skinMaterial, people.head, stadiumSeed + 2);
  fillInstances(scene, new THREE.BoxGeometry(0.52, 0.19, 0.34), jeansMaterial, people.legs, stadiumSeed + 3);

  if (night) {
    const lampMaterial = new THREE.MeshBasicMaterial({ color: 0xffedbd });
    for (const s of [38, 94, 126]) {
      for (const side of [-1, 1]) {
        const point = track.sample(s, side * 19.4);
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.17, 12.5, 0.17), seatMaterial);
        post.position.set(point.x, point.y + 6.25, point.z);
        scene.add(post);
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.3, 0.5), lampMaterial);
        lamp.position.set(point.x, point.y + 12.6, point.z);
        scene.add(lamp);
        const light = new THREE.PointLight(0xffdba0, 180, 62, 2);
        light.position.set(point.x, point.y + 11.7, point.z);
        scene.add(light);
      }
    }
  }
}
