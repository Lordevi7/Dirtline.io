import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { frameGarageCar, GARAGE_ORBIT_MIN, GARAGE_ORBIT_MAX } from '../src/garage-framing.js';

function carView() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.6, 5.3)); chassis.position.y = 0.8; body.add(chassis);
  const wheels = [-1, 1].flatMap(x => [-1.5, 1.5].map(z => {
    const carrier = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.86, 0.86));
    carrier.position.set(x, 0.43, z); root.add(carrier); return { carrier };
  }));
  return { root, body, wheels };
}

test('garage rotation keeps a fixed orbit and screen center while fitting every allowed angle', () => {
  const view = carView(), camera = new THREE.PerspectiveCamera(38, 1440 / 900, 0.12, 1280);
  const rect = { left: 292, right: 916, top: 261, bottom: 703 };
  const target = new THREE.Vector3(0, 0.74, 0), projected = new THREE.Vector3();
  const bounds = new THREE.Box3().setFromObject(view.root);
  let radius, screenX, screenY;
  for (let i = 0; i <= 100; i++) {
    const angle = GARAGE_ORBIT_MIN + (GARAGE_ORBIT_MAX - GARAGE_ORBIT_MIN) * i / 100;
    frameGarageCar(camera, view, rect, 1440, 900, angle, 10.4);
    const distance = camera.position.distanceTo(target);
    projected.copy(target).project(camera);
    if (i === 0) { radius = distance; screenX = projected.x; screenY = projected.y; }
    assert.ok(Math.abs(distance - radius) < 1e-9, 'dragging must never zoom');
    assert.ok(Math.abs(projected.x - screenX) < 1e-9 && Math.abs(projected.y - screenY) < 1e-9, 'orbit pivot stays anchored on screen');
    for (let corner = 0; corner < 8; corner++) {
      projected.set(corner & 1 ? bounds.max.x : bounds.min.x, corner & 2 ? bounds.max.y : bounds.min.y, corner & 4 ? bounds.max.z : bounds.min.z).project(camera);
      const x = (projected.x + 1) * 720, y = (1 - projected.y) * 450;
      assert.ok(x >= rect.left - 1 && x <= rect.right + 1 && y >= rect.top - 1 && y <= rect.bottom + 1, 'car clears the menu at all angles');
    }
  }
});

test('resizing refits once and keeps the new orbit stable in both drag directions', () => {
  const view = carView(), camera = new THREE.PerspectiveCamera(38, 1440 / 900, 0.12, 1280);
  frameGarageCar(camera, view, { left: 292, right: 916, top: 261, bottom: 703 }, 1440, 900, 0.87, 10.4);
  camera.aspect = 1100 / 760; camera.updateProjectionMatrix();
  const rect = { left: 228, right: 697, top: 220, bottom: 570 };
  let radius;
  for (const angle of [1.85, 0.87, -0.51, 0.87, 1.85]) {
    frameGarageCar(camera, view, rect, 1100, 760, angle, 11.2);
    const current = Math.hypot(camera.position.x, camera.position.z);
    if (radius === undefined) radius = current;
    assert.ok(Math.abs(current - radius) < 1e-9);
  }
});
