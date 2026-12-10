import { createPixelScene, rasterizePixelScene, PIXEL_ART_SIZE } from './pixel-art-renderer.js';

const TAU = Math.PI * 2;
const SEGMENTS = 24;
const COMPOUNDS = {
  soft: { lugs: 12, rows: 1, size: [3.3, 2.1, 5.4], phase: 0, rim: 'red' },
  medium: { lugs: 16, rows: 2, size: [3.1, 2.5, 3.6], phase: .1, rim: 'blue' },
  hard: { lugs: 24, rows: 3, size: [2.2, 2.5, 2.1], phase: 0, rim: 'green' },
  wet: { lugs: 16, rows: 2, size: [4.1, 2.8, 3], phase: .34, rim: 'blue' },
  rally: { lugs: 12, rows: 2, size: [3.8, 3.3, 3.8], phase: .16, rim: 'copper' },
  endurance: { lugs: 20, rows: 2, size: [2.7, 2.25, 3.4], phase: 0, rim: 'purple' },
};

function ring(s, outer, inner, back, front, material) {
  const point = (radius, angle, z) => [Math.cos(angle) * radius, Math.sin(angle) * radius, z];
  for (let i = 0; i < SEGMENTS; i++) {
    const a = i * TAU / SEGMENTS, b = (i + 1) * TAU / SEGMENTS, mid = (a + b) / 2;
    const oa = point(outer, a, front), ob = point(outer, b, front);
    const ia = point(inner, a, front), ib = point(inner, b, front);
    s.face([oa, ob, ib, ia], material, [0, 0, 1]);
    s.face([point(outer, b, back), point(outer, a, back), point(inner, a, back), point(inner, b, back)], material, [0, 0, -1]);
    s.face([point(outer, a, back), point(outer, b, back), ob, oa], material, [Math.cos(mid), Math.sin(mid), 0]);
    s.face([point(inner, b, back), point(inner, a, back), ia, ib], material, [-Math.cos(mid), -Math.sin(mid), 0]);
  }
}

function tread(s, id, spec) {
  const stagger = id === 'wet' ? .36 : id === 'rally' ? .22 : .08;
  for (let row = 0; row < spec.rows; row++) {
    const z = (row - (spec.rows - 1) / 2) * (5.4 / spec.rows);
    const count = spec.lugs + (row % 2 ? 1 : 0);
    for (let i = 0; i < count; i++) {
      const angle = i * TAU / count + (row % 2 ? stagger : 0) + spec.phase;
      s.group([0, 0, 0], angle, () => {
        s.box([0, 18.1, z], spec.size, 'rubber', .35);
        if (id === 'wet' || id === 'rally') {
          s.box([0, 18.15, z + (row ? -.95 : .95)], [1.05, 2.15, .8], 'iron', .15);
        }
      });
    }
  }
}

export function renderTyreArt(id = 'medium', frame = null) {
  const spec = COMPOUNDS[id] ?? COMPOUNDS.medium;
  const s = createPixelScene();
  // Thick rubber sidewall and an open centre keep the wheel readable at small sizes.
  ring(s, 18.2, 10.1, -4.2, 3.6, 'rubber');
  ring(s, 17.9, 17.1, -3.8, 3.85, 'iron');
  tread(s, COMPOUNDS[id] ? id : 'medium', spec);

  ring(s, 10.0, 4.0, 3.55, 4.45, 'iron');
  ring(s, 9.2, 7.15, 4.42, 4.82, spec.rim);
  ring(s, 7.0, 4.0, 4.4, 4.9, 'alloy');
  const turn = (frame ?? 0) * TAU / 24;
  for (let i = 0; i < 6; i++) {
    const a = turn + i * TAU / 6;
    s.group([0, 0, 4.7], a, () => s.box([0, 5.55, 0], [1.9, 4.6, .85], 'chrome', .35));
  }
  s.cylinder([0, 0, 4.55], [0, 0, 5.05], 3.65, spec.rim, 16);
  s.cylinder([0, 0, 5.04], [0, 0, 5.45], 2.15, 'iron', 12);
  for (let i = 0; i < 5; i++) {
    const a = i * TAU / 5;
    s.cylinder([Math.cos(a) * 2.75, Math.sin(a) * 2.75, 4.92],
      [Math.cos(a) * 2.75, Math.sin(a) * 2.75, 5.25], .43, 'brass', 6);
  }
  return rasterizePixelScene(s);
}

export const TYRE_ART_SIZE = PIXEL_ART_SIZE;
