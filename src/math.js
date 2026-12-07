export const TAU = Math.PI * 2;
export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const mix = (from, to, weight) => from + (to - from) * weight;
export const wrap = (value, length) => ((value % length) + length) % length;
export const angleDelta = (from, to) => wrap(to - from + Math.PI, TAU) - Math.PI;
export const damp = (from, to, rate, dt) => mix(from, to, 1 - Math.exp(-rate * dt));
export const heading = (x, z) => Math.atan2(-x, -z);

export function smoothstep(from, to, value) {
  const t = clamp((value - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
}

export function randomGenerator(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
