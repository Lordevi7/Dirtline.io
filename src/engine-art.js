import { createPixelScene, rasterizePixelScene, PIXEL_ART_SIZE } from './pixel-art-renderer.js';

const TAU = Math.PI * 2;

function bolt(s,x,y,z) { s.cylinder([x,y,z],[x,y+.8,z],.8,'brass',6); }

function block(s,width,length) {
  s.box([0,6,0],[width,9,length],'iron',2);
  s.box([0,1,0],[width-3,3,length-2],'rubber',2);
  s.box([0,-1,0],[width-6,2,length-6],'iron',2);
  for(let z=-length/2+3;z<length/2;z+=5) {
    s.box([width/2+.3,6,z],[1,7,1],'alloy');
    bolt(s,width/2-1,10,z);
  }
}

function cover(s,width,length,color, cylinders=4) {
  s.box([0,1,0],[width+1,3,length+1],'alloy',1.5);
  s.box([0,4,0],[width,4,length],color,2);
  s.box([0,6.2,0],[width-3,.5,length-5],'iron',1);
  for(let x of [-width/2+1,width/2-1]) {
    s.box([x,6.2,0],[.7,.5,length-5],'chrome');
    for(let z=-length/2+2;z<length/2;z+=length/(cylinders-1))bolt(s,x,6,z);
  }
  // Raised centre seam and four small coil packs break up the broad top plane.
  s.box([0,6.7,0],[1,.7,length-7],color);
  for(let i=0;i<cylinders;i++) {
    const z=(i-(cylinders-1)/2)*(length-7)/cylinders;
    s.box([0,7,z],[2.5,1.2,2],'rubber',.4);
  }
  s.cylinder([width/2-2,6.5,-length/2+4],[width/2-2,8,-length/2+4],1.6,'rubber',8);
}

function pulley(s,x,y,z,r,frame) {
  s.cylinder([x,y,z-.8],[x,y,z+.8],r,'rubber',16);
  s.cylinder([x,y,z+.8],[x,y,z+1],r-.65,'alloy',16);
  s.cylinder([x,y,z+1],[x,y,z+1.2],r-1.4,'iron',12);
  s.cylinder([x,y,z+1.3],[x,y,z+1.8],.8,'brass',8);
  const turn=(frame??3)*TAU/24;
  for(let i=0;i<4;i++) {
    const a=turn+i*TAU/4;
    s.cylinder([x+Math.cos(a)*(r-2.3),y+Math.sin(a)*(r-2.3),z+1.3],
      [x+Math.cos(a)*(r-2.3),y+Math.sin(a)*(r-2.3),z+1.7],.55,'chrome',6);
  }
  const a=turn+.4;
  s.cylinder([x+Math.cos(a)*(r-1.7),y+Math.sin(a)*(r-1.7),z+1.2],
    [x+Math.cos(a)*(r-1.7),y+Math.sin(a)*(r-1.7),z+1.5],.4,'brass',6);
}

function drive(s,z,frame,width=15) {
  s.box([0,7,z-1],[width,15,2],'iron',2);
  // Cast timing-cover ribs and bolt heads, rather than a blank front plate.
  for(let x of [-width/2+2,width/2-2]) {
    s.box([x,8,z+.2],[.7,9,.6],'alloy');
    s.cylinder([x,12,z+.3],[x,12,z+1],.7,'brass',6);
    s.cylinder([x,3,z+.3],[x,3,z+1],.7,'alloy',6);
  }
  s.box([0,12,z+.3],[3,1,.7],'alloy',.3);
  s.cylinder([7,11,z-1],[7,11,z+2],3.3,'alloy',12);
  // Fixed rubber belt around the rotating crank and alternator pulleys.
  s.pipe([[-3,6,z+2],[-3,2,z+2],[2,1,z+2],[10,10,z+2],[9,14,z+2],[4,15,z+2],[-3,6,z+2]],.65,'rubber');
  pulley(s,0,5,z+2,4,frame);pulley(s,7,11,z+2,2.7,frame);
}

function turbo(s,x,y,z,frame) {
  s.cylinder([x,y,z-2],[x,y,z+2],4.7,'iron',12);
  s.cylinder([x,y,z+1],[x,y,z+3],3.9,'alloy',14);
  s.cylinder([x,y,z+3],[x,y,z+3.2],2.5,'rubber',12);
  s.cylinder([x,y,z+3.3],[x,y,z+3.6],1.2,'chrome',8);
  s.pipe([[x-3,y+3,z],[x-3,y+6,z],[x+1,y+7,z],[x+4,y+5,z]],1.65,'alloy');
  s.pipe([[x+3,y-2,z],[x+6,y-2,z],[x+7,y-4,z]],1.5,'copper');
  const angle=(frame??0)*TAU/24;
  for(let i=0;i<3;i++) {
    const a=angle+i*TAU/3;
    s.cylinder([x,y,z+3.4],[x+Math.cos(a)*1.8,y+Math.sin(a)*1.8,z+3.4],.35,'chrome',6);
  }
}

const builders = {
  inline(s,frame) {
    block(s,14,30);
    s.box([0,14,0],[15,10,31],'alloy',1.5);
    s.group([0,20,0],0,()=>cover(s,13,32,'blue'));
    for(let z of [-10,-3,4,11]) {
      s.pipe([[7,18,z],[11,17,z],[13,12,z+1],[14,8,z+2],[18,8,4]],1.4,'copper');
      s.pipe([[-7,19,z],[-11,21,z],[-12,17,z],[-12,13,z]],1.6,'alloy');
    }
    s.box([-12,13,0],[4,5,24],'iron',1);
    s.pipe([[-12,14,13],[-11,14,18],[-6,16,19]],2.1,'rubber');
    turbo(s,18,11,9,frame);
    s.pipe([[18,17,9],[18,24,7],[13,27,2],[7,27,2]],1.9,'chrome');
    drive(s,17,frame);
  },
  v(s,frame) {
    block(s,19,28);
    for(let side of [-1,1]) {
      s.group([side*6,13,0],-side*.52,()=>{
        s.box([0,3,0],[10,10,29],'alloy',1.3);
        s.group([0,9,0],0,()=>cover(s,10,30,'red'));
      });
      for(let z of [-10,-3,4,11]) {
        s.pipe([[side*13,18,z],[side*17,16,z+1],[side*19,11,z+3],[side*17,7,z+5],[side*18,5,12]],1.5,'copper');
        s.pipe([[side*5,22,z],[side*3,25,z],[0,26,z]],1.45,'chrome');
      }
    }
    s.box([0,25,0],[7,5,26],'alloy',2);
    s.box([0,28,0],[5,1,22],'iron',1);
    for(let z=-9;z<10;z+=5)s.box([0,29,z],[5,1,.6],'chrome');
    s.pipe([[0,25,14],[0,24,19],[4,23,20]],2.5,'rubber');
    drive(s,16,frame,20);
  },
  w(s,frame) {
    // Classic three-bank W: an upright centre row between two splayed rows.
    // Keep all three gold covers exposed so the layout reads at shop size.
    block(s,29,29);
    s.box([0,12,0],[28,7,29],'alloy',2);
    for(let side of [-1,1]) {
      s.group([side*10,12,0],-side*.68,()=>{
        s.box([0,3,0],[9,12,28],'alloy',1.5);
        s.group([0,10,0],0,()=>cover(s,8,29,'gold',4));
      });
      for(let z of [-10,-4,2,8]) {
        s.pipe([[side*20,18,z],[side*24,15,z+1],[side*24,10,z+3],[side*23,9,12]],1.35,'copper');
        s.pipe([[side*11,23,z],[side*8,25,z],[side*5,23,z]],1.3,'chrome');
      }
      turbo(s,side*24,12,15,frame);
      // Low charge pipes frame the side banks without hiding the centre head.
      s.pipe([[side*24,19,15],[side*24,22,13],[side*20,24,11],[side*15,23,8]],1.8,'chrome');
      s.box([side*24,7,9],[6,1,8],'iron',1);
    }
    s.box([0,20,0],[9,17,30],'alloy',1.5);
    s.group([0,28,0],0,()=>cover(s,8,31,'gold',4));
    // Three separate timing covers converge towards the shared crankshaft.
    for(const [x,y,r] of [[-15,21,3.4],[0,30,3.8],[15,21,3.4]]) {
      s.cylinder([x,y,14.5],[x,y,16],r,'iron',12);
      s.cylinder([x,y,16],[x,y,16.5],r-1,'alloy',12);
      s.pipe([[x,y-3,15],[x*.6,13,15],[0,7,15]],1,'iron');
    }
    drive(s,17,frame,23);
  },
  flat(s,frame) {
    block(s,19,23);
    for(let side of [-1,1]) {
      s.box([side*12,10,0],[14,10,24],'alloy',1.5);
      s.box([side*20,10,0],[4,10,25],'green',1.8);
      s.box([side*22.3,10,0],[.6,7,19],'iron',.5);
      for(let z of [-8,0,8]) {
        s.pipe([[side*17,14,z],[side*14,19,z],[side*6,22,z],[side*3,19,z]],1.6,'chrome');
        s.pipe([[side*17,5,z],[side*18,1,z+2],[side*12,-1,11]],1.3,'copper');
        bolt(s,side*19,15,z);
      }
    }
    s.box([0,17,0],[9,9,21],'iron',1.8);
    s.box([0,22,0],[7,2,19],'alloy',1);
    s.cylinder([0,18,13],[0,18,17],6,'iron',16);
    pulley(s,0,18,18,5.5,frame);
    s.pipe([[0,10,15],[-5,8,15],[-6,3,15],[0,1,15],[5,5,15],[0,10,15]],.8,'rubber');
    pulley(s,0,5,16,3.2,frame);
  },
  rotary(s,frame) {
    block(s,17,23);
    for(let z of [-7,2]) {
      s.cylinder([0,13,z-4],[0,13,z+4],10,'alloy',12);
      s.cylinder([0,13,z-4.5],[0,13,z-3],10.5,'iron',12);
      for(let y of [8,12,16])s.box([10, y,z],[.8,.8,7],'chrome');
    }
    s.box([0,23,-2],[13,5,22],'purple',2);
    s.box([0,26,-2],[10,1,17],'iron',1);
    for(let z of [-6,3])s.pipe([[-7,18,z],[-11,23,z],[-8,28,z],[0,29,z]],1.6,'alloy');
    s.box([0,29,-2],[7,3,16],'purple',1);
    turbo(s,17,14,4,frame);
    s.pipe([[17,21,4],[14,28,2],[5,30,0]],2.1,'chrome');
    s.pipe([[8,10,-6],[14,9,-4],[17,9,1]],2,'copper');
    drive(s,14,frame,17);
  },
};

export function renderEngineArt(id, frame = null) {
  const s = createPixelScene();
  (builders[id] ?? builders.inline)(s, frame);
  return rasterizePixelScene(s);
}

export const ENGINE_ART_SIZE = PIXEL_ART_SIZE;
