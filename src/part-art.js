import { createPixelScene, rasterizePixelScene, PIXEL_ART_SIZE } from './pixel-art-renderer.js';

const TAU = Math.PI * 2;

function bolt(s,x,y,z,axis='y') {
  const end=[x,y,z];end[axis==='z'?2:1]+=.8;
  s.cylinder([x,y,z],end,.8,'brass',6);
}

function ring(s,x,y,z,r,tube,material='chrome') {
  const points=Array.from({length:25},(_,i)=>[x+Math.cos(i*TAU/24)*r,y+Math.sin(i*TAU/24)*r,z]);
  s.pipe(points,tube,material);
}

function wheel(s,x,y,z,r,frame,spokes=5) {
  s.cylinder([x,y,z-3],[x,y,z+1],r,'rubber',24);
  // Static shoulder tread and a machined rim contain the rotating spokes.
  for(let i=0;i<20;i++) {
    const a=i*TAU/20,px=x+Math.cos(a)*(r-.2),py=y+Math.sin(a)*(r-.2);
    s.cylinder([px,py,z-2.7],[px,py,z+.7],.65,'iron',6);
  }
  s.cylinder([x,y,z+1],[x,y,z+1.5],r-2.3,'alloy',24);
  s.cylinder([x,y,z+1.6],[x,y,z+1.8],r-3.5,'iron',24);
  s.cylinder([x,y,z+1.9],[x,y,z+2],r-5,'alloy',20);
  // Drilled brake rotor peeks through the wheel openings.
  for(let i=0;i<12;i++) {
    const a=i*TAU/12;
    s.cylinder([x+Math.cos(a)*(r-6),y+Math.sin(a)*(r-6),z+2],
      [x+Math.cos(a)*(r-6),y+Math.sin(a)*(r-6),z+2.3],.5,'rubber',6);
  }
  const angle=(frame??2)*TAU/24;
  for(let i=0;i<spokes;i++) {
    const a=angle+i*TAU/spokes;
    s.pipe([[x+Math.cos(a)*2,y+Math.sin(a)*2,z+2.8],
      [x+Math.cos(a+.12)*(r-4.4),y+Math.sin(a+.12)*(r-4.4),z+2.8]],1,'chrome');
  }
  s.cylinder([x,y,z+2.8],[x,y,z+3.4],2.4,'iron',12);
  for(let i=0;i<5;i++) {
    const a=i*TAU/5;
    bolt(s,x+Math.cos(a)*1.5,y+Math.sin(a)*1.5,z+3.4,'z');
  }
}

function gear(s,x,y,z,r,frame,teeth=12,phase=0) {
  s.cylinder([x,y,z-2],[x,y,z+1],r,'iron',24);
  s.cylinder([x,y,z+1],[x,y,z+1.4],r-.7,'alloy',24);
  s.cylinder([x,y,z+1.4],[x,y,z+1.8],r-2,'iron',20);
  const angle=(frame??0)*TAU/24+phase;
  for(let i=0;i<teeth;i++) {
    const a=angle+i*TAU/teeth;
    s.cylinder([x+Math.cos(a)*(r-1.4),y+Math.sin(a)*(r-1.4),z+1.7],
      [x+Math.cos(a)*(r-1.4),y+Math.sin(a)*(r-1.4),z+2],.5,'chrome',6);
  }
  for(let i=0;i<4;i++) {
    const a=angle+i*TAU/4;
    s.pipe([[x+Math.cos(a)*1.5,y+Math.sin(a)*1.5,z+2],
      [x+Math.cos(a)*(r-3),y+Math.sin(a)*(r-3),z+2]],.8,'brass');
  }
  s.cylinder([x,y,z+1.9],[x,y,z+3],1.5,'chrome',10);
}

const builders = {
  handling(s,frame) {
    // A complete double-wishbone corner: wheel, brake caliper and coilover.
    s.box([10,3,-7],[28,3,15],'iron',2);
    for(const y of [10,24]) {
      s.pipe([[18,y,-12],[0,y,0],[18,y,5]],1.3,'alloy');
      s.cylinder([18,y,-12],[18,y,5],1.3,'iron',8);
      bolt(s,18,y+1,-10);bolt(s,18,y+1,3);
    }
    s.group([11,6,-5],-.2,()=>{
      s.cylinder([0,0,0],[0,31,0],1.5,'chrome',10);
      s.cylinder([0,0,0],[0,10,0],2.8,'blue',12);
      s.cylinder([0,9,0],[0,12,0],4.5,'alloy',12);
      const coil=Array.from({length:73},(_,i)=>{
        const a=i*TAU*6/72;return[Math.cos(a)*4,12+i*17/72,Math.sin(a)*4];
      });
      s.pipe(coil,1.05,'green');
      s.cylinder([0,29,0],[0,31,0],4.8,'iron',12);
      bolt(s,0,31,0);
    });
    s.pipe([[18,10,-8],[23,9,-5],[25,18,-5]],1,'copper');
    wheel(s,-3,15,4,14,frame);
    s.box([7,16,9],[4,10,4],'red',1);
    for(const y of [13,19])bolt(s,8,y,11,'z');
  },
  acceleration(s,frame) {
    // Final-drive gearset inside a ribbed transaxle casting.
    s.cylinder([-17,12,-1],[-17,12,4],12,'alloy',16);
    s.cylinder([-17,12,4],[-17,12,4.5],9.8,'iron',16);
    s.box([0,11,-3],[24,18,15],'alloy',2.4);
    s.box([13,9,-3],[11,12,12],'iron',2);
    s.cylinder([17,9,-3],[27,9,-3],3,'alloy',12);
    s.cylinder([25,9,-3],[29,9,-3],1.8,'chrome',10);
    for(let x=-8;x<15;x+=4) s.box([x,11,-10.8],[1,17,1.2],'chrome');
    s.box([0,11,5],[23,17,2],'iron',2);
    gear(s,-17,12,5.3,8,frame,16);
    gear(s,-3,12,6.3,6,-(frame??0),12);
    gear(s,8,12,6.3,4.8,frame,10,.2);
    s.cylinder([-17,12,8],[-17,12,11],2,'brass',10);
    for(const [x,y] of [[-23,5],[-23,19],[-11,4],[-11,20],[-8,4],[10,4],[10,18]])bolt(s,x,y,7,'z');
    s.box([4,21,-3],[7,3,7],'iron',1);
    s.pipe([[5,23,-3],[8,27,-3],[11,28,-2]],1,'chrome');
    s.box([11,28,-2],[4,3,4],'rubber',1);
  },
  aero(s,frame) {
    // A race wing and underbody diffuser, with layered airfoil profiles.
    s.box([0,1,4],[39,2,18],'rubber',1.5);
    s.box([0,2,5],[37,1,16],'iron',1);
    for(let x=-15;x<=15;x+=6) s.box([x,4,4],[.8,6,15],'iron');
    s.box([0,2,13],[38,1,1.5],'blue');
    for(const x of [-12,12]) {
      s.box([x,10,-1],[2,19,4],'iron',.5);
      s.box([x,19,-1],[5,1,5],'alloy',.5);
      bolt(s,x,20,-1);
    }
    s.box([0,20,-2],[43,2,13],'iron',1.8);
    s.box([0,21,-2],[41,.8,12],'blue',1);
    s.box([0,22,-7],[42,1,1.2],'chrome',.5);
    s.box([0,22,4],[42,1,1],'alloy',.5);
    for(const x of [-22,22]) {
      s.box([x,21,-2],[1,9,16],'iron',1.2);
      s.box([x,25,-2],[1.3,1,13],'blue');
      bolt(s,x,26,-6);bolt(s,x,26,2);
    }
    // Airflow glints travel along the fixed airfoil surface in whole pixels.
    for(const x of [-15,-5,5,15]) {
      const z=-5+((frame??0)*.4+(x+15)*.07)%7;
      s.box([x,21.6,z],[2,.35,1.2],'chrome');
    }
  },
  turbo(s,frame) {
    // Full scroll-shaped compressor with hot-side housing and wastegate.
    s.cylinder([0,13,-6],[0,13,-2],9,'copper',18);
    s.cylinder([0,13,-2],[0,13,3],10,'alloy',20);
    ring(s,0,13,3,8.4,2,'alloy');
    s.cylinder([0,13,4],[0,13,6],6,'chrome',20);
    s.cylinder([0,13,6],[0,13,6.5],4.7,'rubber',20);
    s.pipe([[-7,20,1],[-7,26,1],[-2,29,1],[6,29,1],[12,26,1]],2.8,'alloy');
    s.cylinder([12,26,-1.8],[12,26,3.8],3.5,'blue',12);
    s.pipe([[6,7,-5],[12,7,-6],[17,9,-6],[18,14,-6]],2.6,'copper');
    s.cylinder([18,14,-8],[18,14,-4],4,'iron',12);
    for(const z of [-7,-5])bolt(s,18,18,z);
    s.cylinder([-13,10,-1],[-13,16,-1],3,'brass',12);
    s.pipe([[-13,16,-1],[-13,20,-1],[-9,22,-1]],.7,'chrome');
    s.pipe([[-13,10,-1],[-9,5,-1],[0,3,-1]],.8,'iron');
    const turn=(frame??0)*TAU/24;
    for(let i=0;i<7;i++) {
      const a=turn+i*TAU/7;
      s.pipe([[Math.cos(a)*1.1,13+Math.sin(a)*1.1,6.7],
        [Math.cos(a+.35)*3.7,13+Math.sin(a+.35)*3.7,6.7]],.55,'chrome');
    }
    s.cylinder([0,13,6.8],[0,13,7.5],1,'brass',8);
    for(let i=0;i<6;i++) {
      const a=i*TAU/6;bolt(s,Math.cos(a)*7,13+Math.sin(a)*7,5,'z');
    }
    s.box([0,1,-1],[14,2,9],'iron',1);
  },
  nitro(s,frame) {
    // Two bottle kit with metal straps, manifold, regulator and braided hoses.
    for(const [x,z] of [[-7,0],[7,-2]]) {
      s.cylinder([x,4,z],[x,25,z],5,'blue',20);
      s.cylinder([x,2,z],[x,4,z],4.5,'iron',16);
      s.cylinder([x,25,z],[x,27,z],4,'blue',16);
      s.cylinder([x,27,z],[x,29,z],2,'alloy',12);
      for(const y of [7,21]) {
        s.cylinder([x,y,z],[x,y+1.3,z],5.3,'alloy',20);
        s.box([x,y+.6,z-5],[6,2,2],'iron',.5);
      }
      // Branded colour panel, without unreadable tiny type.
      s.box([x,14,z+4.7],[5,8,.6],'alloy',.7);
      s.box([x,14,z+5.1],[2,6,.4],'blue');
      s.box([x,30,z],[5,2,3],'brass',.6);
      s.cylinder([x,31,z],[x,32,z],2.5,'red',12);
      s.pipe([[x,30,z],[x-3,30,z+3],[x-4,27,z+6],[x-3,21,z+7]],.8,'rubber');
    }
    s.pipe([[-7,30,0],[0,33,0],[7,30,-2]],1,'chrome');
    s.box([0,32,2],[5,4,4],'brass',.8);
    s.cylinder([0,34,3],[0,34,5],3.8,'alloy',16);
    s.cylinder([0,34,5],[0,34,5.4],3,'chrome',16);
    const a=-.7+Math.sin((frame??0)*TAU/24)*.45;
    s.pipe([[0,34,5.6],[Math.sin(a)*2.1,34+Math.cos(a)*2.1,5.6]],.35,'red');
    s.cylinder([0,34,5.7],[0,34,6],.4,'iron',6);
    for(let i=0;i<5;i++) {
      const angle=-1+i*.5;s.cylinder([Math.sin(angle)*2.4,34+Math.cos(angle)*2.4,5.5],
        [Math.sin(angle)*2.4,34+Math.cos(angle)*2.4,5.7],.2,'iron',6);
    }
    s.box([0,1,-1],[23,2,13],'iron',2);
  },
  supercharger(s,frame) {
    s.box([0,3,0],[25,3,28],'iron',2);
    // Twin rounded rotor chambers under one ribbed Roots blower case.
    for(const x of [-6,6])s.cylinder([x,12,-13],[x,12,12],7,'alloy',16);
    s.box([0,13,0],[23,9,24],'alloy',2);
    for(let z=-10;z<=10;z+=4)s.box([0,18,z],[21,1.2,1],'chrome');
    s.box([0,21,-1],[20,5,15],'green',1.5);
    s.box([0,24,-1],[18,1,13],'iron',1);
    s.box([0,26,-1],[16,4,12],'alloy',1.5);
    s.box([0,28,2],[14,1,7],'chrome',1);
    for(const x of [-4,0,4]) {
      s.cylinder([x,26,5],[x,26,7],2,'rubber',12);
      s.cylinder([x,26,7],[x,26,7.3],1,'brass',10);
    }
    s.box([0,12,13],[22,14,2],'iron',2);
    gear(s,-6,12,15,5.5,frame,14);
    gear(s,6,12,15,5.5,-(frame??0),14);
    s.pipe([[-11,12,16],[-10,6,16],[-6,4,16],[7,4,16],[11,8,16],[11,14,16],[7,18,16],[-7,18,16],[-11,12,16]],.9,'rubber');
    for(const x of [-10,10])for(const z of [-10,10])bolt(s,x,5,z);
    s.pipe([[12,9,0],[16,9,0],[16,18,-2],[12,21,-2]],1,'copper');
  },
};

export const PART_ART_SIZE = PIXEL_ART_SIZE;

export function renderPartArt(type,frame=null) {
  const s=createPixelScene();
  (builders[type]??builders.handling)(s,frame);
  return rasterizePixelScene(s);
}
