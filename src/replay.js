const ANGLES = new Set([3, 5, 6, 8, 9, 14, 16, 18, 20, 22, 24, 26, 28]);
export const replayAngle = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

// 29 floats per car, no physics copies. Full-race mode halves the sampling
// rate when full, retaining the start and finish within a fixed memory budget.
export function createReplayRecorder({ seconds = 180, hz = 15, preserveStart = false } = {}) {
  const capacity = Math.max(2, Math.ceil(seconds * hz) + 1);
  const frames = new Array(capacity);
  let first = 0, size = 0, nextTime = 0, interval = 1 / hz;
  const at = index => frames[(first + index) % capacity];
  return {
    get size() { return size; },
    get capacity() { return capacity; },
    get start() { return size ? at(0).time : 0; },
    get end() { return size ? at(size - 1).time : 0; },
    record(time, poses, force = false) {
      if (!Number.isFinite(time) || (size && time <= at(size - 1).time) || (!force && time + 1e-6 < nextTime)) return;
      const frame = { time, poses: poses.map(pose => Float32Array.from(pose)) };
      if (preserveStart && size === capacity) {
        const retained = [];
        for (let index = 0; index < size; index += 2) retained.push(at(index));
        frames.fill(undefined); first = 0; size = retained.length;
        retained.forEach((value, index) => { frames[index] = value; });
        interval *= 2;
      }
      if (size < capacity) frames[(first + size++) % capacity] = frame;
      else { frames[first] = frame; first = (first + 1) % capacity; }
      nextTime = time + interval;
    },
    sample(time) {
      if (!size) return null;
      const target = Math.max(at(0).time, Math.min(at(size - 1).time, time));
      let low = 0, high = size - 1;
      while (low + 1 < high) { const mid = (low + high) >> 1; if (at(mid).time <= target) low = mid; else high = mid; }
      const a = at(low), b = at(high);
      const t = a.time === b.time ? 0 : (target - a.time) / (b.time - a.time);
      return a.poses.map((pose, car) => Array.from(pose, (value, index) => index === 10 ? (t < 1 ? value : b.poses[car][index])
        : ANGLES.has(index) ? replayAngle(value, b.poses[car][index], t) : value + (b.poses[car][index] - value) * t));
    },
  };
}

export function captureViews(views) {
  return views.map(view => [view.root.position.x, view.root.position.y, view.root.position.z, view.root.rotation.y,
    view.body.position.y, view.body.rotation.x, view.body.rotation.z, view.shadow.position.y, view.shadow.rotation.x, view.shadow.rotation.z,
    Number(view.root.visible), view.grime.opacity, view.brakeMaterial.emissiveIntensity,
    ...view.wheels.flatMap(({ carrier, spin }) => [carrier.position.y, carrier.rotation.y, carrier.scale.y, spin.rotation.x])]);
}
export function applyReplayPoses(views, poses) {
  views.forEach((view, index) => {
    const pose = poses[index];
    if (!pose) return;
    view.root.position.set(pose[0], pose[1], pose[2]); view.root.rotation.y = pose[3];
    view.body.position.y = pose[4]; view.body.rotation.x = pose[5]; view.body.rotation.z = pose[6];
    view.shadow.position.y = pose[7]; view.shadow.rotation.x = pose[8]; view.shadow.rotation.z = pose[9];
    view.root.visible = Boolean(pose[10]); view.grime.opacity = pose[11]; view.brakeMaterial.emissiveIntensity = pose[12];
    for (const panel of view.grimePanels) panel.visible = pose[11] > .002;
    view.wheels.forEach(({ carrier, spin }, wheel) => {
      const offset = 13 + wheel * 4;
      carrier.position.y = pose[offset]; carrier.rotation.y = pose[offset + 1]; carrier.scale.y = pose[offset + 2]; spin.rotation.x = pose[offset + 3];
    });
  });
}
