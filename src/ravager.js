import * as THREE from 'three';
import { bakeStatic, box, cylinder, quad, surface } from './art.js';

// A purpose-built silhouette stock car. All dimensions and surfaces here are
// authored for this body; only the game's wheelbase and material helpers are shared.
const STATIONS = [
  [-2.48, .98, .85], [-2.30, 1.10, .99], [-1.94, 1.17, 1.10],
  [-1.39, 1.20, 1.14], [-.96, 1.13, 1.10], [-.62, 1.055, 1.075],
  [.40, 1.06, 1.075], [.91, 1.16, 1.13], [1.39, 1.23, 1.17],
  [1.90, 1.20, 1.11], [2.26, 1.12, 1.04], [2.43, 1.08, .99],
];
const FRONT = -2.48, REAR = 2.43;
const AXLES = [-1.39, 1.39];
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;

export function ravagerSection(z) {
  z = clamp(z, FRONT, REAR);
  let index = 1;
  while (index < STATIONS.length - 1 && z > STATIONS[index][0]) index++;
  const a = STATIONS[index - 1], b = STATIONS[index];
  const t = (z - a[0]) / (b[0] - a[0]);
  return { width: lerp(a[1], b[1], t), height: lerp(a[2], b[2], t) };
}

function archBottom(z) {
  const distance = Math.min(...AXLES.map(axle => Math.abs(z - axle)));
  return distance < .57 ? .43 + Math.sqrt(.57 ** 2 - distance ** 2) : .27;
}

function grid(sample, rows, columns, reverse = false) {
  const xyz = [], uv = [], indices = [];
  for (let row = 0; row <= rows; row++) for (let column = 0; column <= columns; column++) {
    const u = row / rows, v = column / columns;
    xyz.push(...sample(u, v)); uv.push(v, 1 - u);
    if (row === rows || column === columns) continue;
    const a = row * (columns + 1) + column, b = a + columns + 1;
    indices.push(...(reverse ? [a, a + 1, b, a + 1, b + 1, b] : [a, b, a + 1, a + 1, b, b + 1]));
  }
  return surface(xyz, uv, indices);
}

function mesh(parent, geometry, material, name) {
  const result = new THREE.Mesh(geometry, material);
  result.name = name;
  result.castShadow = result.receiveShadow = true;
  parent.add(result);
  return result;
}

function beam(parent, material, from, to, width, height = width) {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
  const result = box(parent, material, width, height, a.distanceTo(b), ...a.clone().add(b).multiplyScalar(.5).toArray());
  result.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), b.sub(a).normalize());
  return result;
}

function plate(parent, points, material, name) {
  material.side = THREE.DoubleSide;
  const result = quad(points, material);
  result.name = name;
  parent.add(result);
  return result;
}

function tube(parent, material, radius, length, x, y, z, axis = 'z') {
  const result = cylinder(parent, material, radius, length, x, y, z, 16);
  result.rotation[axis === 'z' ? 'x' : 'z'] = Math.PI / 2;
  return result;
}

function arc(parent, side, axle, paint, dark, silver) {
  // Broad, bolted-on metal flares follow actual wheel apertures, with a dark return lip.
  const band = (inner, outer, material, offset) => mesh(parent, grid((u, v) => {
    const angle = -.20 + u * (Math.PI + .40), radius = lerp(inner, outer, v);
    const z = axle + Math.cos(angle) * radius;
    const section = ravagerSection(z);
    return [side * (section.width + offset + v * .022), .43 + Math.sin(angle) * radius, z];
  }, 40, 2, side < 0), material, 'riveted-fender-flare');
  band(.565, .608, dark, .013);
  band(.608, .676, paint, .015);
  for (let i = 0; i < 9; i++) {
    const angle = i * Math.PI / 8, z = axle + Math.cos(angle) * .646;
    tube(parent, silver, .012, .014, side * (ravagerSection(z).width + .052), .43 + Math.sin(angle) * .646, z, 'x');
  }
}

export function makeRavagerBody(shell, driver, art, paint, accent, grime, aero = 7, graphics = null) {
  const body = new THREE.Group();
  body.name = 'ravager-rx-stock-car';
  shell.add(body);
  const carbon = art.carbon;
  const dark = new THREE.MeshStandardMaterial({ color: '#10151a', roughness: .71, metalness: .18 });
  const black = new THREE.MeshStandardMaterial({ color: '#060b0f', roughness: .84 });
  const steel = new THREE.MeshStandardMaterial({ color: '#7e8a90', roughness: .43, metalness: .72 });
  const glass = new THREE.MeshStandardMaterial({ color: '#142830', roughness: .22, metalness: .49 });
  const led = new THREE.MeshStandardMaterial({ color: '#e3f1ee', emissive: '#c5e7e6', emissiveIntensity: .65, roughness: .2 });
  const red = new THREE.MeshStandardMaterial({ color: '#a5232e', emissive: '#c81826', emissiveIntensity: .35, roughness: .35 });
  const grimePanels = [];
  const finish = (map, fallback) => map ? new THREE.MeshStandardMaterial({ map, roughness: .43, metalness: .18 }) : fallback;
  const top = finish(graphics?.top, paint), roof = finish(graphics?.roof, paint);
  const sides = [finish(graphics?.sides?.[0], paint), finish(graphics?.sides?.[1], paint)];
  const panel = (geometry, material, name, dirt = false) => {
    const result = mesh(body, geometry, material, name);
    if (dirt) {
      const film = new THREE.Mesh(geometry, grime);
      film.name = 'ravager-dirt-film';
      grimePanels.push(film);
    }
    return result;
  };

  // One conventional full-width hood/deck shell, with pronounced wheel shoulders.
  panel(grid((u, v) => {
    const z = FRONT + (REAR - FRONT) * u, section = ravagerSection(z), across = v * 2 - 1;
    const shoulder = .07 * Math.sin(Math.abs(across) * Math.PI);
    return [across * section.width, section.height + shoulder - .055 * Math.abs(across) ** 6, z];
  }, 112, 14), top, 'ravager-hood-and-deck', true);
  for (const side of [-1, 1]) {
    const sideIndex = side < 0 ? 0 : 1;
    const geometry = grid((u, v) => {
      const z = FRONT + (REAR - FRONT) * v, section = ravagerSection(z);
      const bottom = archBottom(z), y = lerp(section.height - .055, bottom, u);
      const tuck = .045 * u + .075 * Math.sin(u * Math.PI) * (1 - Math.min(1, Math.abs(z) / 1.15));
      return [side * (section.width - tuck), y, z];
    }, 4, 160, side > 0);
    // Door-number graphics read from nose to tail on both sides.
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, side < 0 ? uv.getX(i) : 1 - uv.getX(i), uv.getY(i));
    panel(geometry, sides[sideIndex], 'ravager-side-coachwork', true);
    for (const axle of AXLES) arc(body, side, axle, paint, dark, steel);
    box(body, carbon, .18, .10, 1.57, side * 1.07, .29, -.02);
    box(body, accent, .035, .024, 1.58, side * 1.168, .35, -.02);
    // Four extractor slots behind the front wheel and a visible side-exit exhaust.
    for (let i = 0; i < 4; i++) {
      const extractor = box(body, black, .016, .19, .046, side * 1.076, .82, -.72 + i * .082);
      extractor.rotation.x = -.23;
    }
    box(body, dark, .022, .20, .56, side * 1.061, .44, .48);
    for (const z of [.35, .56]) {
      tube(body, steel, .063, .15, side * 1.09, .43, z, 'x');
      tube(body, black, .047, .012, side * 1.173, .43, z, 'x');
    }
    beam(body, dark, [side * .98, .94, -.79], [side * .71, 1.12, -.72], .052);
    box(body, paint, .20, .095, .17, side * 1.04, 1.06, -.77);
    box(body, steel, .012, .058, .135, side * 1.145, 1.062, -.77);
    // Body seams, inset handles and exposed race-car fasteners.
    for (const z of [-.64, .68]) beam(body, dark, [side * 1.061, .42, z], [side * 1.061, 1.07, z], .008);
    box(body, dark, .017, .028, .145, side * 1.067, 1.01, .42);
  }

  // Stock-car greenhouse: separate windshield, flat roof, framed side windows,
  // rear screen, roll-cage braces and a real fabric window net.
  const cabin = new THREE.Group(); cabin.name = 'ravager-stock-car-cabin'; body.add(cabin);
  plate(cabin, [[-.85, 1.115, -1.01], [.85, 1.115, -1.01], [.76, 1.56, -.47], [-.76, 1.56, -.47]], glass, 'ravager-windshield');
  plate(cabin, [[-.76, 1.56, -.47], [.76, 1.56, -.47], [.78, 1.575, .46], [-.78, 1.575, .46]], roof, 'ravager-numbered-roof');
  plate(cabin, [[-.78, 1.575, .46], [.78, 1.575, .46], [.91, 1.12, 1.23], [-.91, 1.12, 1.23]], glass, 'ravager-rear-screen');
  const windowMaterial = glass.clone(); windowMaterial.side = THREE.DoubleSide;
  for (const side of [-1, 1]) {
    plate(cabin, [[side * .85, 1.115, -1.01], [side * 1.005, 1.115, .83], [side * .78, 1.575, .46], [side * .76, 1.56, -.47]], windowMaterial, 'ravager-side-window');
    beam(cabin, paint, [side * .85, 1.12, -1.03], [side * .76, 1.58, -.47], .075);
    beam(cabin, paint, [side * .76, 1.59, -.47], [side * .78, 1.60, .46], .075, .055);
    beam(cabin, paint, [side * .78, 1.59, .46], [side * 1.005, 1.12, .86], .13, .075);
    beam(cabin, paint, [side * .85, 1.113, -1.01], [side * 1.005, 1.113, .86], .07, .045);
    beam(cabin, dark, [side * .88, 1.13, .08], [side * .77, 1.565, .08], .047);
    // Wide painted C-pillars keep a recognizable touring-car silhouette.
    const pillarMaterial = paint.clone(); pillarMaterial.side = THREE.DoubleSide;
    plate(cabin, [[side * 1.005, 1.11, .84], [side * .91, 1.12, 1.25], [side * .78, 1.59, .46], [side * .77, 1.56, .25]], pillarMaterial, 'ravager-rear-pillar');
    for (let i = 0; i < 7; i++) {
      const z = -.48 + i * .087;
      beam(cabin, dark, [side * .867, 1.14, z], [side * .793, 1.50, z], .012);
    }
    for (let i = 0; i < 5; i++) beam(cabin, dark, [side * (.867 - i * .017), 1.16 + i * .075, -.49], [side * (.867 - i * .017), 1.16 + i * .075, .055], .012);
    beam(cabin, steel, [side * .65, 1.16, -.87], [-side * .65, 1.50, -.46], .024);
  }
  beam(cabin, paint, [-.77, 1.582, -.48], [.77, 1.582, -.48], .045);
  beam(cabin, paint, [-.78, 1.60, .47], [.78, 1.60, .47], .045);
  beam(cabin, dark, [-.82, 1.13, -.99], [.82, 1.13, -.99], .042);
  for (const x of [-.36, .36]) beam(cabin, steel, [x, 1.14, 1.20], [x, 1.57, .48], .022);
  // Restrained roof flaps and aerial belong to the same stock-car vocabulary.
  for (const x of [-.45, .45]) box(body, carbon, .20, .018, .23, x, 1.603, .20);
  beam(body, dark, [.45, 1.61, .30], [.45, 1.87, .41], .009);

  // Raised cowl induction: a broad muscle hood instead of a hypercar nose.
  const cowlMaterial = paint.clone();
  const cowlRows = [[-2.13, .24, 1.05], [-1.82, .36, 1.20], [-1.10, .39, 1.25], [-.98, .37, 1.20]];
  for (let i = 0; i < cowlRows.length - 1; i++) {
    const [za, wa, ya] = cowlRows[i], [zb, wb, yb] = cowlRows[i + 1];
    plate(body, [[-wa, ya, za], [wa, ya, za], [wb, yb, zb], [-wb, yb, zb]], cowlMaterial, 'ravager-cowl-induction');
    for (const side of [-1, 1]) plate(body, [[side * wa, ya, za], [side * wa, ravagerSection(za).height + .015, za], [side * wb, ravagerSection(zb).height + .015, zb], [side * wb, yb, zb]], cowlMaterial, 'ravager-cowl-side');
  }
  box(body, black, .66, .065, .022, 0, 1.186, -.975);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const z = -1.97 + i * .13, y = ravagerSection(z).height + .063;
      const vent = box(body, black, .23, .018, .047, side * .70, y, z);
      vent.rotation.y = side * .18;
    }
    for (const z of [-2.10, -.98]) {
      cylinder(body, steel, .027, .014, side * .86, ravagerSection(z).height + .064, z, 12);
      beam(body, dark, [side * .86, ravagerSection(z).height + .078, z], [side * .86, ravagerSection(z).height + .078, z + .07], .012);
    }
  }

  // Blunt prow, sunken mesh grille, separate brake ducts and angry rectangular lamps.
  box(body, paint, 1.96, .22, .15, 0, .76, -2.44);
  box(body, black, 1.67, .255, .045, 0, .58, -2.529);
  for (let row = 0; row < 4; row++) for (let col = 0; col < 17; col++) {
    const grille = box(body, dark, .065, .018, .012, (col - 8) * .09 + (row % 2) * .025, .49 + row * .055, -2.556);
    grille.rotation.z = row % 2 ? -.36 : .36;
  }
  box(body, paint, 2.07, .10, .15, 0, .37, -2.43);
  box(body, accent, 1.65, .018, .027, 0, .422, -2.53);
  for (const side of [-1, 1]) {
    box(body, black, .47, .14, .05, side * .73, .83, -2.53);
    for (const x of [.60, .79, .91]) box(body, led, .095, .029, .012, side * x, .827, -2.56);
    // Inward-sloping painted brows give the nose a deliberate scowl.
    const brow = box(body, paint, .51, .055, .052, side * .73, .90, -2.555);
    brow.rotation.z = side * .13;
    box(body, black, .18, .14, .04, side * .97, .54, -2.50);
    box(body, dark, .015, .125, .015, side * .97, .54, -2.53);
    tube(body, accent, .061, .019, side * .56, .34, -2.555);
    tube(body, black, .037, .024, side * .56, .34, -2.57);
  }

  // Full-width rear bumper and twin rectangular tail clusters; no exotic light rays.
  box(body, paint, 2.16, .25, .13, 0, .85, 2.40);
  box(body, black, 1.90, .19, .045, 0, .55, 2.49);
  box(body, carbon, 2.16, .12, .21, 0, .32, 2.36);
  box(body, dark, .62, .17, .02, 0, .81, 2.48);
  for (const side of [-1, 1]) {
    box(body, dark, .58, .135, .025, side * .70, .85, 2.48);
    for (const y of [.815, .87]) box(body, red, .48, .028, .018, side * .70, y, 2.50);
  }
  // A fixed works aero package: deep splitter, double canards, flat skirts,
  // six diffuser strakes and a tall braced wing on the rear deck.
  const splitter = box(body, carbon, 2.34, .052, .58, 0, .257, -2.34);
  splitter.name = 'ravager-front-splitter';
  box(body, accent, 2.33, .018, .035, 0, .276, -2.63);
  for (const side of [-1, 1]) {
    beam(body, steel, [side * .77, .31, -2.58], [side * .75, .51, -2.49], .016);
    box(body, carbon, .045, .17, .43, side * 1.15, .33, -2.33);
    for (let i = 0; i < 2; i++) {
      const canard = box(body, carbon, .25, .028, .36, side * 1.05, .52 + i * .17, -2.21 + i * .07);
      canard.rotation.y = side * .28;
      canard.rotation.z = side * .15;
    }
    beam(body, dark, [side * .70, 1.04, 1.80], [side * .72, 1.80, 1.99], .07, .10);
    beam(body, steel, [side * .70, 1.10, 2.22], [side * .72, 1.76, 1.99], .026);
    const endplate = box(body, paint, .036, .31, .68, side * 1.19, 1.83, 2.02);
    endplate.name = 'ravager-wing-endplate';
    box(body, accent, .042, .024, .65, side * 1.19, 1.987, 2.02);
  }
  const wing = box(body, carbon, 2.40, .065, .59, 0, 1.86, 2.03);
  wing.rotation.x = -.10; wing.name = 'ravager-race-wing';
  box(body, accent, 2.40, .027, .04, 0, 1.87, 2.33);
  box(body, carbon, 2.04, .055, .64, 0, .255, 2.20);
  for (let index = 0; index < 6; index++) {
    const fin = box(body, dark, .025, .22, .57, (index - 2.5) * .33, .35, 2.21);
    fin.rotation.x = -.13;
  }
  tube(body, steel, .056, .024, -1.17, .96, 1.92, 'x');
  tube(body, dark, .036, .028, -1.187, .96, 1.92, 'x');
  body.userData.bodyId = 'ravager';
  return grimePanels;
}

export function addRavagerBrakes(group, material) {
  for (const side of [-1, 1]) for (const y of [.815, .87]) {
    const lamp = box(group, material, .48, .028, .012, side * .70, y, 2.514, false);
    lamp.name = 'ravager-brake-strip';
  }
}

export function addRavagerWheel(spin, side, art, accentColor, rimColor) {
  const wheel = new THREE.Group(); wheel.name = 'ravager-forged-wheel'; spin.add(wheel);
  const alloy = new THREE.MeshStandardMaterial({ color: rimColor ?? '#535b60', metalness: .72, roughness: .35 });
  const rotor = new THREE.MeshStandardMaterial({ color: '#677177', metalness: .65, roughness: .57 });
  const caliper = new THREE.MeshStandardMaterial({ color: accentColor, metalness: .3, roughness: .45 });
  tube(wheel, art.dark, .30, .027, side * .19, 0, 0, 'x');
  tube(wheel, rotor, .247, .015, side * .21, 0, 0, 'x');
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.285, .019, 6, 36), alloy);
  ring.rotation.y = Math.PI / 2; ring.position.x = side * .235; wheel.add(ring);
  for (let index = 0; index < 6; index++) {
    const angle = index * Math.PI / 3;
    beam(wheel, alloy, [side * .244, Math.sin(angle) * .061, Math.cos(angle) * .061], [side * .235, Math.sin(angle + .10) * .28, Math.cos(angle + .10) * .28], .037, .025);
    const lug = tube(wheel, art.silver, .009, .013, side * .264, Math.sin(angle) * .043, Math.cos(angle) * .043, 'x');
    lug.name = 'ravager-wheel-lug';
  }
  tube(wheel, alloy, .065, .03, side * .245, 0, 0, 'x');
  box(wheel, caliper, .034, .19, .065, side * .225, .02, -.19);
  bakeStatic(wheel);
}
