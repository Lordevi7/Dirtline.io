import * as THREE from 'three';
import { sampleGhost } from './solo-modes.js';

export function createModeScene(race,world,views){
  const root=new THREE.Group();world.scene.add(root);let ghost;
  const shape=(geo,color,x,y,z,parent=root,transparent=false)=>{const m=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:.12,transparent,opacity:transparent?.28:1,depthWrite:!transparent}));m.position.set(x,y,z);parent.add(m);return m;};
  const place=(progress,lane)=>{const point=race.track.sample(progress,lane);const g=new THREE.Group();g.position.set(point.x,point.y,point.z);g.rotation.y=Math.atan2(-point.tx,-point.tz);root.add(g);return g;};
  const policeLights=[],roadblocks=[];let exit;
  if(race.competitive?.mode==='drag'){
    const finish=place(race.competitive.distance,0);
    shape(new THREE.BoxGeometry(13,.06,.6),0xdcff52,0,.12,0,finish);
    for(const side of [-1,1])shape(new THREE.BoxGeometry(.3,5,.3),0xdcff52,side*7,2.5,0,finish);
    for(let s=0;s<race.competitive.distance;s+=9)shape(new THREE.BoxGeometry(.12,.03,4),0xffffff,0,.08,0,place(s,0));
  }
  if(race.solo?.id==='ghost'){
    ghost=new THREE.Group();root.add(ghost);
    shape(new THREE.BoxGeometry(2.05,.57,4.5),0x75eaff,0,.70,0,ghost,true);
    shape(new THREE.BoxGeometry(1.72,.47,1.65),0xc3ffff,0,1.2,0,ghost,true);
    for(const x of [-.98,.98])for(const z of [-1.4,1.4]){const w=shape(new THREE.CylinderGeometry(.43,.43,.26,12),0xabe8ff,x,.44,z,ghost,true);w.rotation.z=Math.PI/2;}
  }
  if(race.solo?.id==='pursuit'){
    for(const block of race.solo.blocks){
      const g=place(block.progress,0),left=block.gap-block.gapWidth/2,right=block.gap+block.gapWidth/2;
      for(let lane=-10.5;lane<=10.5;lane+=1.5){
        if(lane>left-.7&&lane<right+.7)continue;
        shape(new THREE.BoxGeometry(1.4,.85,1.15),0xd6a345,lane,.43,0,g);
        shape(new THREE.BoxGeometry(1.25,.12,1.17),0x1d2935,lane,.65,0,g);
      }
      for(const lane of [left,right]){shape(new THREE.CylinderGeometry(.13,.24,1.3,7),0x7effb6,lane,.65,0,g);}
      const warning=place(block.progress-140,6.6);
      const arrow=shape(new THREE.ConeGeometry(.65,1.4,3),0xffdb66,0,2,0,warning);arrow.rotation.z=block.gap>0?-Math.PI/2:Math.PI/2;
      g.visible=warning.visible=false;roadblocks.push({g,warning,progress:block.progress});
    }
    exit=place(race.solo.distance,0);exit.visible=false;
    for(const side of [-1,1])shape(new THREE.BoxGeometry(.3,5,.3),0x5affc0,side*8,2.5,0,exit);
    shape(new THREE.BoxGeometry(16.3,.4,.4),0x5affc0,0,5,0,exit);
    shape(new THREE.BoxGeometry(15,.04,2.5),0x5affc0,0,.05,0,exit);
    for(const car of race.cars.filter(c=>c.police)){
      const bar=new THREE.Group();views[car.index].root.add(bar);bar.position.set(0,1.66,0);
      const red=shape(new THREE.BoxGeometry(.43,.12,.22),0xff253d,-.27,0,0,bar),blue=shape(new THREE.BoxGeometry(.43,.12,.22),0x409bff,.27,0,0,bar);
      policeLights.push({bar,red,blue});
    }
  }
  return {
    update(){
      if(ghost){const pose=sampleGhost(race.solo.ghost,race.time-race.player.lastLapAt);ghost.visible=Boolean(pose&&race.player.started&&!race.solo.done);if(pose){ghost.position.set(pose[0],pose[1]+.04,pose[2]);ghost.rotation.y=pose[3];}}
      for(const {red,blue}of policeLights){const flip=Math.floor(race.time*7)%2;red.material.emissiveIntensity=flip?3:.1;blue.material.emissiveIntensity=flip?.1:3;}
      for(const block of roadblocks){const gap=block.progress-race.player.progress;block.g.visible=gap>-20&&gap<420;block.warning.visible=gap>20&&gap<420;}
      if(exit)exit.visible=race.solo.distance-race.player.progress<420;
    },
    dispose(){for(const {bar}of policeLights)bar.removeFromParent();root.removeFromParent();for(const group of [root,...policeLights.map(l=>l.bar)])group.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});},
    get ghost(){return ghost;},root,
  };
}
