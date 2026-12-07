// Engine and upgrade meshes rasterized directly onto a small integer pixel grid.
// Flat palette shading and opaque pixels keep every frame in the sprite style.
const WIDTH = 128, HEIGHT = 96, TAU = Math.PI * 2;
const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
const add = (a, b) => a.map((v, i) => v + b[i]);
const mul = (a, n) => a.map(v => v * n);
const sub = (a, b) => a.map((v, i) => v - b[i]);
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const unit = a => mul(a, 1 / (Math.hypot(...a) || 1));
const LIGHT = unit([-0.6, 1, 0.65]);
const CAMERA = unit([0.5, 0.7, 0.65]);
const PALETTE = {
  iron: ['#141b26','#263342','#405163','#5b6f80','#8599a5'],
  alloy: ['#293b4e','#506578','#8197a5','#b2c6cc','#e1e8d8'],
  chrome: ['#334356','#657d8f','#a3bdc6','#d1dfd9','#f3f0d5'],
  rubber: ['#0b101a','#131b26','#202c3a','#303e4d','#455565'],
  copper: ['#382b2e','#684438','#98664a','#c28e60','#e3b17b'],
  brass: ['#473c2d','#786238','#a48a4d','#cfb46d','#eedd9d'],
  blue: ['#152d40','#214b62','#34788c','#65aeb6','#a6d4ce'],
  red: ['#402127','#742e32','#aa4640','#da725a','#f2ac83'],
  gold: ['#423526','#796036','#aa8949','#d6b66b','#eddaa0'],
  green: ['#203c36','#345f4a','#53855b','#8ab778','#c9daa1'],
  purple: ['#30293f','#56446b','#806395','#ad8ab8','#d6b9d6'],
};

export function createPixelScene() {
  const faces = [];
  let transform = p => p;
  function face(points, material, normal) {
    const p = points.map(transform);
    const n = normal ? unit(sub(transform(normal), transform([0,0,0]))) : unit(cross(sub(p[1],p[0]),sub(p[2],p[0])));
    const light = Math.max(0, dot(n, LIGHT));
    const tone = Math.min(4, Math.floor(light * 4.8));
    faces.push({points:p, color:PALETTE[material][tone], normal:n});
  }
  function box(center, size, material = 'iron', bevel = 0) {
    const [x,y,z]=center, [w,h,d]=size.map(v=>v/2);
    // Chamfer the four plan-view corners, so castings have shaped silhouettes.
    const b=Math.min(bevel,w,d);
    const profile=[[-w+b,-d],[w-b,-d],[w,-d+b],[w,d-b],[w-b,d],[-w+b,d],[-w,d-b],[-w,-d+b]];
    const low=profile.map(([a,c])=>[x+a,y-h,z+c]), high=profile.map(([a,c])=>[x+a,y+h,z+c]);
    face([...high].reverse(),material,[0,1,0]);
    face(low,material,[0,-1,0]);
    for(let i=0;i<profile.length;i++) {
      const j=(i+1)%profile.length, edge=sub(low[j],low[i]);
      face([low[i],low[j],high[j],high[i]],material,unit([edge[2],0,-edge[0]]));
    }
  }
  function cylinder(start,end,r,material='alloy',segments=12, phase=0) {
    const axis=unit(sub(end,start));
    const u=unit(cross(axis,Math.abs(axis[1])>.9?[1,0,0]:[0,1,0])),v=cross(axis,u);
    const ring=Array.from({length:segments},(_,i)=>add(mul(u,Math.cos(i*TAU/segments+phase)*r),mul(v,Math.sin(i*TAU/segments+phase)*r)));
    const a=ring.map(p=>add(start,p)), b=ring.map(p=>add(end,p));
    face([...a].reverse(),material,mul(axis,-1));face(b,material,axis);
    for(let i=0;i<segments;i++) {
      const j=(i+1)%segments;
      face([a[i],a[j],b[j],b[i]],material,unit(add(ring[i],ring[j])));
    }
  }
  function pipe(points,r,material='chrome') {
    for(let i=1;i<points.length;i++) cylinder(points[i-1],points[i],r,material,8);
  }
  function group(origin,angle,paint) {
    const previous=transform, c=Math.cos(angle),s=Math.sin(angle);
    transform=([x,y,z])=>previous(add(origin,[c*x-s*y,s*x+c*y,z]));
    paint();transform=previous;
  }
  return {faces,face,box,cylinder,pipe,group};
}

const colorCache = new Map();
function rgb(hex) {
  if(!colorCache.has(hex))colorCache.set(hex,[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)));
  return colorCache.get(hex);
}

export function rasterizePixelScene(s) {
  const view=([x,y,z])=>[.79*x-.68*z,.3*x+.35*z-.87*y,dot([x,y,z],CAMERA)];
  const points=s.faces.flatMap(face=>face.points.map(view));
  const left=Math.min(...points.map(p=>p[0])),right=Math.max(...points.map(p=>p[0]));
  const top=Math.min(...points.map(p=>p[1])),bottom=Math.max(...points.map(p=>p[1]));
  const scale=Math.min(112/(right-left),80/(bottom-top));
  const project=p=>{const [x,y,z]=view(p);return[64+(x-(left+right)/2)*scale,48+(y-(top+bottom)/2)*scale,z];};
  const rgba=new Uint8ClampedArray(WIDTH*HEIGHT*4), depth=new Float32Array(WIDTH*HEIGHT).fill(-Infinity);
  function triangle(a,b,c,color) {
    const area=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
    if(Math.abs(area)<.001)return;
    const minX=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))),maxX=Math.min(WIDTH-1,Math.ceil(Math.max(a[0],b[0],c[0])));
    const minY=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))),maxY=Math.min(HEIGHT-1,Math.ceil(Math.max(a[1],b[1],c[1])));
    for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++) {
      const px=x+.5,py=y+.5;
      const u=((b[0]-px)*(c[1]-py)-(b[1]-py)*(c[0]-px))/area;
      const v=((c[0]-px)*(a[1]-py)-(c[1]-py)*(a[0]-px))/area,w=1-u-v;
      if(u<-.0001||v<-.0001||w<-.0001)continue;
      const z=u*a[2]+v*b[2]+w*c[2],i=y*WIDTH+x;
      if(z<depth[i])continue;
      depth[i]=z;rgba.set(color,i*4);rgba[i*4+3]=255;
    }
  }
  for(const face of s.faces) {
    if(dot(face.normal,CAMERA)<-.05)continue;
    const points=face.points.map(project),color=rgb(face.color);
    for(let i=1;i<points.length-1;i++)triangle(points[0],points[i],points[i+1],color);
  }
  // A one-pixel outer contour keeps fine metal parts readable against the garage.
  const ink=rgb('#111a26'), result=new Uint8ClampedArray(rgba);
  for(let y=1;y<HEIGHT-1;y++)for(let x=1;x<WIDTH-1;x++) {
    const i=y*WIDTH+x;
    if(rgba[i*4+3])continue;
    if([i-1,i+1,i-WIDTH,i+WIDTH].some(n=>rgba[n*4+3])) { result.set(ink,i*4);result[i*4+3]=255; }
  }
  return new ImageData(result,WIDTH,HEIGHT);
}

export const PIXEL_ART_SIZE = {width:WIDTH,height:HEIGHT};
