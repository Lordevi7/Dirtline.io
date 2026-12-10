import * as THREE from 'three';
import { WHEEL_RADIUS } from './race.js';
import { validCarState } from './netRoom.js';

const yawScratch = new THREE.Euler(0, 0, 0, 'YXZ');
const quatScratch = new THREE.Quaternion();
const velocityScratch = new THREE.Vector3();
const TAU = Math.PI * 2;
const angleDelta = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

// THREE objects are allocated at module initialization or peer creation only.
// Remote meshes never participate in the local driver's physical simulation.
export function createCarInterpolation(track, { now = () => performance.now(), onRemove = () => {} } = {}) {
  const peers = new Map();
  function add(slot, car, view) {
    const pos = new THREE.Vector3(car.x, car.point.y, car.z);
    quatScratch.setFromEuler(yawScratch.set(0, car.yaw, 0, 'YXZ'));
    const state = { car, view, currentPos: pos, targetPos: pos.clone(),
      currentQuat: quatScratch.clone(), targetQuat: quatScratch.clone(), velocity: new THREE.Vector3(),
      steerAngle: 0, targetSteer: 0, wheelSpin: 0, targetWheelSpin: 0, drift: 0, targetDrift: 0,
      timeSinceLastPacket: Infinity, receivedAt: null, initialized: false };
    peers.set(slot, state); return state;
  }
  function receive(slot, packet) {
    const state = peers.get(slot);
    if (!state || !validCarState(packet) || state.car.disconnected || state.car.finished) return false;
    state.targetPos.set(packet[0], packet[1], packet[2]);
    state.targetQuat.set(packet[3], packet[4], packet[5], packet[6]).normalize();
    state.velocity.set(packet[7], packet[8], packet[9]);
    state.targetSteer = packet[10]; state.targetWheelSpin = packet[11]; state.targetDrift = packet[12];
    if (!state.initialized || state.currentPos.distanceToSquared(state.targetPos) > 18 * 18) {
      state.currentPos.copy(state.targetPos); state.currentQuat.copy(state.targetQuat);
      state.steerAngle = state.targetSteer; state.wheelSpin = state.targetWheelSpin;
    }
    state.initialized = true; state.timeSinceLastPacket = 0; state.receivedAt = now(); return true;
  }
  function update(delta, hosting = false) {
    if (!Number.isFinite(delta)) return;
    delta = Math.max(0, delta);
    const positionAlpha = 1 - Math.exp(-14 * delta), rotationAlpha = 1 - Math.exp(-16 * delta);
    for (const state of peers.values()) {
      if (!state.initialized || state.car.disconnected || state.car.finished || hosting && state.car.driver.bot) continue;
      state.timeSinceLastPacket += delta;
      if (state.timeSinceLastPacket < 0.14) {
        state.targetPos.addScaledVector(state.velocity, delta * 0.65);
        const forwardSpeed = -Math.sin(state.car.yaw) * state.velocity.x - Math.cos(state.car.yaw) * state.velocity.z;
        state.targetWheelSpin -= forwardSpeed / WHEEL_RADIUS * delta;
      }
      if (state.currentPos.distanceToSquared(state.targetPos) > 18 * 18) {
        state.currentPos.copy(state.targetPos); state.currentQuat.copy(state.targetQuat);
      } else {
        state.currentPos.lerp(state.targetPos, positionAlpha);
        state.currentQuat.slerp(state.targetQuat, rotationAlpha);
      }
      state.steerAngle += (state.targetSteer - state.steerAngle) * rotationAlpha;
      state.wheelSpin = (state.wheelSpin + angleDelta(state.wheelSpin, state.targetWheelSpin) * rotationAlpha) % TAU;
      state.drift += (state.targetDrift - state.drift) * positionAlpha;
      const car = state.car;
      car.x = state.currentPos.x; car.z = state.currentPos.z; car.verticalY = state.currentPos.y;
      yawScratch.setFromQuaternion(state.currentQuat, 'YXZ'); car.yaw = yawScratch.y;
      car.point = track.project(car.x, car.z, car.point.s);
      car.progress = car.lap * track.length + car.point.s;
      velocityScratch.copy(state.velocity);
      car.vx = velocityScratch.x; car.vz = velocityScratch.z;
      car.speed = -Math.sin(car.yaw) * car.vx - Math.cos(car.yaw) * car.vz;
      car.steer = state.steerAngle; car.drifting = state.drift > 0.25; car.renderPrevious = null;
      car.surface = track.surfaceAt(car.point.s, car.point.lane);
      car.tyreSurface.fill(car.surface); car.tyreSpeed.fill(car.speed); car.tyreSlip.fill(state.drift * 0.85);
      car.wheels.fill(car.point.y); car.ride.fill(car.point.y);
    }
  }
  function pose(slot) {
    const state = peers.get(slot), view = state?.view;
    if (!view || !state.initialized) return;
    view.root.position.copy(state.currentPos); view.root.quaternion.copy(state.currentQuat);
    for (let i = 0; i < view.wheels.length; i++) {
      view.wheels[i].carrier.rotation.y = i < 2 ? state.steerAngle : 0;
      view.wheels[i].spin.rotation.x = state.wheelSpin;
    }
  }
  function remove(slot) {
    const state = peers.get(slot);
    if (!state) return;
    peers.delete(slot); state.view?.root.removeFromParent(); onRemove(slot, state.car, state.view);
  }
  return { add, receive, update, pose, remove,
    clear() { for (const slot of peers.keys()) remove(slot); },
    get peers() { return peers; },
    get packetAges() {
      const ages = {};
      for (const [slot, state] of peers) ages[slot] = state.receivedAt === null ? null : Math.max(0, now() - state.receivedAt);
      return ages;
    },
  };
}
