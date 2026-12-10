import * as THREE from 'three';
import { bakeStatic, box, cylinder, polygon, quad, surface, texture } from './art.js';
import { TAU, clamp, damp, mix, randomGenerator, smoothstep } from './math.js';
import { MAX_JOUNCE, minimumChassisHeight, WHEEL_RADIUS, WHEELS } from './race.js';
import { bodySpec, sampleBody } from './bodies.js';
import { addSignatureBody, addSignatureBrakes, signatureWheel } from './body-details.js';
import { makeRavagerBody, addRavagerBrakes } from './ravager.js';
import { normalizeLivery, paintDecal, paintNumber, paintStripes, stripeColor, wheelColor } from './livery.js';

const FRONT = -2.39;
const REAR = 2.34;

const metal = (color, metalness = 0.24, roughness = 0.55) => new THREE.MeshStandardMaterial({ color, metalness, roughness });

export function frontWheelAngles(steer, speed, wheelbase = 2.78, trackWidth = 1.83) {
  const input = clamp(steer, -1, 1);
  if (Math.abs(input) < 0.001) return [0, 0];
  const highSpeed = smoothstep(0, 48, Math.abs(speed));
  const centerAngle = Math.sign(-input) * mix(0.49, 0.22, highSpeed) * Math.abs(input);
  const turn = Math.sign(centerAngle);
  const radius = wheelbase / Math.tan(Math.abs(centerAngle));
  return [-1, 1].map((side) => {
    const wheelRadius = Math.max(0.1, radius + side * turn * trackWidth * 0.5);
    return turn * Math.atan(wheelbase / wheelRadius);
  });
}

function stripe(ctx, shade, x, y, width, height, lean) {
  polygon(ctx, shade, [[x, y], [x + width, y], [x + width - lean, y + height], [x - lean, y + height]]);
}

function lettering(ctx, word, x, y, size, color, weight = 900) {
  ctx.fillStyle = color;
  ctx.font = `italic ${weight} ${size}px Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(word, x, y);
}

function sidePaint(driver, reverse) {
  driver = { ...driver, accent: stripeColor(driver) };
  return texture(1024, 256, (ctx, w, h) => {
    const u = (x) => reverse ? w - x : x;
    const body = ctx.createLinearGradient(0, 8, 0, h);
    body.addColorStop(0, driver.paint);
    body.addColorStop(0.85, driver.ink);
    body.addColorStop(1, '#141a1d');
    ctx.fillStyle = body;
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    if (reverse) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    if (paintStripes(ctx, w, h, driver, true)) {
      // Custom patterns replace factory graphics.
    } else if (driver.body === 'fastback') {
      ctx.fillStyle = driver.accent; ctx.fillRect(0,181,w,25);ctx.fillRect(0,215,w,5);
      ctx.fillStyle = driver.ink; ctx.fillRect(0,225,w,31);
      ctx.fillStyle = '#f5f2df';ctx.beginPath();ctx.arc(502,112,88,0,TAU);ctx.fill();
      for(let x=830;x<965;x+=36)stripe(ctx,driver.accent,x,36,15,87,21);
    } else if (driver.body === 'coupe') {
      polygon(ctx,driver.ink,[[0,178],[400,150],[735,45],[1024,68],[1024,256],[0,256]]);
      polygon(ctx,driver.accent,[[0,205],[380,178],[730,69],[875,75],[526,212],[0,234]]);
      polygon(ctx,'#f3f5ec',[[90,200],[378,176],[685,79],[694,84],[381,183],[90,207]]);
      for(let i=0;i<5;i++) stripe(ctx,'#ffffff36',794+i*23,120,8,65,37);
    } else if (driver.body === 'ravager') {
      polygon(ctx,driver.ink,[[0,154],[270,163],[780,143],[1024,113],[1024,256],[0,256]]);
      polygon(ctx,driver.accent,[[0,195],[280,203],[760,180],[1024,142],[1024,161],[760,201],[280,223],[0,214]]);
      for (let i=0;i<3;i++) stripe(ctx,driver.accent,804+i*48,28,22,113,47);
    } else {
      polygon(ctx, driver.accent, [[0, 133], [143, 148], [315, 167], [764, 163], [986, 71], [1024, 70], [1024, 130], [797, 227], [0, 194]]);
      polygon(ctx, '#f2f4ea', [[0, 156], [317, 179], [772, 175], [983, 88], [1024, 85], [1024, 92], [778, 184], [315, 190], [0, 167]]);
      polygon(ctx, '#141d22', [[0, 199], [329, 219], [786, 235], [1024, 138], [1024, 256], [0, 256]]);
      for (let x = 847; x < 1030; x += 25) stripe(ctx, '#ffffff28', x, 41, 10, 94, 76);
    }
    ctx.strokeStyle = '#080f186a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(350, 22);
    ctx.lineTo(358, 232);
    ctx.lineTo(683, 233);
    ctx.lineTo(697, 24);
    ctx.stroke();
    ctx.fillStyle = '#c6d3d380';
    ctx.fillRect(400, 37, 56, 4);
    ctx.restore();

    const roundel = driver.body === 'fastback' && normalizeLivery(driver.livery).stripe === 'factory';
    paintNumber(ctx, driver, u(502), 114, 146, roundel ? driver.ink : '#f3f5ec', roundel ? '#f5f2df' : driver.ink);
    if (normalizeLivery(driver.livery).decal === 'factory') {
    lettering(ctx, 'DIRTLINE', u(887), 106, 30, '#ffffff');
    lettering(ctx, 'APEX', u(195), 103, 28, '#f5f5ec');
    lettering(ctx, 'MOTORSPORT', u(196), 125, 14, '#f5f5ec', 700);
    const signature = driver.body && driver.body !== 'stock';
    lettering(ctx, signature ? bodySpec(driver.body).name.toUpperCase() : 'STOCK SERIES  /  TRAIL SPEC', u(479), signature ? 242 : 226, signature ? 15 : 19, '#f5f5e9', 700);
    } else {
      paintDecal(ctx, driver, u(196), 108, 94);
      paintDecal(ctx, driver, u(884), 104, 83);
    }
  });
}

function topPaint(driver) {
  driver = { ...driver, accent: stripeColor(driver) };
  return texture(512, 1024, (ctx, w, h) => {
    ctx.fillStyle = driver.paint;
    ctx.fillRect(0, 0, w, h);
    if (!paintStripes(ctx, w, h, driver)) {
    polygon(ctx, driver.ink, [[87, 0], [423, 0], [369, 380], [392, 736], [478, 1024], [34, 1024], [134, 704], [140, 396]]);
    for (const direction of [-1, 1]) {
      ctx.save();
      ctx.translate(w / 2, 0);
      ctx.scale(direction, 1);
      polygon(ctx, driver.accent, [[163, 0], [195, 0], [131, 344], [142, 717], [234, h], [209, h], [114, 718], [100, 354]]);
      polygon(ctx, '#f3f7ec', [[147, 0], [153, 0], [92, 359], [105, 717], [199, h], [193, h], [100, 717], [85, 358]]);
      ctx.restore();
    }
    if (driver.body === 'fastback') {
      ctx.fillStyle = driver.paint;ctx.fillRect(0,0,w,h);
      for(const x of [176,285]) {ctx.fillStyle=driver.accent;ctx.fillRect(x,0,51,h);ctx.fillStyle='#f3f5ec';ctx.fillRect(x-8,0,3,h);}
    } else if(driver.body === 'coupe') {
      polygon(ctx,driver.ink,[[166,0],[346,0],[338,312],[305,379],[202,379],[175,312]]);
      for(const side of [-1,1]) {ctx.save();ctx.translate(w/2,0);ctx.scale(side,1);polygon(ctx,driver.accent,[[220,0],[240,0],[168,296],[155,460],[133,460],[150,282]]);ctx.restore();}
    }
    }
    ctx.strokeStyle = '#07131ba8';
    ctx.lineWidth = 3;
    ctx.strokeRect(68, 20, 376, 303);
    ctx.strokeRect(51, 756, 410, 236);
    if (normalizeLivery(driver.livery).decal === 'factory') {
    ctx.save();
    ctx.translate(256, 178);
    ctx.rotate(Math.PI);
    lettering(ctx, 'DIRTLINE', 0, -16, 66, '#f1f4ec');
    lettering(ctx, 'STOCK  CAR  RACING', 0, 20, 19, driver.accent);
    ctx.restore();
    lettering(ctx, 'APEX', 256, 900, 51, '#e6ece7');
    lettering(ctx, 'TRAIL SPEC', 256, 932, 19, driver.accent);
    } else {
      paintDecal(ctx, driver, 256, 178, 135);
      paintDecal(ctx, driver, 256, 895, 115);
    }
    ctx.fillStyle = '#adbac1';
    for (const x of [100, 412]) {
      for (const y of [53, 290, 788, 966]) {
        ctx.beginPath();
        ctx.arc(x, y, 7, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#273336';
        ctx.fillRect(x - 4, y - 1, 8, 2);
        ctx.fillStyle = '#adbac1';
      }
    }
  });
}

function roofPaint(driver) {
  driver = { ...driver, accent: stripeColor(driver) };
  return texture(512, 384, (ctx, w, h) => {
    ctx.fillStyle = driver.paint;
    ctx.fillRect(0, 0, w, h);
    if (!paintStripes(ctx, w, h, driver)) {
    polygon(ctx, driver.ink, [[49, 0], [444, 0], [486, 384], [23, 384]]);
    stripe(ctx, driver.accent, 23, 20, 20, 343, -11);
    stripe(ctx, driver.accent, 469, 20, 20, 343, 11);
    }
    paintNumber(ctx, driver, 251, 182, 244);
    if (normalizeLivery(driver.livery).decal === 'factory') lettering(ctx, 'DIRTLINE STOCK SERIES', 256, 317, 24, driver.accent);
    else paintDecal(ctx, driver, 256, 325, 52);
  });
}

function glassTexture(kind) {
  return texture(384, 192, (ctx, w, h) => {
    const tint = ctx.createLinearGradient(15, 5, 70, h);
    tint.addColorStop(0, '#111b21');
    tint.addColorStop(0.40, '#345362');
    tint.addColorStop(1, '#111a21');
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, w, h);
    polygon(ctx, '#8db5c12a', [[0, 33], [384, 21], [384, 52], [0, 100]]);
    polygon(ctx, '#9eb7c42e', [[27, 0], [102, 0], [293, 192], [234, 192]]);
    ctx.strokeStyle = '#131a1f';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, w - 14, h - 14);
    if (kind === 'side') {
      ctx.fillStyle = '#252d31';
      ctx.fillRect(245, 0, 30, h);
      ctx.strokeStyle = '#182329';
      ctx.lineWidth = 5;
      for (let x = 41; x < 243; x += 20) {
        ctx.beginPath();
        ctx.moveTo(x, 22);
        ctx.lineTo(x + 9, 184);
        ctx.stroke();
      }
      for (let y = 48; y < h; y += 23) ctx.fillRect(18, y, 230, 5);
    } else if (kind === 'front') {
      ctx.fillStyle = '#10191fcf';
      ctx.fillRect(0, 0, w, 43);
      lettering(ctx, 'DIRTLINE', w / 2, 24, 26, '#e5ece9');
      polygon(ctx, '#151c21', [[181, 183], [239, 128], [252, 126], [201, 177]]);
    } else {
      ctx.fillStyle = '#121b21';
      ctx.fillRect(116, 14, 10, h - 28);
      ctx.fillRect(255, 14, 10, h - 28);
      for (let y = 46; y < 170; y += 18) ctx.fillRect(17, y, w - 34, 2);
    }
  });
}

function mudTexture() {
  return texture(512, 320, (ctx, w, h) => {
    const random = randomGenerator(90731);
    for (let i = 0; i < 1850; i++) {
      const x = random() * w;
      const y = h * (0.11 + 0.92 * random() ** 0.58);
      const radius = (0.4 + random() ** 4 * 8.6) * (0.8 + y / h);
      ctx.fillStyle = ['#513425cb', '#77503bc5', '#927153bc', '#ad8660ab'][Math.floor(random() * 4)];
      ctx.beginPath();
      ctx.ellipse(x, y, radius, radius * (0.25 + random() * 0.52), random() * TAU, 0, TAU);
      ctx.fill();
    }
  });
}

function fasciaTexture(rear) {
  return texture(768, 192, (ctx, w, h) => {
    const fade = ctx.createLinearGradient(0, 3, 0, h);
    fade.addColorStop(0, '#222e38');
    fade.addColorStop(0.57, '#141d23');
    fade.addColorStop(1, '#101518');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, w, h);
    polygon(ctx, '#080c10', [[4, 146], [w - 3, 146], [w, h], [0, h]]);
    if (!rear) {
      polygon(ctx, '#080c10', [[199, 63], [569, 63], [550, 150], [217, 150]]);
      ctx.fillStyle = '#5a6267';
      for (let y = 80; y < 143; y += 7) {
        for (let x = 221; x < 548; x += 9) ctx.fillRect(x + (y % 2) * 3, y, 4, 1.5);
      }
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(w / 2, 0);
        ctx.scale(side, 1);
        polygon(ctx, '#0b1118', [[204, 39], [372, 29], [355, 77], [220, 84]]);
        polygon(ctx, '#b6c7cb', [[210, 46], [367, 33], [350, 52], [225, 61]]);
        polygon(ctx, '#f2f4eb', [[213, 47], [364, 34], [352, 42], [222, 55]]);
        polygon(ctx, '#5d8da2', [[225, 64], [347, 53], [337, 67], [235, 74]]);
        polygon(ctx, '#0a1014', [[279, 93], [352, 90], [347, 133], [288, 143]]);
        ctx.restore();
      }
      lettering(ctx, 'DL', w / 2, 38, 32, '#e4eaca');
    } else {
      polygon(ctx, '#090e13', [[35, 49], [733, 49], [719, 116], [49, 116]]);
      for (const x of [54, 577]) {
        ctx.fillStyle = '#4a1020';
        ctx.fillRect(x, 60, 136, 34);
        ctx.fillStyle = '#ec6a62';
        ctx.fillRect(x + 5, 65, 126, 4);
        ctx.fillStyle = '#ae2d3d';
        ctx.fillRect(x + 5, 76, 126, 12);
      }
      lettering(ctx, 'DIRTLINE', w / 2, 83, 43, '#e0e9e8');
      lettering(ctx, 'STOCK  SERIES', w / 2, 131, 21, '#d3e68d');
    }
  });
}

function rimArtwork(color = null) {
  const base = color ? new THREE.Color(color) : null;
  const light = base?.clone().lerp(new THREE.Color('#ffffff'), .38).getStyle();
  const dark = base?.clone().multiplyScalar(.32).getStyle();
  return texture(256, 256, (ctx) => {
    ctx.translate(128, 128);
    const ring = (radius, shade, width) => {
      ctx.strokeStyle = shade;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, TAU);
      ctx.stroke();
    };
    ctx.fillStyle = '#131a1d';
    ctx.fillRect(-128, -128, 256, 256);
    ring(117, color ?? '#3c4343', 13);
    ring(110, '#161c20', 6);
    ring(72, '#65544b', 26);
    ring(81, '#353536', 4);
    ring(85, '#a7845c', 2);
    for (let i = 0; i < 8; i++) {
      ctx.rotate(TAU / 8);
      polygon(ctx, color ?? '#57666c', [[-16, -26], [-20, -106], [-7, -109], [10, -31]]);
      polygon(ctx, light ?? '#9ba9ab', [[-20, -106], [-14, -107], [-9, -32], [-16, -26]]);
      polygon(ctx, dark ?? '#292e31', [[-7, -109], [4, -104], [16, -31], [10, -31]]);
    }
    ring(22, color ?? '#606f6f', 31);
    ring(13, light ?? '#a6b5ab', 6);
    for (let i = 0; i < 5; i++) {
      ctx.rotate(TAU / 5);
      ctx.fillStyle = '#b9c7b9';
      ctx.beginPath();
      ctx.arc(0, -27, 5, 0, TAU);
      ctx.fill();
    }
  });
}

function tireSidewall() {
  return texture(256, 256, (ctx) => {
    ctx.translate(128, 128);
    const tire = ctx.createRadialGradient(0, 0, 74, 0, 0, 126);
    tire.addColorStop(0, '#15191d');
    tire.addColorStop(0.63, '#303538');
    tire.addColorStop(1, '#15191e');
    ctx.fillStyle = tire;
    ctx.fillRect(-128, -128, 256, 256);
    ctx.strokeStyle = '#40474b';
    ctx.lineWidth = 2;
    for (const r of [82, 116, 120]) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.stroke();
    }
    const words = 'T R A I L   S P E C';
    for (const start of [-0.9, Math.PI - 0.9]) {
      ctx.save();
      ctx.rotate(start);
      for (const char of words) {
        lettering(ctx, char, 0, -102, 14, '#d6dcce');
        ctx.rotate(0.097);
      }
      ctx.restore();
    }
  });
}

function wheelTread() {
  const map = texture(512, 64, (ctx, w, h) => {
    ctx.fillStyle = '#24282a';
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 16) {
      for (const y of [0, 28, 49]) {
        stripe(ctx, '#171b1e', x + y % 9, y, 4, 20, -5);
        stripe(ctx, '#3c3e40', x + 4 + y % 9, y, 2, 19, -5);
      }
    }
    ctx.fillStyle = '#14181a';
    ctx.fillRect(0, 20, w, 3);
    ctx.fillRect(0, 43, w, 3);
  });
  map.wrapS = THREE.RepeatWrapping;
  return map;
}

function wheelFace(radius, material, x, side) {
  const disk = new THREE.Mesh(new THREE.CircleGeometry(radius, 36), material);
  disk.rotation.y = side * Math.PI / 2;
  disk.position.x = side * x;
  return disk;
}

export function createCarArt() {
  const standard = (map, options = {}) => new THREE.MeshStandardMaterial({ map, roughness: 0.47, metalness: 0.14, ...options });
  const windows = Object.fromEntries(['front', 'rear', 'side'].map((kind) => [kind,
    standard(glassTexture(kind), { side: THREE.DoubleSide, roughness: 0.29, metalness: 0.05, envMapIntensity: 0.68 })]));
  const fascias = [standard(fasciaTexture(false), { side: THREE.DoubleSide }), standard(fasciaTexture(true), { side: THREE.DoubleSide })];
  const grime = mudTexture();
  const tread = new THREE.LatheGeometry([
    new THREE.Vector2(0.284, -0.164), new THREE.Vector2(0.389, -0.164), new THREE.Vector2(0.420, -0.146),
    new THREE.Vector2(WHEEL_RADIUS, -0.108), new THREE.Vector2(WHEEL_RADIUS, 0.108),
    new THREE.Vector2(0.420, 0.146), new THREE.Vector2(0.389, 0.164), new THREE.Vector2(0.284, 0.164),
  ], 40).rotateZ(-Math.PI / 2);
  const tire = standard(wheelTread(), { roughness: 0.92, metalness: 0 });
  const sidewall = standard(tireSidewall(), { roughness: 0.90, metalness: 0 });
  const rim = standard(rimArtwork(), { roughness: 0.51, metalness: 0.35 });
  const carbon = metal(0x171e24, 0.12, 0.75);
  const dark = metal(0x263039, 0.25, 0.47);
  const silver = metal(0x8e9ba1, 0.61, 0.40);
  const shadowMap = texture(128, 128, (ctx) => {
    const gradient = ctx.createRadialGradient(64, 64, 16, 64, 64, 64);
    gradient.addColorStop(0, 'rgba(5, 8, 8, 0.58)');
    gradient.addColorStop(0.65, 'rgba(5, 8, 8, 0.33)');
    gradient.addColorStop(1, 'rgba(5, 8, 8, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 128);
  });
  const shadow = new THREE.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  return { standard, windows, fascias, grime, tread, tire, sidewall, rim, carbon, dark, silver, shadow };
}

function deckHeight(z, top, across, fenderHeight = .161) {
  const wheelOffset = Math.abs(Math.abs(z) - 1.39);
  const fender = fenderHeight * (1 - smoothstep(0.17, 0.65, wheelOffset)) * smoothstep(0.46, 0.71, across);
  return top - 0.068 * across ** 5 + fender;
}

function hullPiece(sample, divisions, flip = false, slices = 74) {
  const positions = [];
  const uv = [];
  const index = [];
  for (let row = 0; row <= slices; row++) {
    for (let column = 0; column <= divisions; column++) {
      const point = sample(row / slices, column / divisions);
      positions.push(...point.xyz);
      uv.push(...point.uv);
      if (row === slices || column === divisions) continue;
      const a = row * (divisions + 1) + column;
      const b = a + divisions + 1;
      index.push(...(flip ? [a, a + 1, b, b, a + 1, b + 1] : [a, b, a + 1, b, b + 1, a + 1]));
    }
  }
  return surface(positions, uv, index);
}

function dirtFilm(geometry, material) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.renderOrder = 2;
  return mesh;
}

function makeHull(art, driver, body, grimeMaterial) {
  if(driver.heritage)driver={...driver,accent:driver.body==='ravager'?'#f9d76a':driver.body==='fastback'?'#e9be83':'#75f4ed',livery:{...driver.livery,stripe:driver.body==='coupe'?'slash':'twin',decal:'checker',stripeColor:driver.body==='ravager'?'#f9d76a':driver.body==='fastback'?'#e9be83':'#75f4ed'}};
  const spec = bodySpec(driver.body);
  const shell = (geometry, material) => {
    const panel = new THREE.Mesh(geometry, material);
    panel.castShadow = true;
    panel.receiveShadow = true;
    body.add(panel);
    return dirtFilm(geometry, grimeMaterial);
  };
  const deck = shell(hullPiece((u, v) => {
    const z = mix(FRONT, REAR, u);
    const { width, top } = sampleBody(spec.id, z);
    const x = (v * 2 - 1) * width;
    return { xyz: [x, deckHeight(z, top, Math.abs(v * 2 - 1), spec.fenderHeight), z], uv: [x / (spec.id === 'stock' ? 2.16 : 2.4) + 0.5, 1 - u] };
  }, 14), art.standard(topPaint(driver), { metalness: 0.18, roughness: 0.42, envMapIntensity: 0.72 }));

  const sides = [-1, 1].map((side) => shell(hullPiece((u, v) => {
    const z = mix(FRONT, REAR, u);
    const { width, top } = sampleBody(spec.id, z);
    const wheelOffset = Math.abs(Math.abs(z) - 1.39);
    const opening = 1 - smoothstep(0.46, 0.565, wheelOffset);
    const topEdge = deckHeight(z, top, 1, spec.fenderHeight);
    const arch = WHEEL_RADIUS + MAX_JOUNCE + Math.sqrt(Math.max(0, 0.50 ** 2 - wheelOffset ** 2));
    const y = mix(Math.min(topEdge - 0.026, mix(0.27, arch, opening)), topEdge, v);
    const x = side * (width - 0.051 * (1 - v) ** 2 + Math.sin(Math.PI * v) * (0.023 + opening * 0.025));
    return { xyz: [x, y, z], uv: [side === 1 ? 1 - u : u, clamp((y - 0.23) / 0.94, 0, 1)] };
  }, 7, side === 1, 96), art.standard(sidePaint(driver, side === 1), { metalness: 0.18, roughness: 0.44, envMapIntensity: 0.72 })));
  return [deck, ...sides];
}

function makeCabin(art, driver, shell, paint) {
  const spec = bodySpec(driver.body);
  const cabinWidth = spec.cabinWidth ?? 1;
  const frontBottom = (side) => [side * .795 * cabinWidth, spec.sillHeight ?? .994, -1.15];
  const frontTop = (side) => [side * .623 * cabinWidth, spec.roofHeight, spec.roofFront];
  const rearTop = (side) => [side * .638 * cabinWidth, spec.roofHeight - .006, spec.roofRear];
  const rearBottom = (side) => [side * .825 * cabinWidth, spec.rearSill ?? 1.002, spec.rearGlass];
  shell.add(
    quad([frontBottom(1), frontBottom(-1), frontTop(-1), frontTop(1)], art.windows.front),
    quad([rearBottom(1), rearBottom(-1), rearTop(-1), rearTop(1)], art.windows.rear),
    quad([frontBottom(1), rearBottom(1), rearTop(1), frontTop(1)], art.windows.side),
    quad([frontBottom(-1), rearBottom(-1), rearTop(-1), frontTop(-1)], art.windows.side),
  );
  const roof = new THREE.Mesh(hullPiece((u, v) => ({
    xyz: [(v * 2 - 1) * mix(0.642, 0.656, u) * cabinWidth, spec.roofHeight - u * .006 + Math.sin(v * Math.PI) * 0.040 + Math.sin(u * Math.PI) * 0.014,
      mix(spec.roofFront - .025, spec.roofRear + .02, u)], uv: [v, 1 - u],
  }), 10, false, 13), art.standard(roofPaint(driver), { metalness: 0.18, roughness: 0.45, envMapIntensity: 0.72 }));
  roof.castShadow = true;
  roof.receiveShadow = true;
  shell.add(roof);
  for (const side of [-1, 1]) {
    const beam = (a, b, thickness) => {
      const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
      const mesh = box(shell, paint, thickness, thickness, start.distanceTo(end), ...start.clone().add(end).multiplyScalar(.5).toArray());
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), end.sub(start).normalize());
    };
    beam(frontTop(side), rearTop(side), .055);
    beam(frontBottom(side), frontTop(side), .057);
    beam(rearTop(side), rearBottom(side), .064);
    box(shell, art.carbon, .32, .015, .13, side * .32, spec.roofHeight + .03, spec.roofRear - .1, false);
  }
}

export function makeCarView(driver, art, { aero = 0, width: stance = 1 } = {}) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  const shell = new THREE.Group();
  root.add(body);
  body.add(shell);
  body.scale.x = stance;
  const spec = bodySpec(driver.body);
  aero = spec.fixedAero ?? aero;
  const paint = metal(driver.paint, 0.18, 0.44);
  const accent = metal(stripeColor(driver), 0.15, 0.44);
  const grime = new THREE.MeshStandardMaterial({ map: art.grime, transparent: true, opacity: 0, depthWrite: false,
    roughness: 0.97, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const graphics = spec.id === 'ravager' ? { top: topPaint(driver), roof: roofPaint(driver), sides: [sidePaint(driver, false), sidePaint(driver, true)] } : null;
  const grimePanels = spec.id === 'ravager' ? makeRavagerBody(shell,driver,art,paint,accent,grime,aero,graphics) : makeHull(art, driver, shell, grime);
  if (spec.id !== 'ravager') {
    makeCabin(art, driver, shell, paint);
    addSignatureBody(shell, driver, spec, art, paint, accent);
  }

  const fascia = (front) => {
    const { width, top } = sampleBody('stock', front ? FRONT : REAR);
    const z = front ? FRONT : REAR;
    const sign = front ? -1 : 1;
    const mesh = quad([[-sign * width * 0.93, 0.27, z], [sign * width * 0.93, 0.27, z],
      [sign * width, top - 0.042, z], [-sign * width, top - 0.042, z]], art.fascias[front ? 0 : 1]);
    shell.add(mesh);
    grimePanels.push(dirtFilm(mesh.geometry, grime));
    box(shell, accent, width * 1.74, 0.028, 0.036, 0, top - 0.066, z - sign * 0.01, false);
  };
  if (spec.id === 'stock') { fascia(true); fascia(false); }
  if (spec.id !== 'ravager') box(shell, art.carbon, 1.91, 0.073, 0.34, 0, 0.264, -2.30);
  // Keep the floor inside the inner tyre faces throughout steering and suspension travel.
  box(shell, art.carbon, 1.29, 0.095, 4.2, 0, 0.31, 0);
  if (spec.id !== 'ravager') {
    for (const [x, z] of WHEELS) box(shell, art.carbon, 0.022, 0.66, 1.01, Math.sign(x) * 0.642, 0.69, z, false);
    box(shell, art.carbon, 1.77, 0.115, 0.27, 0, 0.285, 2.15);
  }
  const lens = metal(0xb6c7ca, 0.35, 0.22);
  if (spec.id === 'stock') for (const side of [-1, 1]) {
    const marker = box(shell, lens, 0.32, 0.029, 0.023, side * 0.60, 0.631, FRONT - 0.008, false);
    marker.rotation.z = -side * 0.065;
    box(shell, art.dark, 0.29, 0.019, 0.034, side * 0.62, 0.597, FRONT - 0.009, false);
    for (const x of [0.51, 0.68]) cylinder(shell, art.silver, 0.021, 0.018, side * x, 0.879, -1.98, 10);
  }
  const aeroStage = clamp(Math.round(aero), 0, 7);
  if (spec.id !== 'ravager') {
  if (aeroStage === 0) {
    if (spec.id === 'fastback') {
      const ducktail = box(shell, paint, 2.13,.16,.25,0,1.14,2.16); ducktail.rotation.x = -.2;
      box(shell, accent, 2.14,.025,.06,0,1.227,2.12);
    } else if (spec.id === 'coupe') {
      const wing = box(shell, art.carbon, 2.23,.065,.43,0,1.52,2.09); wing.rotation.x = -.12;
      for(const side of [-1,1]) {
        box(shell,art.dark,.06,.50,.15,side*.63,1.25,2.06);
        box(shell,accent,.045,.22,.49,side*1.09,1.56,2.09);
      }
      box(shell,accent,2.23,.025,.055,0,1.50,2.30);
    } else {
      const spoiler = box(shell, art.carbon, 1.97, 0.227, 0.067, 0, 1.098, 2.07);
      spoiler.rotation.x = Math.PI * 0.12;
      box(shell, accent, 1.98, 0.022, 0.080, 0, 1.209, 2.112, false);
      for (const x of [-0.79, -0.38, 0.38, 0.79]) box(shell, art.dark, 0.063, 0.153, 0.19, x, 1.003, 2.05);
    }
  } else {
    const wingY = 1.30 + aeroStage * 0.063;
    const wingSpan = 2.02 + aeroStage * 0.066;
    const wingDepth = 0.34 + aeroStage * 0.035;
    const wing = box(shell, art.carbon, wingSpan, 0.075 + aeroStage * 0.004, wingDepth, 0, wingY, 2.06);
    wing.rotation.x = -0.14;
    box(shell, accent, wingSpan + 0.045, 0.038, 0.061, 0, wingY - 0.012, 2.22 + aeroStage * 0.014);
    const splitterDepth = 0.49 + aeroStage * 0.075;
    box(shell, art.carbon, 1.94 + aeroStage * 0.086, 0.055 + aeroStage * 0.003, splitterDepth, 0, 0.243, -2.32 - aeroStage * 0.012);
    for (const side of [-1, 1]) {
      const supportX = 0.66 + Math.max(0, aeroStage - 3) * 0.055;
      box(shell, art.dark, 0.082, wingY - 0.84, 0.148, side * supportX, (wingY + 0.89) * 0.5, 2.02);
      box(shell, accent, 0.063, 0.23 + aeroStage * 0.025, 0.528 + aeroStage * 0.015,
        side * (0.99 + aeroStage * 0.024), wingY + 0.038, 2.06);
      if (aeroStage >= 2) {
        // Deep side skirts and rear-quarter braces visually widen the lower body.
        box(shell, accent, 0.17 + aeroStage * 0.012, 0.065 + aeroStage * 0.003, 1.88 + aeroStage * 0.045,
          side * (1.01 + aeroStage * 0.018), 0.232, -0.01);
        box(shell, art.carbon, 0.082, 0.18 + aeroStage * 0.012, 0.43 + aeroStage * 0.025,
          side * (0.81 + aeroStage * 0.015), 0.279, 2.21);
      }
      if (aeroStage >= 3) {
        // Angular front dive planes grow into a stacked canard package.
        const canard = box(shell, art.carbon, 0.28 + aeroStage * 0.025, 0.037, 0.38 + aeroStage * 0.025,
          side * (0.90 + aeroStage * 0.012), 0.47, -2.16);
        canard.rotation.y = side * 0.31;
        canard.rotation.z = side * 0.20;
        if (aeroStage >= 5) {
          const upperCanard = box(shell, accent, 0.20 + aeroStage * 0.015, 0.032, 0.31 + aeroStage * 0.024,
            side * (0.88 + aeroStage * 0.013), 0.53, -2.07);
          upperCanard.rotation.y = side * 0.28;
          upperCanard.rotation.z = side * 0.24;
        }
      }
    }
    if (aeroStage >= 2) {
      const fins = 4 + aeroStage;
      for (let i = 0; i < fins; i++) {
        const x = -0.72 + i * (1.44 / Math.max(1, fins - 1));
        box(shell, art.dark, 0.056, 0.112 + aeroStage * 0.008, 0.35 + aeroStage * 0.018,
          x, 0.307, 2.29 + aeroStage * 0.006);
      }
    }
    if (aeroStage >= 3) {
      // Painted arch brows and chunky fender lips make the widened stance read in motion.
      for (const z of [-1.39, 1.39]) for (const side of [-1, 1]) {
        const flare = box(shell, aeroStage >= 5 ? paint : art.carbon, 0.16 + aeroStage * 0.014,
          0.075 + aeroStage * 0.009, 0.76 + aeroStage * 0.035,
          side * (1.00 + aeroStage * 0.023), 0.79, z);
        flare.rotation.z = -side * 0.035;
        if (aeroStage >= 6) {
          box(shell, accent, 0.045, 0.025, 0.48, side * (1.09 + aeroStage * 0.02), 0.83, z);
        }
      }
    }
    if (aeroStage >= 5) {
      // A short roof blade and a second wing plane give the later kits a prototype silhouette.
      const fin = box(shell, art.carbon, 0.045 + aeroStage * 0.005, 0.13 + aeroStage * 0.018,
        1.02 + aeroStage * 0.055, 0, 1.10, 0.86);
      fin.rotation.x = 0.10;
      const upperWingY = wingY + 0.20 + aeroStage * 0.018;
      const upperWing = box(shell, art.carbon, wingSpan * 0.88, 0.048, wingDepth * 0.78, 0, upperWingY, 2.04);
      upperWing.rotation.x = -0.11;
      box(shell, accent, wingSpan * 0.88 + 0.035, 0.026, 0.045, 0, upperWingY - 0.006, 2.19);
      for (const side of [-1, 1]) {
        box(shell, art.dark, 0.048, 0.24, 0.27, side * (0.66 + aeroStage * 0.03), wingY + 0.10, 2.06);
      }
    }
    if (aeroStage >= 7) {
      // The final time-attack kit adds a broad splitter fence and a high, braced rear plane.
      for (const side of [-1, 1]) {
        const fence = box(shell, accent, 0.055, 0.19, splitterDepth * 0.86, side * 1.18, 0.31, -2.29);
        fence.rotation.z = -side * 0.08;
        const brace = box(shell, art.dark, 0.045, 0.43, 0.065, side * 0.91, wingY + 0.28, 2.00);
        brace.rotation.z = side * 0.10;
      }
      box(shell, art.carbon, 0.06, 0.18, 0.85, 0, 1.12, -0.78);
      box(shell, accent, 0.08, 0.025, 0.47, 0, 1.20, -1.03);
    }
  }
  }
  if (spec.id === 'stock') for (const x of [-0.99, 0.99]) {
    box(shell, art.carbon, 0.15, 0.07, 1.63, x, 0.28, 0.015);
    const exhaust = box(shell, art.silver, 0.051, 0.124, 0.299, x * 1.014, 0.355, 0.607);
    exhaust.rotation.z = Math.sign(x) * 0.13;
    box(shell, art.carbon, 0.054, 0.067, 0.228, x * 1.028, 0.36, 0.608, false);
  }
  if(driver.mastery>0 && spec.id!=='stock'){
    const equipment=new THREE.Group();shell.add(equipment);equipment.name='Mastery bodywork';
    if(driver.mastery>=1)for(const side of [-1,1])for(let i=0;i<4;i++)box(equipment,art.carbon,.18,.025,.065,side*.43,1.10,-1.6+i*.09);
    if(driver.mastery>=2)for(const side of [-1,1])for(const z of [-1.39,1.39])box(equipment,accent,.14,.065,.85,side*1.13,.85,z);
    if(driver.raceKit||driver.works){
      for(const side of [-1,1])box(equipment,art.dark,.045,.50,.12,side*.7,1.13,1.95);
      box(equipment,art.carbon,2.35,.06,.48,0,1.40,1.96);
      box(equipment,accent,2.40,.04,.06,0,1.42,2.18);
      for(const side of [-1,1])box(equipment,accent,.06,.23,.25,side*1.17,.41,-2.25);
    }
    if(driver.works)box(equipment,accent,.075,.26,.90,0,1.24,.95);
    bakeStatic(equipment);
  }
  const flameGeometry = new THREE.ConeGeometry(0.088, 0.50, 7, 1);
  const shortFlameGeometry = new THREE.ConeGeometry(0.056, 0.39, 7, 1);
  const exhaustFlames = [-0.99, 0.99].map((x) => {
    const makeLayer = (geometry, color, length, width) => {
      const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false,
        blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
      const flame = new THREE.Mesh(geometry, material);
      flame.rotation.x = Math.PI / 2;
      const outlet = spec.id === 'stock' ? { x: x * 1.014, y: .355, z: .756 } : spec.id === 'fastback' ? { x: Math.sign(x) * .76, y: .37, z: 2.48 } : spec.id === 'ravager' ? { x: Math.sign(x) * 1.173, y: .43, z: .455 } : { x: Math.sign(x) * .16, y: .66, z: 2.49 };
      if (spec.id === 'ravager') { flame.rotation.x = 0; flame.rotation.z = -Math.sign(x) * Math.PI / 2; }
      flame.position.set(outlet.x + (spec.id === 'ravager' ? Math.sign(x) * length * .5 : 0), outlet.y, outlet.z + (spec.id === 'ravager' ? 0 : length * .5));
      flame.scale.set(width, length / geometry.parameters.height, width);
      flame.userData.flameLength = length;
      flame.userData.flameWidth = width;
      flame.userData.baseZ = outlet.z;
      flame.userData.baseX = outlet.x;
      flame.userData.sideExit = spec.id === 'ravager' ? Math.sign(x) : 0;
      flame.renderOrder = 5;
      flame.frustumCulled = false;
      body.add(flame);
      return flame;
    };
    return {
      fire: [makeLayer(flameGeometry, driver.exhaustDetail ? spec.id==='coupe'?'#8be9ff':spec.id==='ravager'?'#ffbc42':'#ff8142' : '#ff6429', spec.id==='fastback'?1.15:spec.id==='coupe'?.72:1.0, 1), makeLayer(shortFlameGeometry, '#ffd363', 0.72, 0.72)],
      nitro: [makeLayer(flameGeometry, '#168bff', 1.18, 1.06), makeLayer(shortFlameGeometry, '#56efff', 0.88, 0.80),
        makeLayer(new THREE.ConeGeometry(0.030, 0.27, 6, 1), '#e5ffff', 0.61, 0.62)],
    };
  });
  if (spec.id !== 'ravager') {
    const fuel = cylinder(shell, art.silver, 0.067, 0.023, spec.id === 'stock' ? -1.038 : -sampleBody(spec.id,1.82).width - .018, 0.815, 1.82, 24);
    fuel.rotation.z = Math.PI / 2;
  }
  if (spec.id === 'stock') for (const x of [-0.34, -0.21, 0.21, 0.34]) box(shell, art.carbon, 0.067, 0.015, 0.32, x, 0.964, -1.66, false);
  if (spec.id !== 'ravager') box(shell, art.dark, 0.018, 0.115, 0.025, 0.37, spec.roofHeight + .08, spec.roofRear - .14, false);
  bakeStatic(shell);
  body.add(...grimePanels);

  const brakeMaterial = new THREE.MeshStandardMaterial({ color: 0xb43341, roughness: 0.42, emissive: 0xff342a, emissiveIntensity: 0 });
  const brakeLights = new THREE.Group();
  if (spec.id === 'ravager') addRavagerBrakes(brakeLights,brakeMaterial);
  else addSignatureBrakes(brakeLights, brakeMaterial, spec.id);
  bakeStatic(brakeLights);
  body.add(brakeLights);

  const wheelSidewall = art.sidewall;
  const rimColor = wheelColor(driver);
  const rim = rimColor && spec.id === 'stock' ? art.standard(rimArtwork(rimColor), { roughness: .38, metalness: .5 }) : art.rim;
  const wheels = WHEELS.map(([x, z]) => {
    const side = Math.sign(x);
    const carrier = new THREE.Group();
    carrier.position.set(x * stance, WHEEL_RADIUS, z);
    const spin = new THREE.Group();
    const tire = new THREE.Mesh(art.tread, art.tire);
    tire.castShadow = true;
    tire.receiveShadow = true;
    spin.add(tire, wheelFace(0.394, wheelSidewall, 0.165, side), wheelFace(0.269, spec.id === 'stock' ? rim : art.dark, 0.170, side),
      wheelFace(0.341, art.carbon, 0.163, -side));
    signatureWheel(spin, side, spec.id, art, stripeColor(driver), rimColor);
    carrier.add(spin);
    root.add(carrier);
    return { carrier, spin };
  });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.5 * stance, 6.15), art.shadow);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.035;
  root.add(shadow);
  return { root, body, wheels, shadow, grime, grimePanels, brakeMaterial, exhaustFlames, flameTime: 0, lastGear: undefined, lastThrottle: 0 };
}

export function disposeCarView(view, art) {
  view.root.removeFromParent();
  const shared = new Set([art.tire, art.sidewall, art.rim, art.carbon, art.dark, art.silver, art.shadow, ...art.fascias, ...Object.values(art.windows)]);
  const geometries = new Set();
  const materials = new Set();
  view.root.traverse((mesh) => {
    if (!mesh.isMesh) return;
    if (mesh.geometry !== art.tread) geometries.add(mesh.geometry);
    if (!shared.has(mesh.material)) materials.add(mesh.material);
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) {
    if (material.map && material.map !== art.grime) material.map.dispose();
    material.dispose();
  }
}

export function poseCar(view, car, dt, immediate = false, alpha = 1) {
  const { root, body, wheels, shadow, grime, grimePanels, brakeMaterial } = view;
  const previous = car.renderPrevious;
  const blend = immediate || !previous ? 1 : clamp(alpha, 0, 1);
  const interpolate = (before, current) => before + (current - before) * blend;
  const vertical=car.verticalY??car.point.y;
  const airborne=Math.max(0,vertical-car.point.y);
  const y = previous ? interpolate(previous.y, vertical) : vertical;
  const x = previous ? interpolate(previous.x, car.x) : car.x;
  const z = previous ? interpolate(previous.z, car.z) : car.z;
  const yaw = previous ? previous.yaw + Math.atan2(Math.sin(car.yaw - previous.yaw), Math.cos(car.yaw - previous.yaw)) * blend : car.yaw;
  const currentRide = car.ride ?? car.wheels;
  const renderedWheels = view.renderedWheels ??= new Float32Array(4);
  const renderedRide = view.renderedRide ??= new Float32Array(4);
  for (let i = 0; i < renderedWheels.length; i++) {
    renderedWheels[i] = (previous?.wheels ? interpolate(previous.wheels[i], car.wheels[i]) : car.wheels[i])+airborne;
    renderedRide[i] = (previous?.ride ? interpolate(previous.ride[i], currentRide[i]) : currentRide[i])+airborne;
  }
  const [fl, fr, rl, rr] = renderedWheels;
  const elevation = (fl + fr + rl + rr) / 4;
  root.visible = !car.finished && !car.disconnected;
  root.position.set(x, y, z);
  root.rotation.y = yaw;

  const width = (car.tune?.width ?? 1) * 1.83;
  const effectiveSteer = clamp((car.steer ?? 0) * (car.tune?.steering ?? 1)
    * (1 - (car.tune?.powerSteerLoss ?? 0) * (car.power?.throttle ?? 0)), -1, 1);
  const [leftSteer, rightSteer] = frontWheelAngles(effectiveSteer, car.speed);
  const pitch = Math.atan2((renderedRide[0] + renderedRide[1] - renderedRide[2] - renderedRide[3]) * 0.5, 2.78);
  const roll = Math.atan2((renderedRide[1] + renderedRide[3] - renderedRide[0] - renderedRide[2]) * 0.5, width);
  const chassisHeight = (renderedRide[0] + renderedRide[1] + renderedRide[2] + renderedRide[3]) * 0.25;
  const spring = (current, target, rate) => immediate ? target : damp(current, target, rate, dt);
  body.rotation.set(spring(body.rotation.x, pitch, 15), 0, spring(body.rotation.z, roll, 15));
  // A bump stop supports the chassis rather than hiding a wheel inside its fender.
  const stop = minimumChassisHeight(renderedWheels, y, body.rotation.x, body.rotation.z, car.tune?.width);
  const shake = car.power ? car.tune.powertrain.vibration * Math.sin(car.power.phase) * (0.38 + 0.62 * car.power.throttle)
    * (1 - Math.min(1, Math.abs(car.speed) / 15)) : 0;
  body.position.y = Math.max(stop, spring(body.position.y - (view.vibration ?? 0), chassisHeight - y - 0.024 - Math.abs(car.speed) * 0.0007, 16) + shake);
  view.vibration = shake;
  shadow.position.y = elevation - airborne - y + 0.040;
  shadow.rotation.set(Math.atan2((fl + fr - rl - rr) * 0.5, 2.78) - Math.PI / 2, 0, Math.atan2((fr + rr - fl - rl) * 0.5, width), 'ZXY');
  for (let i = 0; i < wheels.length; i++) {
    const { carrier, spin } = wheels[i];
    const squash = clamp(((car.tyreLoad?.[i] ?? 1) - 1) * 0.10, 0, 0.017);
    carrier.scale.y = 1 - squash;
    carrier.position.y = WHEEL_RADIUS * (1 - squash) + renderedWheels[i] - y;
    carrier.rotation.y = i === 0 ? leftSteer : i === 1 ? rightSteer : 0;
    const wheelSpeed = car.tyreSpeed?.[i] ?? car.speed;
    spin.rotation.x = immediate ? 0 : (spin.rotation.x - wheelSpeed / WHEEL_RADIUS * dt) % TAU;
  }
  if (view.exhaustFlames) {
    const gear = car.power?.gear;
    const throttle = car.power?.throttle ?? 0;
    const rpm = car.power?.rpm ?? 0;
    if (view.lastGear !== undefined && gear !== view.lastGear) view.flameTime = Math.max(view.flameTime, 0.13);
    if (view.lastThrottle > 0.5 && throttle < 0.14 && rpm > 2600 && Math.abs(car.speed) > 4) {
      view.flameTime = Math.max(view.flameTime, 0.15);
    }
    view.flameTime = Math.max(0, view.flameTime - dt);
    const limiterFlash = car.power?.limiter ? 0.42 + 0.58 * Math.max(0, Math.sin((car.power.phase ?? 0) * 2.8)) : 0;
    const fire = Math.max(clamp(view.flameTime / 0.13, 0, 1), limiterFlash);
    const nitro = car.boosting && car.tune.powertrain.gears
      ? 0.78 + 0.22 * Math.max(0, Math.sin((car.power?.phase ?? 0) * 1.5)) : 0;
    for (const pipe of view.exhaustFlames) {
      for (const flame of pipe.fire) {
        flame.visible = fire > 0.035 && nitro < 0.08;
        flame.material.opacity = fire * (flame === pipe.fire[0] ? 0.92 : 0.84);
        const length = flame.userData.flameLength * (0.56 + fire * 0.44);
        const width = flame.userData.flameWidth * (0.66 + fire * 0.34);
        flame.position.z = flame.userData.baseZ + (flame.userData.sideExit ? 0 : length * 0.5);
        if (flame.userData.sideExit) flame.position.x = flame.userData.baseX + flame.userData.sideExit * length * .5;
        flame.scale.set(width, length / flame.geometry.parameters.height, width);
      }
      for (const flame of pipe.nitro) {
        flame.visible = nitro > 0.035;
        flame.material.opacity = nitro * (flame.material.color.getHex() === 0x168bff ? 0.82 : 0.90);
        const length = flame.userData.flameLength * (0.82 + nitro * 0.18);
        const width = flame.userData.flameWidth * (0.88 + nitro * 0.12);
        flame.position.z = flame.userData.baseZ + (flame.userData.sideExit ? 0 : length * 0.5);
        if (flame.userData.sideExit) flame.position.x = flame.userData.baseX + flame.userData.sideExit * length * .5;
        flame.scale.set(width, length / flame.geometry.parameters.height, width);
      }
    }
    view.lastGear = gear;
    view.lastThrottle = throttle;
  }
  grime.opacity = car.dirt * 0.95;
  for (const panel of grimePanels) panel.visible = car.dirt > 0.002;
  brakeMaterial.emissiveIntensity = car.braking ? 1.55 : 0.04;
}
