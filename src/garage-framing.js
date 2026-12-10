import * as THREE from 'three';

const corner = new THREE.Vector3();
const bounds = new THREE.Box3();
const points = Array.from({ length: 8 }, () => new THREE.Vector3());
let cachedRoot = null;
let cachedWidth = 0, cachedHeight = 0, cachedFov = 0, cachedBaseDistance = 0;
let cachedLeft = 0, cachedRight = 0, cachedTop = 0, cachedBottom = 0;
let orbitDistance = 0, offsetX = 0, offsetY = 0;
export const GARAGE_ORBIT_MIN = -0.51;
export const GARAGE_ORBIT_MAX = 1.85;

// Fit the envelope of the entire allowed orbit when the car or layout changes.
// Distance and screen offset then stay fixed during dragging, so rotating the
// camera never introduces automatic zoom or sideways/vertical recentering.
export function frameGarageCar(camera, view, rect, width, height, angle, initialDistance) {
  const carChanged = cachedRoot !== view.root;
  if (carChanged) {
    cachedRoot = view.root; view.root.updateMatrixWorld(true);
    bounds.setFromObject(view.body);
    // Include the wheels, but exclude the separate floor shadow plane.
    for (const wheel of view.wheels) bounds.expandByObject(wheel.carrier);
    for (let i = 0; i < points.length; i++) points[i].set(
      i & 1 ? bounds.max.x : bounds.min.x,
      i & 2 ? bounds.max.y : bounds.min.y,
      i & 4 ? bounds.max.z : bounds.min.z,
    );
  }
  if (carChanged || cachedWidth !== width || cachedHeight !== height || cachedFov !== camera.fov
    || cachedBaseDistance !== initialDistance || cachedLeft !== rect.left || cachedRight !== rect.right
    || cachedTop !== rect.top || cachedBottom !== rect.bottom) {
    cachedWidth = width; cachedHeight = height; cachedFov = camera.fov; cachedBaseDistance = initialDistance;
    cachedLeft = rect.left; cachedRight = rect.right; cachedTop = rect.top; cachedBottom = rect.bottom;
    camera.clearViewOffset(); camera.updateProjectionMatrix();
    const availableWidth = Math.max(180, rect.right - rect.left);
    const availableHeight = Math.max(120, rect.bottom - rect.top);
    let minX, maxX, minY, maxY;
    orbitDistance = initialDistance;
    for (let pass = 0; pass < 4; pass++) {
      minX = minY = Infinity; maxX = maxY = -Infinity;
      for (let sample = 0; sample <= 32; sample++) {
        const yaw = GARAGE_ORBIT_MIN + (GARAGE_ORBIT_MAX - GARAGE_ORBIT_MIN) * sample / 32;
        camera.position.set(Math.sin(yaw) * orbitDistance, 2.70, -Math.cos(yaw) * orbitDistance);
        camera.lookAt(0, 0.74, 0); camera.updateMatrixWorld(true);
        for (const point of points) {
          corner.copy(point).project(camera);
          const x = (corner.x + 1) * width / 2, y = (1 - corner.y) * height / 2;
          minX = Math.min(minX, x); maxX = Math.max(maxX, x);
          minY = Math.min(minY, y); maxY = Math.max(maxY, y);
        }
      }
      const scale = Math.max((maxX - minX) / availableWidth, (maxY - minY) / availableHeight);
      if (scale <= 0.99 || pass === 3) break;
      orbitDistance *= scale / 0.985;
    }
    offsetX = (minX + maxX - rect.left - rect.right) / 2;
    offsetY = (minY + maxY - rect.top - rect.bottom) / 2;
  }
  camera.position.set(Math.sin(angle) * orbitDistance, 2.70, -Math.cos(angle) * orbitDistance);
  camera.lookAt(0, 0.74, 0);
  camera.setViewOffset(width, height, offsetX, offsetY, width, height);
  camera.updateMatrixWorld(true);
}
