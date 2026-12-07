import * as THREE from 'three';
import { bakeStatic, box, cylinder, quad, surface } from './art.js';
import { sampleBody } from './bodies.js';
import { addRavagerWheel } from './ravager.js';

const metal = (color, roughness = .4) => new THREE.MeshStandardMaterial({ color, roughness, metalness: .4 });
const lamp = color => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: .75, roughness: .25, metalness: .15 });
function triangle(points, material) {
  const mesh = new THREE.Mesh(surface(points.flat(),[0,0,1,0,.5,1],[0,1,2]),material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
function beam(parent, material, a, b, width, height = width) {
  const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
  const mesh = box(parent, material, width, height, start.distanceTo(end), ...start.clone().add(end).multiplyScalar(.5).toArray());
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1), end.sub(start).normalize());
  return mesh;
}
function arch(parent, material, id, side, axle) {
  const vertices = [], uv = [], indices = [];
  for (let i = 0; i <= 32; i++) {
    const theta = -.18 + i / 32 * (Math.PI + .36);
    for (const radius of [.535, .58]) {
      const z = axle + Math.cos(theta) * radius;
      const width = sampleBody(id, z).width;
      vertices.push(side * (width + .018), .52 + Math.sin(theta) * radius, z);
      uv.push(i / 32, radius === .535 ? 0 : 1);
    }
    if (i < 32) { const a = i * 2; indices.push(a,a+1,a+2,a+1,a+3,a+2); }
  }
  const mesh = new THREE.Mesh(surface(vertices, uv, indices), material);
  mesh.material.side = THREE.DoubleSide; mesh.castShadow = true; parent.add(mesh);
}

export function addSignatureBody(shell, driver, spec, art, paint, accent) {
  const id = spec.id;
  if (id === 'stock') return;
  const white = lamp(id === 'fastback' ? '#fff0c3' : '#c1efff');
  const red = lamp('#f03948');
  const silver = metal(id === 'fastback' ? '#c4cbcb' : '#65747a');
  const dark = art.carbon.clone();
  for (const side of [-1, 1]) {
    for (const axle of [-1.39, 1.39]) arch(shell, id === 'fastback' ? paint : dark, id, side, axle);
  }
  if (id === 'fastback') {
    // Tall, blunt muscle-car face and four real recessed headlamps.
    box(shell, paint, 1.98,.66,.12,0,.61,-2.36);
    box(shell, dark, 1.86,.285,.055,0,.70,-2.435);
    for (const side of [-1,1]) {
      for (const x of [.59,.84]) {
        const bezel = cylinder(shell, silver,.12,.035,side*x,.72,-2.478,24); bezel.rotation.x = Math.PI/2;
        const recess = cylinder(shell, dark,.101,.038,side*x,.72,-2.499,24); recess.rotation.x = Math.PI/2;
        const glass = cylinder(shell,white,.078,.041,side*x,.72,-2.516,24); glass.rotation.x = Math.PI/2;
      }
      box(shell,accent,.13,.035,.035,side*.89,.50,-2.441);
      // Square shoulders and chunky lower sills connect the flared arches.
      box(shell,paint,.11,.12,1.63,side*1.05,.37,0);
      box(shell,accent,.025,.035,1.69,side*1.112,.335,0);
      box(shell,dark,.30,.10,.05,side*.69,.34,-2.448);
      for(let slot=0;slot<3;slot++) {
        const vent=box(shell,dark,.025,.10,.20,side*1.112,.88,-.73+slot*.16);vent.rotation.x=-.25;
      }
      // Exhaust tips exit underneath a full-width recessed rear light panel.
      for(const x of [.68,.84]) {
        const exhaust=cylinder(shell,silver,.062,.14,side*x,.37,2.395,16);exhaust.rotation.x=Math.PI/2;
        const hole=cylinder(shell,dark,.043,.015,side*x,.37,2.472,16);hole.rotation.x=Math.PI/2;
      }
      for(let segment=0;segment<3;segment++) box(shell,red,.105,.15,.024,side*(.53+segment*.15),.82,2.414,false);
    }
    for (let slat=0;slat<5;slat++) box(shell,silver,.72,.014,.02,0,.61+slat*.043,-2.47);
    box(shell,accent,2.02,.045,.08,0,.43,-2.445);
    // Sculpted raised hood and inset, rear-facing scoop.
    const scoop = quad([[-.37,1.07,-1.94],[.37,1.07,-1.94],[.27,1.22,-1.20],[-.27,1.22,-1.20]],paint);shell.add(scoop);
    shell.add(triangle([[-.37,1.07,-1.94],[-.27,1.22,-1.20],[-.43,1.075,-1.20]],paint),triangle([[.37,1.07,-1.94],[.43,1.075,-1.20],[.27,1.22,-1.20]],paint));
    box(shell,dark,.49,.072,.027,0,1.17,-1.185);
    box(shell,paint,2.03,.60,.10,0,.72,2.325);
    box(shell,dark,1.89,.25,.035,0,.82,2.394);
    box(shell,silver,1.96,.048,.075,0,.51,2.397);
    box(shell,dark,1.49,.10,.08,0,.35,2.38);
    // Rear-window louvers keep the fastback identifiable from the chase camera.
    for(let i=0;i<5;i++) {
      const t=.27+i*.13, y=spec.roofHeight*(1-t)+spec.rearSill*t;
      const z=spec.roofRear*(1-t)+spec.rearGlass*t;
      box(shell,dark,1.30+t*.26,.035,.09,0,y+.026,z);
    }
  } else {
    // The GT has an entirely different low nose, hood channels and angular ducts.
    shell.add(quad([[-.87,.27,-2.43],[.87,.27,-2.43],[.87,.59,-2.40],[-.87,.59,-2.40]],paint));
    shell.add(quad([[-.39,.30,-2.456],[.39,.30,-2.456],[.31,.52,-2.456],[-.31,.52,-2.456]],dark));
    for(const side of [-1,1]) {
      shell.add(quad([[side*.46,.31,-2.45],[side*.82,.33,-2.45],[side*.84,.51,-2.42],[side*.51,.49,-2.43]],dark));
      beam(shell,white,[side*.46,.58,-2.431],[side*.81,.61,-2.345],.035,.035);
      beam(shell,white,[side*.81,.61,-2.345],[side*.87,.48,-2.30],.029,.029);
      beam(shell,accent,[side*.85,.29,-2.45],[side*1.05,.30,-2.03],.045,.025);
      // Deep side scoops, carbon blades and pronounced rear haunches.
      const intake=quad([[side*1.048,.43,.51],[side*1.12,.54,1.05],[side*1.075,.91,.94],[side*.975,.83,.44]],dark);
      intake.material.side=THREE.DoubleSide;shell.add(intake);
      beam(shell,accent,[side*1.065,.43,.46],[side*1.13,.53,1.02],.05,.04);
      beam(shell,paint,[side*.96,.85,.40],[side*1.12,.99,1.04],.085,.055);
      box(shell,dark,.20,.10,1.85,side*1.065,.29,-.03);
      box(shell,accent,.025,.025,1.86,side*1.169,.32,-.03);
      // Flying buttresses rise out of the rear wheel shoulders.
      const buttress=triangle([[side*.62,1.33,.11],[side*.79,1.03,1.25],[side*1.04,1.055,1.23]],paint);buttress.material.side=THREE.DoubleSide;shell.add(buttress);
      for(let i=0;i<4;i++) box(shell,dark,.21,.025,.065,side*.88,1.17,1.14+i*.13);
      const blade=box(shell,dark,.055,.19,.39,side*.81,.34,2.29);blade.rotation.x=-.15;
      for(const z of [-1.65,-1.48,-1.31]) box(shell,dark,.24,.023,.048,side*.88,1.085,z);
      // Two center-high exhausts sit above a functional-looking deep diffuser.
      const pipe=cylinder(shell,silver,.073,.14,side*.16,.66,2.40,20);pipe.rotation.x=Math.PI/2;
      const hole=cylinder(shell,dark,.052,.02,side*.16,.66,2.48,20);hole.rotation.x=Math.PI/2;
      beam(shell,red,[side*.12,.83,2.393],[side*.94,.84,2.367],.035,.035);
      beam(shell,red,[side*.94,.84,2.367],[side*1.02,.70,2.33],.032,.032);
    }
    box(shell,dark,1.98,.37,.045,0,.59,2.36);
    box(shell,dark,1.88,.07,.53,0,.245,2.18);
    for(let i=0;i<7;i++) {
      const fin=box(shell,dark,.035,.16,.50,(i-3)*.23,.31,2.24);fin.rotation.x=-.16;
    }
    // Mid-engine rear deck uses a louvered panel instead of the stock trunk.
    box(shell,dark,1.20,.035,.80,0,1.04,1.60);
    for(let i=0;i<7;i++) box(shell,paint,1.08,.028,.042,0,1.07,1.28+i*.095);
  }
}

export function addSignatureBrakes(group, material, id) {
  if (id === 'fastback') {
    for(const side of [-1,1]) for(let i=0;i<3;i++) box(group,material,.105,.15,.014,side*(.53+i*.15),.82,2.431,false);
  } else if (id === 'coupe') {
    for(const side of [-1,1]) {
      beam(group,material,[side*.12,.83,2.414],[side*.94,.84,2.388],.027,.027);
      beam(group,material,[side*.94,.84,2.388],[side*1.02,.70,2.35],.025,.025);
    }
  } else for(const x of [-.635,.635]) box(group,material,.30,.040,.013,x,.59,2.347,false);
}

export function signatureWheel(spin, side, id, art, accentColor = '#dcff52', rimColor = null) {
  if(id === 'stock') return;
  if(id === 'ravager') { addRavagerWheel(spin, side, art, accentColor, rimColor); return; }
  const rim = new THREE.Group();spin.add(rim);
  const alloy=metal(rimColor ?? (id === 'fastback' ? '#c2c6c5' : '#b5a07c'),.3);
  const recess=cylinder(rim,art.dark,.27,.025,side*.185,0,0,32);recess.rotation.z=Math.PI/2;
  const ring=new THREE.Mesh(new THREE.TorusGeometry(.254,.018,6,36),alloy);ring.rotation.y=Math.PI/2;ring.position.x=side*.206;rim.add(ring);
  const spokes=id === 'fastback'?5:10;
  for(let i=0;i<spokes;i++) {
    const angle=i/spokes*Math.PI*2;
    const spoke=box(rim,alloy,.028,id === 'fastback'?.060:.026,.205,side*.211,Math.sin(angle)*.125,Math.cos(angle)*.125);
    spoke.rotation.x=-angle;
  }
  const hub=cylinder(rim,alloy,.055,.035,side*.225,0,0,16);hub.rotation.z=Math.PI/2;
  bakeStatic(rim);
}
